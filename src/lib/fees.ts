export const MIN_SALE_USD = 500;
export const MAX_SALE_USD = 250_000;
export const DEFAULT_SALE_USD = 25_000;

export type FeeQuote = {
  amountUsd: number;
  escrowComFeeUsd: number;
  escrowComRate: number;
  escrowComTierLabel: string;
  lockSettleFeeUsd: number;
  lockSettleRate: number;
  networkFeeLabel: string;
  savingsUsd: number;
  savingsRate: number;
};

const ESCROW_COM_TIERS = [
  { max: 5_000, rate: 0.026, minimum: 50, label: "Up to $5,000: 2.6% ($50 minimum)" },
  { max: 50_000, rate: 0.024, minimum: 130, label: "$5,000.01–$50,000: 2.4% ($130 minimum)" },
  { max: 200_000, rate: 0.019, minimum: 1_200, label: "$50,000.01–$200,000: 1.9% ($1,200 minimum)" },
  { max: 500_000, rate: 0.015, minimum: 3_800, label: "$200,000.01–$500,000: 1.5% ($3,800 minimum)" },
] as const;

export function clampSaleAmount(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SALE_USD;
  return Math.min(MAX_SALE_USD, Math.max(MIN_SALE_USD, Math.round(value)));
}

export function escrowComStandardFee(amountUsd: number): {
  feeUsd: number;
  rate: number;
  tierLabel: string;
} {
  const amount = clampSaleAmount(amountUsd);
  const tier = ESCROW_COM_TIERS.find((item) => amount <= item.max) ?? ESCROW_COM_TIERS[ESCROW_COM_TIERS.length - 1];
  const feeUsd = Math.max(tier.minimum, roundMoney(amount * tier.rate));
  return {
    feeUsd,
    rate: feeUsd / amount,
    tierLabel: tier.label,
  };
}

export function lockSettleFee(amountUsd: number): number {
  const amount = clampSaleAmount(amountUsd);
  return Math.min(250, Math.max(15, roundMoney(amount * 0.0025)));
}

export function quoteFees(amountUsd: number): FeeQuote {
  const amount = clampSaleAmount(amountUsd);
  const escrow = escrowComStandardFee(amount);
  const lockSettleFeeUsd = lockSettleFee(amount);
  const savingsUsd = roundMoney(escrow.feeUsd - lockSettleFeeUsd);
  return {
    amountUsd: amount,
    escrowComFeeUsd: escrow.feeUsd,
    escrowComRate: escrow.rate,
    escrowComTierLabel: escrow.tierLabel,
    lockSettleFeeUsd,
    lockSettleRate: lockSettleFeeUsd / amount,
    networkFeeLabel: "< $0.001",
    savingsUsd,
    savingsRate: savingsUsd / escrow.feeUsd,
  };
}

export function demoEscrowXrp(amountUsd: number): number {
  const amount = clampSaleAmount(amountUsd);
  const scaled = Math.round((amount / 1_000) * 10) / 10;
  return Math.min(40, Math.max(1, scaled));
}

export function formatRlusd(value: number): string {
  return `${formatUsd(value)} RLUSD`;
}

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatPct(rate: number): string {
  return `${(rate * 100).toFixed(2)}%`;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
