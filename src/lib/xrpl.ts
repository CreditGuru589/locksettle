import { Client, Wallet, dropsToXrp, isoTimeToRippleTime, xrpToDrops, type SubmittableTransaction } from "xrpl";

export const TESTNET_WSS = "wss://s.altnet.rippletest.net:51233";
export const TESTNET_FAUCET = "https://faucet.altnet.rippletest.net/accounts";
export const TESTNET_EXPLORER_TX = "https://testnet.xrpl.org/transactions";
export const TESTNET_EXPLORER_ACCOUNT = "https://testnet.xrpl.org/accounts";

export type FundedWallet = {
  address: string;
  seed: string;
  fundTxHash: string;
  balanceXrp: number;
};

type JsonMap = Record<string, unknown>;

export async function withClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client(TESTNET_WSS, { connectionTimeout: 20_000 });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.disconnect().catch(() => undefined);
  }
}

export async function fundTestnetWallet(): Promise<FundedWallet> {
  const response = await fetch(TESTNET_FAUCET, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`Testnet faucet returned HTTP ${response.status}`);
  }
  const payload = (await response.json()) as {
    account?: { classicAddress?: string; address?: string; secret?: string };
    seed?: string;
    transactionHash?: string;
    balance?: number;
    amount?: number;
  };
  const address = payload.account?.classicAddress || payload.account?.address;
  const seed = payload.seed || payload.account?.secret;
  if (!address || !seed) {
    throw new Error("Testnet faucet did not return a funded account");
  }
  const balanceXrp = await waitForBalance(address);
  return {
    address,
    seed,
    fundTxHash: payload.transactionHash ?? "",
    balanceXrp,
  };
}

export async function waitForBalance(address: string, attempts = 12): Promise<number> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const balance = await getBalanceXrp(address);
      if (balance > 0) return balance;
    } catch (error) {
      lastError = error;
    }
    await sleep(1500);
  }
  throw new Error(
    lastError instanceof Error
      ? `Funded account was not visible on Testnet: ${lastError.message}`
      : "Funded account was not visible on Testnet",
  );
}

export async function getBalanceXrp(address: string): Promise<number> {
  return withClient(async (client) => {
    const response = await client.request({
      command: "account_info",
      account: address,
      ledger_index: "validated",
    });
    return Number(dropsToXrp(response.result.account_data.Balance));
  });
}

export async function getBalances(addresses: string[]): Promise<Record<string, number>> {
  return withClient(async (client) => {
    const entries = await Promise.all(
      addresses.map(async (address) => {
        try {
          const response = await client.request({
            command: "account_info",
            account: address,
            ledger_index: "validated",
          });
          return [address, Number(dropsToXrp(response.result.account_data.Balance))] as const;
        } catch {
          return [address, 0] as const;
        }
      }),
    );
    return Object.fromEntries(entries);
  });
}

export function cancelAfterRippleTime(secondsFromNow: number): number {
  const when = new Date(Date.now() + secondsFromNow * 1000);
  return isoTimeToRippleTime(when.toISOString());
}

export function xrpAmountToDrops(amountXrp: number): string {
  return xrpToDrops(amountXrp.toString());
}

export async function submitEscrowCreate(input: {
  buyerSeed: string;
  sellerAddress: string;
  drops: string;
  conditionHex: string;
  cancelAfter: number;
}): Promise<{ hash: string; offerSequence: number }> {
  const wallet = Wallet.fromSeed(input.buyerSeed);
  return withClient(async (client) => {
    const tx: SubmittableTransaction = {
      TransactionType: "EscrowCreate",
      Account: wallet.address,
      Destination: input.sellerAddress,
      Amount: input.drops,
      Condition: input.conditionHex,
      CancelAfter: input.cancelAfter,
    };
    const submitted = await client.submitAndWait(tx, { wallet, autofill: true });
    assertSuccess(submitted.result, "EscrowCreate");
    const offerSequence = readSequence(submitted.result);
    return { hash: readHash(submitted.result), offerSequence };
  });
}

export async function submitEscrowFinish(input: {
  submitterSeed: string;
  ownerAddress: string;
  offerSequence: number;
  conditionHex: string;
  fulfillmentHex: string;
}): Promise<{ hash: string }> {
  const wallet = Wallet.fromSeed(input.submitterSeed);
  return withClient(async (client) => {
    const tx: SubmittableTransaction = {
      TransactionType: "EscrowFinish",
      Account: wallet.address,
      Owner: input.ownerAddress,
      OfferSequence: input.offerSequence,
      Condition: input.conditionHex,
      Fulfillment: input.fulfillmentHex,
    };
    const submitted = await client.submitAndWait(tx, { wallet, autofill: true });
    assertSuccess(submitted.result, "EscrowFinish");
    return { hash: readHash(submitted.result) };
  });
}

export async function submitEscrowCancel(input: {
  submitterSeed: string;
  ownerAddress: string;
  offerSequence: number;
}): Promise<{ hash: string }> {
  const wallet = Wallet.fromSeed(input.submitterSeed);
  return withClient(async (client) => {
    const tx: SubmittableTransaction = {
      TransactionType: "EscrowCancel",
      Account: wallet.address,
      Owner: input.ownerAddress,
      OfferSequence: input.offerSequence,
    };
    const submitted = await client.submitAndWait(tx, { wallet, autofill: true });
    assertSuccess(submitted.result, "EscrowCancel");
    return { hash: readHash(submitted.result) };
  });
}

export function explorerTx(hash: string): string {
  return `${TESTNET_EXPLORER_TX}/${hash}`;
}

export function explorerAccount(address: string): string {
  return `${TESTNET_EXPLORER_ACCOUNT}/${address}`;
}

function assertSuccess(result: unknown, label: string) {
  const code = readResultCode(result);
  if (code !== "tesSUCCESS") {
    throw new Error(`${label} failed with ${code || "an unknown ledger result"}`);
  }
}

function readResultCode(result: unknown): string {
  const map = asMap(result);
  const meta = asMap(map.meta);
  const code = meta.TransactionResult;
  return typeof code === "string" ? code : "";
}

function readHash(result: unknown): string {
  const map = asMap(result);
  if (typeof map.hash === "string" && map.hash) return map.hash;
  const txJson = asMap(map.tx_json);
  if (typeof txJson.hash === "string" && txJson.hash) return txJson.hash;
  throw new Error("Ledger response did not include a transaction hash");
}

function readSequence(result: unknown): number {
  const map = asMap(result);
  const txJson = asMap(map.tx_json);
  const sequence = txJson.Sequence ?? map.Sequence;
  if (typeof sequence === "number") return sequence;
  throw new Error("EscrowCreate response did not include OfferSequence");
}

function asMap(value: unknown): JsonMap {
  return value && typeof value === "object" ? (value as JsonMap) : {};
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
