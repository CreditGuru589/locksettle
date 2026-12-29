import { dropsToXrp, rippleTimeToISOTime } from "xrpl";
import { sql } from "./db";
import { draftDealTerms, type DealTerms } from "./deal-engine";
import { demoEscrowXrp, lockSettleFee } from "./fees";
import { newId } from "./ids";
import type { TemplateId } from "./templates";
import {
  cancelAfterRippleTime,
  explorerAccount,
  explorerTx,
  getBalances,
  submitEscrowCancel,
  submitEscrowCreate,
  submitEscrowFinish,
  xrpAmountToDrops,
} from "./xrpl";
import { createPreimageSha256Condition, fulfillmentMatchesCondition } from "./crypto-condition";
import { hashActionToken, newActionToken } from "./deal-auth";
import {
  ensureBuyerRlusd,
  ensureTestnetRlusdIssuer,
  getRlusdBalance,
  multisignVaultPayment,
  setupMultisigVault,
  submitTokenEscrowCreate,
  submitTrustSet,
} from "./rlusd";

export type DealCurrency = "RLUSD" | "XRP";
export type SettlementMode = "token_escrow" | "multisig" | "xrp_escrow";
export type LedgerTx = { label: string; hash: string };

export type DealStatus =
  | "locked"
  | "proof_submitted"
  | "releasing"
  | "disputed"
  | "settled"
  | "cancelled";

export type TimelineEvent = {
  at: string;
  label: string;
  detail?: string;
};

export type DeliveryProof = {
  submittedAt: string;
  carrier?: string;
  trackingNumber?: string;
  transferUrl?: string;
  notes: string;
};

export type DisputeRecord = {
  openedAt: string;
  openedBy: "buyer" | "seller";
  reason: string;
  evidenceNotes: string;
  status: "open" | "withdrawn";
  withdrawnAt?: string;
};

type DealRow = {
  id: string;
  created_at: string | Date;
  updated_at: string | Date;
  status: DealStatus;
  template: TemplateId;
  title: string;
  description: string;
  price_usd: string | number;
  inspection_days: number;
  cancel_window_seconds: number;
  escrow_drops: string;
  fee_usd: string | number;
  buyer_address: string;
  seller_address: string;
  buyer_seed: string;
  seller_seed: string;
  condition_hex: string;
  fulfillment_hex: string;
  cancel_after: string | number;
  offer_sequence: number | null;
  create_tx_hash: string | null;
  finish_tx_hash: string | null;
  cancel_tx_hash: string | null;
  proof: DeliveryProof | null;
  terms: DealTerms;
  dispute: DisputeRecord | null;
  timeline: TimelineEvent[];
  currency: DealCurrency;
  settlement_mode: SettlementMode;
  escrow_amount: string | null;
  issuer_address: string | null;
  vault_address: string | null;
  vault_seed: string | null;
  arbitrator_address: string | null;
  arbitrator_seed: string | null;
  ledger_txs: Record<string, string> | string | null;
};

type WalletSessionRow = {
  id: string;
  buyer_address: string;
  seller_address: string;
  buyer_seed: string;
  seller_seed: string;
  buyer_fund_tx: string | null;
  seller_fund_tx: string | null;
  used_by_deal_id: string | null;
};

