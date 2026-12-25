import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";

export function paymentConfig() {
  const env = process.env;
  const mode = env.PAYSTACK_MODE || "test";
  const secret = env.PAYSTACK_SECRET_KEY;
  const projectUrl =
    env.SUPABASE_URL || env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey =
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.SUPABASE_PUBLISHABLE_DEFAULT_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
  if (
    (env.VERCEL_ENV === "production" && mode !== "live") ||
    !["test", "live"].includes(mode) ||
    !secret?.startsWith(`sk_${mode}_`) ||
    !projectUrl ||
    !publicKey ||
    !serviceKey
  )
    return null;
  return { mode, secret, projectUrl, publicKey, serviceKey };
}

export function supabase(config, token) {
  return createClient(
    config.projectUrl,
    token ? config.publicKey : config.serviceKey,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: token
        ? { headers: { Authorization: "Bearer " + token } }
        : undefined,
    },
  );
}

export async function readRaw(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    const buffer = Buffer.from(chunk);
    length += buffer.length;
    if (length > 65536) throw Error("Request too large.");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

export function validSignature(secret, raw, signature) {
  if (typeof signature !== "string" || !/^[0-9a-f]{128}$/i.test(signature))
    return false;
  const expected = createHmac("sha512", secret).update(raw).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export async function paystack(config, url, body) {
  const response = await fetch("https://api.paystack.co" + url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + config.secret,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(9000),
  });
  const payload = await response.json().catch(() => ({}));
  // Only an explicit provider response can release a missing initialization.
  if (url.startsWith("/transaction/verify/") && [400, 404].includes(response.status) &&
      payload.status === false && /^transaction(?: reference)? not found[.]?$/i.test(payload.message))
    return null;
  if (!response.ok || payload.status !== true || !payload.data)
    throw Object.assign(Error("Paystack request failed."), { httpStatus: response.status });
  return payload.data;
}

export function validReference(reference) {
  return typeof reference === "string" &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(reference);
}

// A browser return and a signed event can race. Both settle the original
// database owner through the same row-locked, idempotent function.
export async function verifyCertificate(settings, reference) {
  if (!validReference(reference)) return false;
  const charge = await paystack(settings, "/transaction/verify/" + reference);
  return settleCharge(settings, reference, charge);
}

const certificatePrice = 35000;

// Paystack reports the gross charge when the customer covers processing.
// Only exclude a fee independently itemized on the verified transaction.
function matchesPrice({ amount, requested_amount: requested, fees }) {
  if (requested != null && requested !== certificatePrice) return false;
  if (amount === certificatePrice) return true;
  return requested === certificatePrice && Number.isSafeInteger(amount) &&
    Number.isSafeInteger(fees) && fees > 0 && amount - fees === certificatePrice;
}

export async function recoverCertificate(settings, attempt, email) {
  const { reference } = attempt;
  if (!validReference(reference)) throw Error("Invalid payment reference.");
  const charge = await paystack(settings, "/transaction/verify/" + reference);
  if (charge && (charge.reference !== reference || charge.domain !== settings.mode ||
      !matchesPrice(charge) || charge.currency !== "NGN" ||
      charge.customer?.email?.toLowerCase() !== email.toLowerCase()))
    throw Error("Payment details do not match.");
  if (attempt.can_close && (charge === null || ["failed", "abandoned"].includes(charge?.status))) {
    const result = await supabase(settings).rpc("close_certificate_payment", { p_reference: reference });
    if (result.error) throw Error("Unable to update payment.");
    return { retry: result.data === true, reference };
  }
  return { settled: await settleCharge(settings, reference, charge), reference };
}

export async function settleCharge(settings, reference, charge) {
  if (
    charge?.status !== "success" ||
    charge.reference !== reference ||
    charge.domain !== settings.mode ||
    charge.currency !== "NGN" ||
    !matchesPrice(charge)
  ) return false;
  const result = await supabase(settings).rpc("settle_paystack_payment", {
    p_reference: reference,
    p_amount: certificatePrice,
    p_currency: charge.currency,
  });
  if (result.error) throw Object.assign(Error("Payment settlement unavailable."), { dbCode: result.error.code });
  return result.data === true;
}
