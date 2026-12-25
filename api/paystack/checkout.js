import {
  paymentConfig,
  paystack,
  readRaw,
  supabase,
  verifyCertificate,
} from "../../server/paystack.js";

export const config = { api: { bodyParser: false } };

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  const settings = paymentConfig();
  if (request.method === "GET")
    return response.status(200).json({ enabled: Boolean(settings) });
  if (request.method !== "POST")
    return response.status(405).json({ error: "Method not allowed." });
  if (!settings)
    return response
      .status(503)
      .json({ error: "Payments are unavailable at the moment." });
  const token =
    request.headers.authorization?.match(/^Bearer ([\w.-]+)$/i)?.[1];
  if (!token)
    return response.status(401).json({ error: "Sign in to pay." });
  let pack, product, verify;
  try {
    ({ pack, product, verify } = JSON.parse(await readRaw(request)));
  } catch {
    return response.status(400).json({ error: "Invalid checkout request." });
  }
  if (product !== "certificate" || pack !== undefined)
    return response.status(400).json({ error: "Choose a Certificate of Survival." });
  try {
    const client = supabase(settings, token);
    const {
      data: { user },
      error: userError,
    } = await client.auth.getUser(token);
    if (userError || !user?.email || !user.email_confirmed_at)
      return response
        .status(401)
        .json({ error: "Sign in with a confirmed email address." });
    if (verify !== undefined) {
      const settled = await verifyCertificate(settings, verify, user.email);
      return response.status(200).json({ settled });
    }
    const { data: payment, error } = await client.rpc("start_certificate_payment");
    if (error || payment?.amount !== 35000 || !payment.reference)
      return response
        .status(400)
        .json({ error: error?.message || "Checkout couldn’t start." });
    const origin =
      process.env.SURVIVE9JA_SITE_URL || "https://www.survive9ja.com.ng";
    const callback = new URL(
      "/profile/certificate?checkout=1",
      origin,
    );
    if (callback.protocol !== "https:") throw Error("Invalid checkout origin.");
    const checkout = await paystack(settings, "/transaction/initialize", {
      email: user.email,
      amount: payment.amount,
      currency: "NGN",
      reference: payment.reference,
      callback_url: callback.href,
    });
    const destination = new URL(checkout.authorization_url);
    if (
      destination.origin !== "https://checkout.paystack.com" ||
      checkout.reference !== payment.reference
    )
      throw Error("Unexpected checkout response.");
    return response.status(200).json({ url: destination.href });
  } catch {
    return response
      .status(502)
      .json({ error: "Checkout couldn’t start. Try again later." });
  }
}
