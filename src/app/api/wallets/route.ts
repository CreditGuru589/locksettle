import { createWalletSession } from "@/lib/deals";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  DEMO_RLUSD_MINT,
  ensureTestnetRlusdIssuer,
  getRlusdBalance,
  prepareRlusdWallets,
} from "@/lib/rlusd";
import { jsonError } from "@/lib/validate";
import { explorerAccount, explorerTx, fundTestnetWallet } from "@/lib/xrpl";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST() {
  try {
    await enforceRateLimit("wallets:global", 24, 60);
    const buyer = await fundTestnetWallet();
    const seller = await fundTestnetWallet();
    const issuer = await ensureTestnetRlusdIssuer();
    const prepared = await prepareRlusdWallets({
      buyerSeed: buyer.seed,
      sellerSeed: seller.seed,
      issuer,
    });
    const [buyerRlusd, sellerRlusd] = await Promise.all([
      getRlusdBalance(buyer.address, issuer.address),
      getRlusdBalance(seller.address, issuer.address),
    ]);
    const sessionId = await createWalletSession({
      buyerAddress: buyer.address,
      sellerAddress: seller.address,
      buyerSeed: buyer.seed,
      sellerSeed: seller.seed,
      buyerFundTx: buyer.fundTxHash,
      sellerFundTx: seller.fundTxHash,
      issuerAddress: issuer.address,
      mintTx: prepared.mintTx,
      buyerTrustTx: prepared.buyerTrustTx,
      sellerTrustTx: prepared.sellerTrustTx,
    });
    return Response.json({
      sessionId,
      network: "XRPL Testnet",
      faucet: "https://faucet.altnet.rippletest.net/accounts",
      issuer: {
        address: issuer.address,
        explorerUrl: explorerAccount(issuer.address),
        currency: "RLUSD",
        note: "LockSettle Testnet RLUSD issuer. Demo tokens for this sandbox, separate from Ripple’s Mainnet RLUSD issuer.",
      },
      mint: {
        amount: DEMO_RLUSD_MINT,
        txHash: prepared.mintTx,
        explorerUrl: explorerTx(prepared.mintTx),
      },
      buyer: {
        address: buyer.address,
        balanceXrp: buyer.balanceXrp,
        balanceRlusd: buyerRlusd,
        fundTxHash: buyer.fundTxHash,
        trustTxHash: prepared.buyerTrustTx,
        explorerUrl: explorerAccount(buyer.address),
        fundExplorerUrl: buyer.fundTxHash ? explorerTx(buyer.fundTxHash) : null,
        trustExplorerUrl: explorerTx(prepared.buyerTrustTx),
      },
      seller: {
        address: seller.address,
        balanceXrp: seller.balanceXrp,
        balanceRlusd: sellerRlusd,
        fundTxHash: seller.fundTxHash,
        trustTxHash: prepared.sellerTrustTx,
        explorerUrl: explorerAccount(seller.address),
        fundExplorerUrl: seller.fundTxHash ? explorerTx(seller.fundTxHash) : null,
        trustExplorerUrl: explorerTx(prepared.sellerTrustTx),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.startsWith("Too many requests") ? 429 : 502;
    return jsonError(error, status);
  }
}
