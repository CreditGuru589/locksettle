import { formatUsd, lockSettleFee, quoteFees } from "./fees";
import { templateById, type TemplateId } from "./templates";

export type DealTermsInput = {
  template: TemplateId;
  title: string;
  description: string;
  priceUsd: number;
  inspectionDays: number;
};

export type DealTerms = {
  agreementSummary: string[];
  proofChecklist: string[];
  disputeEvidence: string[];
  releaseRule: string;
};

export function draftDealTerms(input: DealTermsInput): DealTerms {
  const template = templateById(input.template);
  const fee = lockSettleFee(input.priceUsd);
  const quote = quoteFees(input.priceUsd);
  const windowLabel =
    input.inspectionDays === 1 ? "1 day" : `${input.inspectionDays} days`;
  const item = input.title.trim();
  const detail = input.description.trim();

  const sharedAgreement = [
    `This LockSettle escrow covers “${item}” for ${formatUsd(input.priceUsd)}.`,
    `Deal type: ${template.name}. The parties described the sale as: ${detail}`,
    `The buyer locks ${formatUsd(input.priceUsd)} as RLUSD, a dollar-pegged stablecoin, so the sale amount stays stable while funds sit in escrow. XRP remains available as a secondary currency. LockSettle does not take custody of the funds.`,
    `The LockSettle fee for this sale is ${formatUsd(fee)} (0.25%, $15 minimum, $250 cap). The XRPL network fee is under $0.001. A comparable Escrow.com standard tiered estimate for this amount is ${formatUsd(quote.escrowComFeeUsd)}.`,
    `The inspection and review window is ${windowLabel} after the seller submits delivery proof.`,
    `Funds release to the seller only after the buyer reviews the proof checklist and approves release. Approval submits the cryptographic fulfillment that finishes the escrow.`,
    `If the buyer does not approve, and the cancellation time passes, the escrow can be cancelled and the locked amount returns to the buyer.`,
    `If either party opens a dispute, LockSettle organizes the evidence package and freezes release. The drafting engine never releases disputed funds on its own.`,
  ];

  const byTemplate: Record<TemplateId, { checklist: string[]; evidence: string[]; release: string }> = {
    physical: {
      checklist: [
        `Seller ships “${item}” with a tracked carrier and keeps the receipt.`,
        "Seller submits the carrier name, tracking number, and ship date on the deal page.",
        "Seller adds packing notes, and a serial number, VIN, or other identifier when the item has one.",
        `Buyer tracks delivery and inspects the item during the ${windowLabel} window.`,
        "Buyer confirms the item matches the agreed description, condition, and included accessories.",
        "Buyer approves release only after inspection. A mismatch stays in the inspection window or moves to dispute.",
      ],
      evidence: [
        "The listing or written description the parties agreed to, including condition and included items.",
        "Carrier tracking history, delivery confirmation, and the tracking number submitted on the deal.",
        "Photos or video of the item at packing and at receipt, including identifiers such as a serial number or VIN.",
        "Inspection notes written inside the review window, describing any mismatch, damage, or missing item.",
        "Messages between buyer and seller about shipping, condition, or a requested return.",
      ],
      release:
        "Release after tracked delivery and a completed inspection that matches the agreed goods.",
    },
    digital: {
      checklist: [
        `Seller starts the transfer of “${item}” through the registrar, marketplace, or account owner named in the deal.`,
        "Seller submits the transfer confirmation URL and the date the transfer was initiated.",
        "Seller provides registrar, WHOIS, admin, or account-ownership proof that control moved to the buyer.",
        "Buyer confirms the asset resolves, the login or admin rights work, and the public record matches the buyer.",
        `Buyer uses the ${windowLabel} window to check that credentials, DNS, billing, and included assets transferred.`,
        "Buyer approves release only after transfer confirmation and ownership proof are both present.",
      ],
      evidence: [
        "The agreed asset identifier: domain, repository, store listing, account, or IP description.",
        "Registrar, marketplace, or platform transfer confirmation, including timestamps.",
        "WHOIS, DNS, admin console, or ownership screenshots from before and after the transfer.",
        "A record of credentials or access handed over, with secrets redacted in the exported package.",
        "Notes of any asset, renewal, or included property that did not transfer.",
      ],
      release:
        "Release after the buyer confirms transfer and can verify control of the digital asset.",
    },
    services: {
      checklist: [
        `Seller completes the milestone for “${item}” described in the deal.`,
        "Seller submits the deliverable link, files, or access the buyer needs to review the work.",
        "Seller notes what was delivered, what is out of scope, and any remaining follow-up.",
        `Buyer reviews the deliverable against the agreed milestone during the ${windowLabel} window.`,
        "Buyer records acceptance, or a specific list of gaps, before the window closes.",
        "Buyer approves release only when the milestone matches the agreed acceptance criteria.",
      ],
      evidence: [
        "The agreed scope, milestone definition, and acceptance criteria.",
        "The submitted deliverable, with dates and links.",
        "Buyer review notes that accept the work or list specific unmet criteria.",
        "Messages about revisions, deadlines, or scope changes.",
        "Proof of access, deployment, or handoff if the milestone includes a live delivery.",
      ],
      release:
        "Release after the buyer accepts the submitted milestone against the agreed criteria.",
    },
    custom: {
      checklist: [
        `Seller completes delivery of “${item}” as described by the parties.`,
        "Seller submits delivery proof: notes, references, and any transfer or tracking link.",
        "Seller states what the buyer should check before approving.",
        `Buyer reviews that proof during the ${windowLabel} window.`,
        "Buyer confirms the delivery matches the written deal description.",
        "Buyer approves release only after that review. Unresolved gaps go to dispute, not automatic release.",
      ],
      evidence: [
        "The written deal description and any agreed price or delivery terms.",
        "Delivery proof submitted on the deal page, including links and timestamps.",
        "Buyer review notes from inside the inspection window.",
        "Messages that change or clarify what delivery required.",
        "Any third-party record that shows whether delivery happened.",
      ],
      release:
        "Release after the buyer confirms the custom delivery matches the written deal.",
    },
  };

  const selected = byTemplate[input.template];
  return {
    agreementSummary: sharedAgreement,
    proofChecklist: selected.checklist,
    disputeEvidence: selected.evidence,
    releaseRule: selected.release,
  };
}
