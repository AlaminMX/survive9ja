import { timingSafeEqual } from "node:crypto";
import { paymentConfig, paystack, readRaw, settleCharge, validReference } from "../../server/paystack.js";

export const config = { api: { bodyParser: false } };

// Operator retry for a single reported checkout. Only Paystack supplies charge
// details and only the original checkout owner can receive the entitlement.
export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") return response.status(405).end();
  const secret = process.env.PAYMENT_RECONCILE_SECRET;
  const token = Buffer.from(request.headers.authorization || "");
  const expected = Buffer.from("Bearer " + secret);
  if (!secret || secret.length < 32 || token.length !== expected.length ||
      !timingSafeEqual(token, expected)) return response.status(401).end();
  const settings = paymentConfig();
  if (!settings) return response.status(503).end();
  let reference;
  try {
    ({ reference } = JSON.parse(await readRaw(request)));
  } catch {
    return response.status(400).end();
  }
  if (!validReference(reference)) return response.status(400).end();
  let charge;
  try {
    charge = await paystack(settings, "/transaction/verify/" + reference);
  } catch (error) {
    return response.status(502).json({ stage: "provider", status: error.httpStatus });
  }
  if (!charge) return response.status(404).json({ stage: "missing" });
  const { status, amount, requested_amount, fees, currency, domain } = charge;
  const details = { status, amount, requested_amount, fees, currency, domain, matched: charge.reference === reference };
  try {
    const settled = await settleCharge(settings, reference, charge);
    return response.status(200).json({ ...details, settled });
  } catch (error) {
    return response.status(502).json({ ...details, stage: "database", code: error.dbCode });
  }
}
