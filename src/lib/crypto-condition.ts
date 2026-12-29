import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export type CryptoConditionPair = {
  preimageHex: string;
  conditionHex: string;
  fulfillmentHex: string;
};

/**
 * PREIMAGE-SHA-256 crypto-condition in the RFC binary DER form XRPL accepts.
 * Condition:   A0 25 80 20 <sha256(preimage)> 81 01 20
 * Fulfillment: A0 22 80 20 <preimage>
 */
export function createPreimageSha256Condition(preimage = randomBytes(32)): CryptoConditionPair {
  if (preimage.length !== 32) {
    throw new Error("PREIMAGE-SHA-256 preimage must be 32 bytes");
  }
  const fingerprint = createHash("sha256").update(preimage).digest();
  const fulfillment = Buffer.concat([Buffer.from([0xa0, 0x22, 0x80, 0x20]), preimage]);
  const condition = Buffer.concat([
    Buffer.from([0xa0, 0x25, 0x80, 0x20]),
    fingerprint,
    Buffer.from([0x81, 0x01, 0x20]),
  ]);
  return {
    preimageHex: preimage.toString("hex").toUpperCase(),
    conditionHex: condition.toString("hex").toUpperCase(),
    fulfillmentHex: fulfillment.toString("hex").toUpperCase(),
  };
}

export function fulfillmentMatchesCondition(fulfillmentHex: string, conditionHex: string): boolean {
  const fulfillment = Buffer.from(fulfillmentHex, "hex");
  if (fulfillment.length !== 36) return false;
  if (fulfillment[0] !== 0xa0 || fulfillment[1] !== 0x22 || fulfillment[2] !== 0x80 || fulfillment[3] !== 0x20) {
    return false;
  }
  const rebuilt = createPreimageSha256Condition(fulfillment.subarray(4));
  const expected = Buffer.from(conditionHex, "hex");
  const actual = Buffer.from(rebuilt.conditionHex, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
