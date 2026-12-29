import {
  AccountSetAsfFlags,
  Wallet,
  multisign,
  type Payment,
  type SubmittableTransaction,
} from "xrpl";
import { sql } from "./db";
import { fundTestnetWallet, withClient } from "./xrpl";

export const RLUSD_CURRENCY = "524C555344000000000000000000000000000000";
export const MAINNET_RLUSD_ISSUER = "rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De";
export const DEMO_RLUSD_MINT = "10000";

const LSF_DEFAULT_RIPPLE = 0x00800000;
const LSF_ALLOW_TRUSTLINE_LOCKING = 0x40000000;
const LSF_DISABLE_MASTER = 0x00100000;

export type IssuedAmount = {
  currency: string;
  issuer: string;
  value: string;
};

export type IssuerRecord = {
  address: string;
  seed: string;
};

type ConfigRow = { value: IssuerRecord | string };

export function rlusdAmount(issuer: string, value: string | number): IssuedAmount {
  return { currency: RLUSD_CURRENCY, issuer, value: String(value) };
}

export async function ensureTestnetRlusdIssuer(): Promise<IssuerRecord> {
  const existing = await readIssuer();
  if (existing && (await issuerReady(existing.address))) {
    await ensureIssuerFlags(existing);
    return existing;
  }
  const funded = await fundTestnetWallet();
  const issuer = { address: funded.address, seed: funded.seed };
  await ensureIssuerFlags(issuer);
  await sql(
    `insert into ledger_config (key, value, updated_at)
     values ('rlusd_issuer', $1::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify(issuer)],
  );
  return issuer;
}

export async function prepareRlusdWallets(input: {
  buyerSeed: string;
  sellerSeed: string;
  issuer: IssuerRecord;
}): Promise<{ buyerTrustTx: string; sellerTrustTx: string; mintTx: string }> {
  const buyerTrustTx = await submitTrustSet(input.buyerSeed, input.issuer.address);
  const sellerTrustTx = await submitTrustSet(input.sellerSeed, input.issuer.address);
  const buyer = Wallet.fromSeed(input.buyerSeed);
  const mintTx = await payIssued({
    fromSeed: input.issuer.seed,
    destination: buyer.address,
    issuer: input.issuer.address,
    value: DEMO_RLUSD_MINT,
  });
  return { buyerTrustTx, sellerTrustTx, mintTx };
}

export async function ensureBuyerRlusd(input: {
  buyerSeed: string;
  issuer: IssuerRecord;
  minimum: number;
}): Promise<string | null> {
  const buyer = Wallet.fromSeed(input.buyerSeed);
  const balance = await getRlusdBalance(buyer.address, input.issuer.address);
  if (balance >= input.minimum) return null;
  const topUp = Math.ceil(input.minimum - balance);
  return payIssued({
    fromSeed: input.issuer.seed,
    destination: buyer.address,
    issuer: input.issuer.address,
    value: String(topUp),
  });
}

export async function submitTrustSet(seed: string, issuer: string): Promise<string> {
  const wallet = Wallet.fromSeed(seed);
  return submitSigned(wallet, {
    TransactionType: "TrustSet",
    Account: wallet.address,
    LimitAmount: rlusdAmount(issuer, "1000000000"),
  });
}

export async function payIssued(input: {
  fromSeed: string;
  destination: string;
  issuer: string;
  value: string;
}): Promise<string> {
  const wallet = Wallet.fromSeed(input.fromSeed);
  return submitSigned(wallet, {
    TransactionType: "Payment",
    Account: wallet.address,
    Destination: input.destination,
    Amount: rlusdAmount(input.issuer, input.value),
  });
}

export async function submitTokenEscrowCreate(input: {
  buyerSeed: string;
  sellerAddress: string;
  issuer: string;
  value: string;
  conditionHex: string;
  cancelAfter: number;
}): Promise<{ hash: string; offerSequence: number }> {
  const wallet = Wallet.fromSeed(input.buyerSeed);
  return withClient(async (client) => {
    const tx: SubmittableTransaction = {
      TransactionType: "EscrowCreate",
      Account: wallet.address,
      Destination: input.sellerAddress,
      Amount: rlusdAmount(input.issuer, input.value),
      Condition: input.conditionHex,
      CancelAfter: input.cancelAfter,
    };
    const submitted = await client.submitAndWait(tx, { wallet, autofill: true });
    assertSuccess(submitted.result, "EscrowCreate");
    return { hash: readHash(submitted.result), offerSequence: readSequence(submitted.result) };
  });
}

export async function setupMultisigVault(input: {
  buyerSeed: string;
  sellerAddress: string;
  buyerAddress: string;
  issuer: IssuerRecord;
  amount: string;
}): Promise<{
  vaultAddress: string;
  vaultSeed: string;
  arbitratorAddress: string;
  arbitratorSeed: string;
  vaultFundTx: string;
  arbitratorFundTx: string;
  vaultTrustTx: string;
  arbitratorTrustTx: string;
  signerListTx: string;
  disableMasterTx: string;
  fundVaultTx: string;
}> {
  const vault = await fundTestnetWallet();
  const arbitrator = await fundTestnetWallet();
  const vaultTrustTx = await submitTrustSet(vault.seed, input.issuer.address);
  const arbitratorTrustTx = await submitTrustSet(arbitrator.seed, input.issuer.address);
  const vaultWallet = Wallet.fromSeed(vault.seed);
  const signerListTx = await submitSigned(vaultWallet, {
    TransactionType: "SignerListSet",
    Account: vaultWallet.address,
    SignerQuorum: 2,
    SignerEntries: [
      { SignerEntry: { Account: input.buyerAddress, SignerWeight: 1 } },
      { SignerEntry: { Account: input.sellerAddress, SignerWeight: 1 } },
      { SignerEntry: { Account: arbitrator.address, SignerWeight: 1 } },
    ],
  });
  const disableMasterTx = await submitSigned(vaultWallet, {
    TransactionType: "AccountSet",
    Account: vaultWallet.address,
    SetFlag: AccountSetAsfFlags.asfDisableMaster,
  });
  const fundVaultTx = await payIssued({
    fromSeed: input.buyerSeed,
    destination: vault.address,
    issuer: input.issuer.address,
    value: input.amount,
  });
  return {
    vaultAddress: vault.address,
    vaultSeed: vault.seed,
    arbitratorAddress: arbitrator.address,
    arbitratorSeed: arbitrator.seed,
    vaultFundTx: vault.fundTxHash,
    arbitratorFundTx: arbitrator.fundTxHash,
    vaultTrustTx,
    arbitratorTrustTx,
    signerListTx,
    disableMasterTx,
    fundVaultTx,
  };
}

export async function multisignVaultPayment(input: {
  vaultAddress: string;
  destination: string;
  issuer: string;
  value: string;
  signerSeeds: [string, string];
}): Promise<string> {
  return withClient(async (client) => {
    const payment: Payment = {
      TransactionType: "Payment",
      Account: input.vaultAddress,
      Destination: input.destination,
      Amount: rlusdAmount(input.issuer, input.value),
    };
    const prepared = await client.autofill(payment);
    prepared.Fee = String(Math.max(Number(prepared.Fee) * 3, 36));
    prepared.SigningPubKey = "";
    const blobs = input.signerSeeds.map((seed) => Wallet.fromSeed(seed).sign(prepared, true).tx_blob);
    const signed = multisign(blobs);
    const submitted = await client.submitAndWait(signed);
    assertSuccess(submitted.result, "Multisigned Payment");
    return readHash(submitted.result);
  });
}

export async function getRlusdBalance(address: string, issuer: string): Promise<number> {
  return withClient(async (client) => {
    try {
      const response = await client.request({
        command: "account_lines",
        account: address,
        peer: issuer,
        ledger_index: "validated",
      });
      const line = response.result.lines.find(
        (item) => item.currency === RLUSD_CURRENCY || item.currency === "RLUSD",
      );
      return line ? Number(line.balance) : 0;
    } catch {
      return 0;
    }
  });
}

export async function vaultMasterDisabled(address: string): Promise<boolean> {
  return withClient(async (client) => {
    const response = await client.request({
      command: "account_info",
      account: address,
      ledger_index: "validated",
    });
    return (response.result.account_data.Flags & LSF_DISABLE_MASTER) !== 0;
  });
}

async function ensureIssuerFlags(issuer: IssuerRecord): Promise<void> {
  const flags = await accountFlags(issuer.address);
  const wallet = Wallet.fromSeed(issuer.seed);
  if ((flags & LSF_DEFAULT_RIPPLE) === 0) {
    await submitSigned(wallet, {
      TransactionType: "AccountSet",
      Account: wallet.address,
      SetFlag: AccountSetAsfFlags.asfDefaultRipple,
    });
  }
  if ((flags & LSF_ALLOW_TRUSTLINE_LOCKING) === 0) {
    await submitSigned(wallet, {
      TransactionType: "AccountSet",
      Account: wallet.address,
      SetFlag: AccountSetAsfFlags.asfAllowTrustLineLocking,
    });
  }
}

async function issuerReady(address: string): Promise<boolean> {
  try {
    await accountFlags(address);
    return true;
  } catch {
    return false;
  }
}

async function accountFlags(address: string): Promise<number> {
  return withClient(async (client) => {
    const response = await client.request({
      command: "account_info",
      account: address,
      ledger_index: "validated",
    });
    return response.result.account_data.Flags;
  });
}

async function readIssuer(): Promise<IssuerRecord | null> {
  const rows = await sql<ConfigRow>(`select value from ledger_config where key = 'rlusd_issuer'`);
  const value = rows[0]?.value;
  if (!value) return null;
  const parsed = typeof value === "string" ? (JSON.parse(value) as IssuerRecord) : value;
  if (!parsed.address || !parsed.seed) return null;
  return parsed;
}

async function submitSigned(wallet: Wallet, tx: SubmittableTransaction): Promise<string> {
  return withClient(async (client) => {
    const submitted = await client.submitAndWait(tx, { wallet, autofill: true });
    assertSuccess(submitted.result, tx.TransactionType);
    return readHash(submitted.result);
  });
}

function assertSuccess(result: unknown, label: string) {
  const map = result && typeof result === "object" ? (result as Record<string, unknown>) : {};
  const meta = map.meta && typeof map.meta === "object" ? (map.meta as Record<string, unknown>) : {};
  const code = typeof meta.TransactionResult === "string" ? meta.TransactionResult : "";
  if (code !== "tesSUCCESS") throw new Error(`${label} failed with ${code || "an unknown ledger result"}`);
}

function readHash(result: unknown): string {
  const map = result && typeof result === "object" ? (result as Record<string, unknown>) : {};
  if (typeof map.hash === "string" && map.hash) return map.hash;
  const txJson = map.tx_json && typeof map.tx_json === "object" ? (map.tx_json as Record<string, unknown>) : {};
  if (typeof txJson.hash === "string" && txJson.hash) return txJson.hash;
  throw new Error("Ledger response did not include a transaction hash");
}

function readSequence(result: unknown): number {
  const map = result && typeof result === "object" ? (result as Record<string, unknown>) : {};
  const txJson = map.tx_json && typeof map.tx_json === "object" ? (map.tx_json as Record<string, unknown>) : {};
  const sequence = txJson.Sequence ?? map.Sequence;
  if (typeof sequence === "number") return sequence;
  throw new Error("EscrowCreate response did not include OfferSequence");
}
