import {
  paymentConfig,
  validReference,
  readRaw,
  verifyCertificate,
  validSignature,
} from "../../server/paystack.js";

export const config = { api: { bodyParser: false } };

export default async function handler(request, response) {
  if (request.method !== "POST") return response.status(405).end();
  const settings = paymentConfig();
  if (!settings) return response.status(503).end();
  let raw;
  try {
    raw = await readRaw(request);
  } catch {
    return response.status(400).end();
  }
  if (
    !validSignature(
      settings.secret,
      raw,
      request.headers["x-paystack-signature"],
    )
  )
    return response.status(401).end();
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return response.status(400).end();
  }
  if (event?.event !== "charge.success") return response.status(200).end();
  const reference = event.data?.reference;
  if (!validReference(reference)) return response.status(200).end();
  try {
    const settled = await verifyCertificate(settings, reference);
    return response.status(settled ? 200 : 400).end();
  } catch {
    return response.status(503).end();
  }
}