export type PublicDeal = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: DealStatus;
  template: TemplateId;
  title: string;
  description: string;
  priceUsd: number;
  inspectionDays: number;
  cancelWindowSeconds: number;
  escrowXrp: number;
  escrowAmount: string;
  currency: DealCurrency;
  settlementMode: SettlementMode;
  feeUsd: number;
  buyerAddress: string;
  sellerAddress: string;
  buyerBalanceXrp: number | null;
  sellerBalanceXrp: number | null;
  buyerBalanceRlusd: number | null;
  sellerBalanceRlusd: number | null;
  vaultBalanceRlusd: number | null;
  issuerAddress: string | null;
  vaultAddress: string | null;
  arbitratorAddress: string | null;
  ledgerTxs: Array<LedgerTx & { explorerUrl: string }>;
  conditionHex: string;
  fulfillmentHex: string | null;
  cancelAfter: number;
  cancelAfterIso: string;
  cancelAvailable: boolean;
  offerSequence: number | null;
  createTxHash: string | null;
  finishTxHash: string | null;
  cancelTxHash: string | null;
  createExplorerUrl: string | null;
  finishExplorerUrl: string | null;
  cancelExplorerUrl: string | null;
  buyerExplorerUrl: string;
  sellerExplorerUrl: string;
  proof: DeliveryProof | null;
  terms: DealTerms;
  dispute: DisputeRecord | null;
  timeline: TimelineEvent[];
};

export async function createWalletSession(input: {
  buyerAddress: string;
  sellerAddress: string;
  buyerSeed: string;
  sellerSeed: string;
  buyerFundTx: string;
  sellerFundTx: string;
  issuerAddress?: string;
  mintTx?: string;
  buyerTrustTx?: string;
  sellerTrustTx?: string;
}): Promise<string> {
  const id = newId();
  await sql(
    `insert into wallet_sessions
      (id, buyer_address, seller_address, buyer_seed, seller_seed, buyer_fund_tx, seller_fund_tx,
       issuer_address, mint_tx, buyer_trust_tx, seller_trust_tx)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      id,
      input.buyerAddress,
      input.sellerAddress,
      input.buyerSeed,
      input.sellerSeed,
      input.buyerFundTx,
      input.sellerFundTx,
      input.issuerAddress ?? null,
      input.mintTx ?? null,
      input.buyerTrustTx ?? null,
      input.sellerTrustTx ?? null,
    ],
  );
  return id;
}

export async function createLockedDeal(input: {
  sessionId: string;
  template: TemplateId;
  title: string;
  description: string;
  priceUsd: number;
  inspectionDays: number;
  demoCancelWindow: boolean;
  currency: DealCurrency;
  settlementMode: SettlementMode;
}): Promise<{ deal: PublicDeal; buyerToken: string; sellerToken: string }> {
  const sessions = await sql<WalletSessionRow>(
    `select id, buyer_address, seller_address, buyer_seed, seller_seed, buyer_fund_tx, seller_fund_tx, used_by_deal_id
     from wallet_sessions where id = $1`,
    [input.sessionId],
  );
  const session = sessions[0];
  if (!session) throw new Error("Fund Testnet demo wallets before locking the escrow");
  if (session.used_by_deal_id) throw new Error("These demo wallets are already attached to a deal");

  const terms = draftDealTerms(input);
  const pair = createPreimageSha256Condition();
  if (!fulfillmentMatchesCondition(pair.fulfillmentHex, pair.conditionHex)) {
    throw new Error("Generated crypto-condition failed local verification");
  }

  const currency = input.currency;
  const settlementMode = currency === "XRP" ? "xrp_escrow" : input.settlementMode;
  const escrowXrp = demoEscrowXrp(input.priceUsd);
  const drops = currency === "XRP" ? xrpAmountToDrops(escrowXrp) : "0";
  const rlusdValue = String(input.priceUsd);
  const cancelWindowSeconds = input.demoCancelWindow
    ? 180
    : Math.max(input.inspectionDays, 1) * 24 * 60 * 60;
  const cancelAfter = cancelAfterRippleTime(cancelWindowSeconds);

  let createdHash = "";
  let offerSequence: number | null = null;
  let issuerAddress: string | null = null;
  let vaultAddress: string | null = null;
  let vaultSeed: string | null = null;
  let arbitratorAddress: string | null = null;
  let arbitratorSeed: string | null = null;
  const ledgerTxs: Record<string, string> = {};

  if (currency === "XRP") {
    const created = await submitEscrowCreate({
      buyerSeed: session.buyer_seed,
      sellerAddress: session.seller_address,
      drops,
      conditionHex: pair.conditionHex,
      cancelAfter,
    });
    createdHash = created.hash;
    offerSequence = created.offerSequence;
    ledgerTxs.escrowCreate = created.hash;
  } else {
    const issuer = await ensureTestnetRlusdIssuer();
    issuerAddress = issuer.address;
    ledgerTxs.buyerTrustSet = await submitTrustSet(session.buyer_seed, issuer.address);
    ledgerTxs.sellerTrustSet = await submitTrustSet(session.seller_seed, issuer.address);
    const topUp = await ensureBuyerRlusd({
      buyerSeed: session.buyer_seed,
      issuer,
      minimum: input.priceUsd,
    });
    if (topUp) ledgerTxs.rlusdTopUp = topUp;
    if (settlementMode === "multisig") {
      const vault = await setupMultisigVault({
        buyerSeed: session.buyer_seed,
        buyerAddress: session.buyer_address,
        sellerAddress: session.seller_address,
        issuer,
        amount: rlusdValue,
      });
      vaultAddress = vault.vaultAddress;
      vaultSeed = vault.vaultSeed;
      arbitratorAddress = vault.arbitratorAddress;
      arbitratorSeed = vault.arbitratorSeed;
      createdHash = vault.fundVaultTx;
      Object.assign(ledgerTxs, {
        vaultFundXrp: vault.vaultFundTx,
        arbitratorFundXrp: vault.arbitratorFundTx,
        vaultTrustSet: vault.vaultTrustTx,
        arbitratorTrustSet: vault.arbitratorTrustTx,
        signerListSet: vault.signerListTx,
        disableMaster: vault.disableMasterTx,
        vaultPayment: vault.fundVaultTx,
      });
    } else {
      const created = await submitTokenEscrowCreate({
        buyerSeed: session.buyer_seed,
        sellerAddress: session.seller_address,
        issuer: issuer.address,
        value: rlusdValue,
        conditionHex: pair.conditionHex,
        cancelAfter,
      });
      createdHash = created.hash;
      offerSequence = created.offerSequence;
      ledgerTxs.escrowCreate = created.hash;
    }
  }

  const id = newId(9);
  const buyerToken = newActionToken();
  const sellerToken = newActionToken();
  const now = new Date().toISOString();
  const timeline: TimelineEvent[] = [
    {
      at: now,
      label:
        settlementMode === "multisig"
          ? "RLUSD locked in a 2-of-3 vault"
          : currency === "RLUSD"
            ? "RLUSD locked with Token Escrow"
            : "Escrow locked on XRPL Testnet",
      detail:
        offerSequence == null
          ? `Vault payment ${createdHash}`
          : `EscrowCreate ${createdHash} · OfferSequence ${offerSequence}`,
    },
  ];

  await sql(
    `insert into deals (
      id, status, template, title, description, price_usd, inspection_days, cancel_window_seconds,
      escrow_drops, fee_usd, buyer_address, seller_address, buyer_seed, seller_seed,
      condition_hex, fulfillment_hex, cancel_after, offer_sequence, create_tx_hash, terms, timeline,
      buyer_token_hash, seller_token_hash, currency, settlement_mode, escrow_amount, issuer_address,
      vault_address, vault_seed, arbitrator_address, arbitrator_seed, ledger_txs
    ) values (
      $1, 'locked', $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12, $13,
      $14, $15, $16, $17, $18, $19::jsonb, $20::jsonb,
      $21, $22, $23, $24, $25, $26,
      $27, $28, $29, $30, $31::jsonb
    )`,
    [
      id,
      input.template,
      input.title,
      input.description,
      input.priceUsd,
      input.inspectionDays,
      cancelWindowSeconds,
      drops,
      lockSettleFee(input.priceUsd),
      session.buyer_address,
      session.seller_address,
      session.buyer_seed,
      session.seller_seed,
      pair.conditionHex,
      pair.fulfillmentHex,
      cancelAfter,
      offerSequence,
      createdHash,
      JSON.stringify(terms),
      JSON.stringify(timeline),
      hashActionToken(buyerToken),
      hashActionToken(sellerToken),
      currency,
      settlementMode,
      currency === "RLUSD" ? rlusdValue : String(escrowXrp),
      issuerAddress,
      vaultAddress,
      vaultSeed,
      arbitratorAddress,
      arbitratorSeed,
      JSON.stringify(ledgerTxs),
    ],
  );
  await sql(`update wallet_sessions set used_by_deal_id = $2 where id = $1`, [session.id, id]);
  return { deal: await getPublicDeal(id), buyerToken, sellerToken };
}

export async function getPublicDeal(id: string): Promise<PublicDeal> {
  const deal = await loadDeal(id);
  let buyerBalanceXrp: number | null = null;
  let sellerBalanceXrp: number | null = null;
  let buyerBalanceRlusd: number | null = null;
  let sellerBalanceRlusd: number | null = null;
  let vaultBalanceRlusd: number | null = null;
  try {
    const balances = await getBalances([deal.buyer_address, deal.seller_address]);
    buyerBalanceXrp = balances[deal.buyer_address] ?? null;
    sellerBalanceXrp = balances[deal.seller_address] ?? null;
  } catch {
    buyerBalanceXrp = null;
    sellerBalanceXrp = null;
  }
  if (deal.issuer_address) {
    try {
      buyerBalanceRlusd = await getRlusdBalance(deal.buyer_address, deal.issuer_address);
      sellerBalanceRlusd = await getRlusdBalance(deal.seller_address, deal.issuer_address);
      if (deal.vault_address) {
        vaultBalanceRlusd = await getRlusdBalance(deal.vault_address, deal.issuer_address);
      }
    } catch {
      buyerBalanceRlusd = null;
      sellerBalanceRlusd = null;
      vaultBalanceRlusd = null;
    }
  }
  return toPublicDeal(deal, buyerBalanceXrp, sellerBalanceXrp, {
    buyerBalanceRlusd,
    sellerBalanceRlusd,
    vaultBalanceRlusd,
  });
}

export async function submitProof(
  id: string,
  proof: Omit<DeliveryProof, "submittedAt">,
): Promise<PublicDeal> {
  const deal = await loadDeal(id);
  if (deal.status === "settled" || deal.status === "cancelled") {
    throw new Error("This deal is already closed");
  }
  if (deal.status === "disputed") {
    throw new Error("Withdraw the dispute before updating delivery proof");
  }
  const record: DeliveryProof = { ...proof, submittedAt: new Date().toISOString() };
  const timeline = appendEvent(deal.timeline, {
    at: record.submittedAt,
    label: "Seller submitted delivery proof",
    detail: proof.trackingNumber || proof.transferUrl || proof.notes.slice(0, 140),
  });
  await sql(
    `update deals
     set status = 'proof_submitted', proof = $2::jsonb, timeline = $3::jsonb, updated_at = now()
     where id = $1`,
    [id, JSON.stringify(record), JSON.stringify(timeline)],
  );
  return getPublicDeal(id);
}

export async function releaseDeal(
  id: string,
  approval: { checklistConfirmed: boolean; checkedCount: number },
): Promise<PublicDeal> {
  const deal = await loadDeal(id);
  if (!approval.checklistConfirmed || approval.checkedCount !== deal.terms.proofChecklist.length) {
    throw new Error("Confirm every delivery checklist item before releasing funds");
  }
  if (deal.status === "disputed") {
    throw new Error("Disputed funds stay locked. The evidence package does not release them.");
  }
  if (deal.status === "releasing") {
    throw new Error("Settlement is already in progress");
  }
  if (deal.status !== "proof_submitted") {
    throw new Error("The seller must submit delivery proof before the buyer can release funds");
  }
  if (deal.settlement_mode !== "multisig" && !deal.offer_sequence) {
    throw new Error("This deal is missing its escrow sequence");
  }
  if (!fulfillmentMatchesCondition(deal.fulfillment_hex, deal.condition_hex)) {
    throw new Error("Stored fulfillment does not match the on-ledger condition");
  }

  const claimed = await sql<{ id: string }>(
    `update deals set status = 'releasing', updated_at = now()
     where id = $1 and status = 'proof_submitted'
     returning id`,
    [id],
  );
  if (!claimed[0]) throw new Error("This deal is not ready for release");

  try {
    const finishedHash = await settleToSeller(deal);
    const at = new Date().toISOString();
    const ledgerTxs = { ...parseLedgerTxs(deal.ledger_txs), release: finishedHash };
    const timeline = appendEvent(deal.timeline, {
      at,
      label: "Buyer approved release",
      detail:
        deal.settlement_mode === "multisig"
          ? `2-of-3 Payment ${finishedHash}`
          : `EscrowFinish ${finishedHash}`,
    });
    await sql(
      `update deals
       set status = 'settled', finish_tx_hash = $2, timeline = $3::jsonb, ledger_txs = $4::jsonb, updated_at = now()
       where id = $1`,
      [id, finishedHash, JSON.stringify(timeline), JSON.stringify(ledgerTxs)],
    );
    return getPublicDeal(id);
  } catch (error) {
    await sql(
      `update deals set status = 'proof_submitted', updated_at = now()
       where id = $1 and status = 'releasing' and finish_tx_hash is null`,
      [id],
    );
    throw error;
  }
}

export async function openDispute(
  id: string,
  input: { openedBy: "buyer" | "seller"; reason: string; evidenceNotes: string },
): Promise<PublicDeal> {
  const deal = await loadDeal(id);
  if (deal.status === "settled" || deal.status === "cancelled") {
    throw new Error("This deal is already closed");
  }
  if (deal.dispute?.status === "open") throw new Error("A dispute is already open");
  const dispute: DisputeRecord = {
    openedAt: new Date().toISOString(),
    openedBy: input.openedBy,
    reason: input.reason,
    evidenceNotes: input.evidenceNotes,
    status: "open",
  };
  const timeline = appendEvent(deal.timeline, {
    at: dispute.openedAt,
    label: "Dispute opened",
    detail: "Release is frozen. LockSettle will organize evidence and will not move the funds.",
  });
  await sql(
    `update deals
     set status = 'disputed', dispute = $2::jsonb, timeline = $3::jsonb, updated_at = now()
     where id = $1`,
    [id, JSON.stringify(dispute), JSON.stringify(timeline)],
  );
  return getPublicDeal(id);
}

export async function withdrawDispute(id: string): Promise<PublicDeal> {
  const deal = await loadDeal(id);
  if (deal.dispute?.status !== "open") throw new Error("There is no open dispute to withdraw");
  const dispute: DisputeRecord = {
    ...deal.dispute,
    status: "withdrawn",
    withdrawnAt: new Date().toISOString(),
  };
  const nextStatus: DealStatus = deal.proof ? "proof_submitted" : "locked";
  const timeline = appendEvent(deal.timeline, {
    at: dispute.withdrawnAt!,
    label: "Dispute withdrawn",
    detail: "The parties closed the dispute. Buyer approval is available again if proof is on file.",
  });
  await sql(
    `update deals
     set status = $2, dispute = $3::jsonb, timeline = $4::jsonb, updated_at = now()
     where id = $1`,
    [id, nextStatus, JSON.stringify(dispute), JSON.stringify(timeline)],
  );
  return getPublicDeal(id);
}

export async function cancelDeal(id: string): Promise<PublicDeal> {
  const deal = await loadDeal(id);
  if (deal.status === "settled" || deal.status === "cancelled") {
    throw new Error("This deal is already closed");
  }
  if (deal.settlement_mode !== "multisig" && !deal.offer_sequence) {
    throw new Error("This deal is missing its escrow sequence");
  }
  if (!cancelReached(Number(deal.cancel_after))) {
    throw new Error("CancelAfter has not elapsed. The escrow stays locked until that ledger time.");
  }
  const cancelledHash = await refundToBuyer(deal);
  const at = new Date().toISOString();
  const ledgerTxs = { ...parseLedgerTxs(deal.ledger_txs), cancel: cancelledHash };
  const timeline = appendEvent(deal.timeline, {
    at,
    label: "Escrow cancelled after CancelAfter",
    detail:
      deal.settlement_mode === "multisig"
        ? `2-of-3 refund ${cancelledHash}. Locked RLUSD returned to the buyer.`
        : `EscrowCancel ${cancelledHash}. Locked funds returned to the buyer.`,
  });
  await sql(
    `update deals
     set status = 'cancelled', cancel_tx_hash = $2, timeline = $3::jsonb, ledger_txs = $4::jsonb, updated_at = now()
     where id = $1`,
    [id, cancelledHash, JSON.stringify(timeline), JSON.stringify(ledgerTxs)],
  );
  return getPublicDeal(id);
}

export async function refundDisputedDeal(id: string): Promise<PublicDeal> {
  const deal = await loadDeal(id);
  if (deal.status !== "disputed") throw new Error("A dispute refund is available only while a dispute is open");
  if (deal.settlement_mode !== "multisig") {
    throw new Error("Token escrow disputes stay locked until the parties withdraw the dispute or CancelAfter elapses");
  }
  const refundHash = await refundToBuyer(deal);
  const at = new Date().toISOString();
  const ledgerTxs = { ...parseLedgerTxs(deal.ledger_txs), disputeRefund: refundHash };
  const timeline = appendEvent(deal.timeline, {
    at,
    label: "Dispute refunded to the buyer",
    detail: `Buyer + arbitrator 2-of-3 Payment ${refundHash}`,
  });
  await sql(
    `update deals
     set status = 'cancelled', cancel_tx_hash = $2, timeline = $3::jsonb, ledger_txs = $4::jsonb, updated_at = now()
     where id = $1`,
    [id, refundHash, JSON.stringify(timeline), JSON.stringify(ledgerTxs)],
  );
  return getPublicDeal(id);
}

export async function releaseDisputedDeal(id: string): Promise<PublicDeal> {
  const deal = await loadDeal(id);
  if (deal.status !== "disputed") throw new Error("A disputed release is available only while a dispute is open");
  if (deal.settlement_mode !== "multisig") {
    throw new Error("Token escrow disputes stay locked until the parties withdraw the dispute");
  }
  if (!deal.proof) {
    throw new Error("The seller must submit delivery proof before a disputed vault can pay the seller");
  }
  if (!deal.vault_address || !deal.issuer_address || !deal.seller_seed || !deal.arbitrator_seed) {
    throw new Error("This vault is missing its signer keys");
  }
  const amount = deal.escrow_amount || String(deal.price_usd);
  const hash = await multisignVaultPayment({
    vaultAddress: deal.vault_address,
    destination: deal.seller_address,
    issuer: deal.issuer_address,
    value: amount,
    signerSeeds: [deal.seller_seed, deal.arbitrator_seed],
  });
  const at = new Date().toISOString();
  const ledgerTxs = { ...parseLedgerTxs(deal.ledger_txs), disputeRelease: hash };
  const timeline = appendEvent(deal.timeline, {
    at,
    label: "Dispute released to the seller",
    detail: `Seller + arbitrator 2-of-3 Payment ${hash}`,
  });
  await sql(
    `update deals
     set status = 'settled', finish_tx_hash = $2, timeline = $3::jsonb, ledger_txs = $4::jsonb, updated_at = now()
     where id = $1`,
    [id, hash, JSON.stringify(timeline), JSON.stringify(ledgerTxs)],
  );
  return getPublicDeal(id);
}

export async function evidencePackage(id: string) {
  const deal = await loadDeal(id);
  return {
    product: "LockSettle",
    network: "XRPL Testnet",
    generatedAt: new Date().toISOString(),
    guardrail:
      "This package organizes evidence for a 2-of-3 review by buyer, seller, and a neutral arbiter. LockSettle does not release disputed funds.",
    deal: {
      id: deal.id,
      status: deal.status,
      template: deal.template,
      title: deal.title,
      description: deal.description,
      priceUsd: Number(deal.price_usd),
      inspectionDays: deal.inspection_days,
      buyerAddress: deal.buyer_address,
      sellerAddress: deal.seller_address,
      condition: deal.condition_hex,
      offerSequence: deal.offer_sequence,
      createTxHash: deal.create_tx_hash,
      finishTxHash: deal.finish_tx_hash,
      cancelTxHash: deal.cancel_tx_hash,
      cancelAfterIso: rippleTimeToISOTime(Number(deal.cancel_after)),
      currency: deal.currency,
      settlementMode: deal.settlement_mode,
      issuerAddress: deal.issuer_address,
      vaultAddress: deal.vault_address,
      arbitratorAddress: deal.arbitrator_address,
    },
    terms: deal.terms,
    proof: deal.proof,
    dispute: deal.dispute,
    timeline: deal.timeline,
    requiredEvidence: deal.terms.disputeEvidence,
  };
}

async function loadDeal(id: string): Promise<DealRow> {
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(id)) throw new Error("Deal not found");
  const rows = await sql<DealRow>(`select * from deals where id = $1`, [id]);
  const deal = rows[0];
  if (!deal) throw new Error("Deal not found");
  return {
    ...deal,
    proof: parseJson(deal.proof),
    terms: parseJson(deal.terms) as DealTerms,
    dispute: parseJson(deal.dispute),
    timeline: parseJson(deal.timeline) ?? [],
    ledger_txs: parseLedgerTxs(deal.ledger_txs),
    currency: deal.currency || "XRP",
    settlement_mode: deal.settlement_mode || "xrp_escrow",
  };
}

function toPublicDeal(
  deal: DealRow,
  buyerBalanceXrp: number | null,
  sellerBalanceXrp: number | null,
  balances?: {
    buyerBalanceRlusd: number | null;
    sellerBalanceRlusd: number | null;
    vaultBalanceRlusd: number | null;
  },
): PublicDeal {
  const cancelAfter = Number(deal.cancel_after);
  const settled = deal.status === "settled";
  const currency = deal.currency || "XRP";
  const settlementMode = deal.settlement_mode || "xrp_escrow";
  const ledgerTxs = Object.entries(parseLedgerTxs(deal.ledger_txs)).map(([label, hash]) => ({
    label,
    hash,
    explorerUrl: explorerTx(hash),
  }));
  return {
    id: deal.id,
    createdAt: toIso(deal.created_at),
    updatedAt: toIso(deal.updated_at),
    status: deal.status,
    template: deal.template,
    title: deal.title,
    description: deal.description,
    priceUsd: Number(deal.price_usd),
    inspectionDays: deal.inspection_days,
    cancelWindowSeconds: deal.cancel_window_seconds,
    escrowXrp: Number(dropsToXrp(deal.escrow_drops || "0")),
    escrowAmount: deal.escrow_amount || (currency === "XRP" ? String(Number(dropsToXrp(deal.escrow_drops || "0"))) : String(deal.price_usd)),
    currency,
    settlementMode,
    feeUsd: Number(deal.fee_usd),
    buyerAddress: deal.buyer_address,
    sellerAddress: deal.seller_address,
    buyerBalanceXrp,
    sellerBalanceXrp,
    buyerBalanceRlusd: balances?.buyerBalanceRlusd ?? null,
    sellerBalanceRlusd: balances?.sellerBalanceRlusd ?? null,
    vaultBalanceRlusd: balances?.vaultBalanceRlusd ?? null,
    issuerAddress: deal.issuer_address,
    vaultAddress: deal.vault_address,
    arbitratorAddress: deal.arbitrator_address,
    ledgerTxs,
    conditionHex: deal.condition_hex,
    fulfillmentHex: settled ? deal.fulfillment_hex : null,
    cancelAfter,
    cancelAfterIso: rippleTimeToISOTime(cancelAfter),
    cancelAvailable:
      deal.status !== "settled" && deal.status !== "cancelled" && cancelReached(cancelAfter),
    offerSequence: deal.offer_sequence,
    createTxHash: deal.create_tx_hash,
    finishTxHash: deal.finish_tx_hash,
    cancelTxHash: deal.cancel_tx_hash,
    createExplorerUrl: deal.create_tx_hash ? explorerTx(deal.create_tx_hash) : null,
    finishExplorerUrl: deal.finish_tx_hash ? explorerTx(deal.finish_tx_hash) : null,
    cancelExplorerUrl: deal.cancel_tx_hash ? explorerTx(deal.cancel_tx_hash) : null,
    buyerExplorerUrl: explorerAccount(deal.buyer_address),
    sellerExplorerUrl: explorerAccount(deal.seller_address),
    proof: deal.proof,
    terms: deal.terms,
    dispute: deal.dispute,
    timeline: deal.timeline,
  };
}

function cancelReached(cancelAfter: number): boolean {
  const cancelMs = Date.parse(rippleTimeToISOTime(cancelAfter));
  return Number.isFinite(cancelMs) && Date.now() >= cancelMs;
}

function appendEvent(timeline: TimelineEvent[], event: TimelineEvent): TimelineEvent[] {
  return [...timeline, event];
}

function parseJson<T>(value: T | string | null): T | null {
  if (value == null) return null;
  if (typeof value === "string") return JSON.parse(value) as T;
  return value;
}

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function parseLedgerTxs(value: Record<string, string> | string | null | undefined): Record<string, string> {
  const parsed = parseJson<Record<string, string>>(value ?? null);
  return parsed && typeof parsed === "object" ? parsed : {};
}

async function settleToSeller(deal: DealRow): Promise<string> {
  if (deal.settlement_mode === "multisig") {
    if (!deal.vault_address || !deal.issuer_address) throw new Error("This vault is not ready");
    return multisignVaultPayment({
      vaultAddress: deal.vault_address,
      destination: deal.seller_address,
      issuer: deal.issuer_address,
      value: deal.escrow_amount || String(deal.price_usd),
      signerSeeds: [deal.buyer_seed, deal.seller_seed],
    });
  }
  if (!deal.offer_sequence) throw new Error("This deal is missing its escrow sequence");
  const finished = await submitEscrowFinish({
    submitterSeed: deal.seller_seed,
    ownerAddress: deal.buyer_address,
    offerSequence: deal.offer_sequence,
    conditionHex: deal.condition_hex,
    fulfillmentHex: deal.fulfillment_hex,
  });
  return finished.hash;
}

async function refundToBuyer(deal: DealRow): Promise<string> {
  if (deal.settlement_mode === "multisig") {
    if (!deal.vault_address || !deal.issuer_address || !deal.arbitrator_seed) {
      throw new Error("This vault is not ready for a refund");
    }
    return multisignVaultPayment({
      vaultAddress: deal.vault_address,
      destination: deal.buyer_address,
      issuer: deal.issuer_address,
      value: deal.escrow_amount || String(deal.price_usd),
      signerSeeds: [deal.buyer_seed, deal.arbitrator_seed],
    });
  }
  if (!deal.offer_sequence) throw new Error("This deal is missing its escrow sequence");
  const cancelled = await submitEscrowCancel({
    submitterSeed: deal.buyer_seed,
    ownerAddress: deal.buyer_address,
    offerSequence: deal.offer_sequence,
  });
  return cancelled.hash;
}
