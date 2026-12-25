import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { Readable } from "node:stream";
import { beforeEach, test } from "node:test";
import checkout from "../api/paystack/checkout.js";
import webhook from "../api/paystack/webhook.js";

const reference = "d219822b-aa07-47b4-b541-a72f48720e63";
const secret = "sk_test_fixture";
const project = "https://fixture.supabase.co";
const paystack = "https://api.paystack.co/transaction/";
const url = "https://checkout.paystack.com/example";
const member = { email: "member@example.com", email_confirmed_at: "2026-01-01" };
const auth = { authorization: "Bearer member-token" };
const charge = { reference, status: "success", amount: 35000, currency: "NGN", domain: "test" };

beforeEach((t) => {
  const original = process.env;
  process.env = {
    ...original,
    PAYSTACK_MODE: "test",
    PAYSTACK_SECRET_KEY: secret,
    SUPABASE_URL: project,
    SUPABASE_PUBLISHABLE_KEY: "public-key",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
    VERCEL_ENV: "development",
    SURVIVE9JA_SITE_URL: "",
  };
  t.after(() => { process.env = original; });
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected outbound request");
  });
});

function mockResponses(...responses) {
  const requests = [];
  fetch.mock.mockImplementation(async (input, options) => {
    const request = new Request(input, options);
    requests.push({
      url: request.url,
      authorization: request.headers.get("authorization"),
      body: request.body ? await request.json() : undefined,
    });
    const next = responses.shift();
    return next instanceof Response ? next : Response.json(next);
  });
  return requests;
}

async function invoke(handler, body, headers = {}) {
  const request = Readable.from(body === undefined ? [] : [JSON.stringify(body)]);
  request.method = body === undefined ? "GET" : "POST";
  request.headers = headers;
  const response = {
    headers: new Headers(),
    setHeader(name, value) { this.headers.set(name, value); },
    status(code) { this.code = code; return this; },
    json(value) { this.body = value; },
    end() {},
  };
  await handler(request, response);
  return response;
}

function notify() {
  const event = { event: "charge.success", data: { reference, amount: 1 } };
  const signature = createHmac("sha512", secret).update(JSON.stringify(event)).digest("hex");
  return invoke(webhook, event, { "x-paystack-signature": signature });
}

test("checkout availability exposes only a boolean and disables test payments in production", async () => {
  const availability = await invoke(checkout);
  assert.equal(availability.code, 200);
  assert.match(availability.headers.get("cache-control"), /\bno-store\b/i);
  assert.deepEqual(availability.body, { enabled: true });
  process.env.VERCEL_ENV = "production";
  assert.deepEqual((await invoke(checkout)).body, { enabled: false });
  assert.equal((await invoke(checkout, { product: "certificate" }, auth)).code, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test("checkout requires authentication and a valid product", async () => {
  assert.equal((await invoke(checkout, { product: "certificate" })).code, 401);
  assert.equal((await invoke(checkout, { product: "unknown" }, auth)).code, 400);
  assert.equal(fetch.mock.callCount(), 0);
});

test("checkout refuses credit packs even with a certificate product", async () => {
  for (const input of [{ pack: "small" }, { product: "certificate", pack: "small" }]) {
    assert.equal((await invoke(checkout, input, auth)).code, 400);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("certificate checkout initializes ₦350 with a canonical callback", async () => {
  const amount = 35000;
  const requests = mockResponses(member, { amount, reference }, {
    status: true, data: { authorization_url: url, reference },
  });
  const result = await invoke(checkout, { product: "certificate" }, auth);
  assert.equal(result.code, 200);
  assert.deepEqual(result.body, { url });
  assert.deepEqual(requests, [
    { url: project + "/auth/v1/user", authorization: auth.authorization, body: undefined },
    { url: project + "/rest/v1/rpc/start_certificate_payment", authorization: auth.authorization, body: {} },
    {
      url: paystack + "initialize",
      authorization: "Bearer " + secret,
      body: {
        email: member.email, amount, bearer: "account", currency: "NGN", reference,
        callback_url: "https://www.survive9ja.com.ng/profile/certificate?checkout=1",
      },
    },
  ]);
});

test("checkout rejects an unexpected redirect destination", async () => {
  mockResponses(member, { amount: 35000, reference }, {
    status: true, data: { authorization_url: "https://example.com", reference },
  });
  assert.equal((await invoke(checkout, { product: "certificate" }, auth)).code, 502);
});

test("unsigned events never trigger verification", async () => {
  assert.equal((await invoke(webhook, { event: "charge.success", data: { reference } })).code, 401);
  assert.equal(fetch.mock.callCount(), 0);
});

test("the service settles using the verified amount instead of the event amount", async () => {
  const requests = mockResponses({ status: true, data: charge }, true);
  assert.equal((await notify()).code, 200);
  assert.deepEqual(requests, [
    { url: paystack + "verify/" + reference, authorization: "Bearer " + secret, body: undefined },
    {
      url: project + "/rest/v1/rpc/settle_paystack_payment",
      authorization: "Bearer service-key",
      body: { p_reference: reference, p_amount: charge.amount, p_currency: "NGN" },
    },
  ]);
});

test("failed, mismatched or malformed charges never reach settlement", async () => {
  for (const invalid of [
    { status: "failed" }, { domain: "live" }, { reference: "other" },
    { amount: 34999 }, { amount: 35001 }, { amount: 1.5 }, { currency: "USD" },
  ]) {
    const requests = mockResponses({ status: true, data: { ...charge, ...invalid } });
    assert.equal((await notify()).code, 400);
    assert.equal(requests.length, 1);
  }
});

test("verification outage allows Paystack to retry the event", async () => {
  mockResponses({ status: false });
  assert.equal((await notify()).code, 503);
  assert.equal(fetch.mock.callCount(), 1);
});

test("return verifies the payer and settles without starting another checkout", async () => {
  const input = { product: "certificate", verify: reference };
  for (const email of ["other@example.com", member.email]) {
    const requests = mockResponses(member, { reference }, {
      status: true, data: { ...charge, customer: { email } },
    }, true);
    const response = await invoke(checkout, input, auth);
    assert.equal(response.code, email === member.email ? 200 : 502);
    assert.equal(Boolean(response.body.settled), email === member.email);
    assert.equal(requests[2].url, paystack + "verify/" + reference);
    assert.equal(requests.length, email === member.email ? 4 : 3);
  }
});

test("invalid return cannot initialize or settle a payment", async () => {
  const requests = mockResponses(member);
  const response = await invoke(checkout, { product: "certificate", verify: "" }, auth);
  assert.equal(response.body.settled, false);
  assert.equal(requests.length, 1);
});

const recover = { product: "certificate", verify: true };
const provider = status => ({ status: true, data: { ...charge, customer: member, status } });

test("reopening checks only the authenticated user's outstanding checkout", async () => {
  const requests = mockResponses(member, { reference }, provider("success"), true);
  const result = await invoke(checkout, recover, auth);
  assert.deepEqual(result.body, { settled: true, reference });
  assert.deepEqual(requests[1], {
    url: project + "/rest/v1/rpc/pending_certificate_payment",
    authorization: auth.authorization, body: {},
  });
  assert.equal(requests[2].url, paystack + "verify/" + reference);
  assert.equal(requests[3].url, project + "/rest/v1/rpc/settle_paystack_payment");
});

test("a foreign callback reference never reaches Paystack", async () => {
  const requests = mockResponses(member, { reference });
  const result = await invoke(checkout, { ...recover, verify: "0" + reference.slice(1) }, auth);
  assert.deepEqual(result.body, { settled: false });
  assert.equal(requests.length, 2);
});

test("no attempt permits checkout and an existing entitlement refreshes access", async () => {
  for (const state of [{ reference: null }, { settled: true }]) {
    const requests = mockResponses(member, state);
    const result = await invoke(checkout, recover, auth);
    assert.deepEqual(result.body, state.settled ? state : { ready: true });
    assert.equal(requests.length, 2);
  }
});

test("only confirmed failures, abandonment or an explicitly missing transaction allow release after grace", async () => {
  for (const can_close of [false, true]) {
    for (const response of [provider("failed"), provider("abandoned"),
      Response.json({ status: false, message: "Transaction not found" }, { status: 404 })]) {
      const requests = mockResponses(member, { reference, can_close }, response, true);
      const result = await invoke(checkout, recover, auth);
      assert.equal(Boolean(result.body.retry), can_close);
      assert.equal(requests.length, can_close ? 4 : 3);
      if (can_close) assert.deepEqual(requests[3], {
        url: project + "/rest/v1/rpc/close_certificate_payment",
        authorization: "Bearer service-key", body: { p_reference: reference },
      });
    }
  }
});

test("ambiguous or pending payments stay blocked with a support reference", async () => {
  for (const response of [provider("pending"), provider("processing"), { status: true, data: null }, { status: false }]) {
    const requests = mockResponses(member, { reference, can_close: true }, response);
    const result = await invoke(checkout, recover, auth);
    assert.equal(result.body.reference, reference);
    assert.ok(!result.body.ready && !result.body.retry && !result.body.settled);
    assert.equal(requests.length, 3);
  }
});

test("admin MFA instructions do not start checkout or assert an entitlement", async () => {
  const requests = mockResponses(member, { requires_mfa: true });
  const result = await invoke(checkout, recover, auth);
  assert.equal(result.code, 403);
  assert.match(result.body.error, /two-factor/);
  assert.equal(requests.length, 2);
});

import reconcile from "../api/paystack/reconcile.js";

test("operator recovery requires a server credential and ignores submitted amounts", async () => {
  const requests = mockResponses(provider("success"), true);
  assert.equal((await invoke(reconcile, { reference })).code, 401);
  process.env.PAYMENT_RECONCILE_SECRET = "x".repeat(64);
  assert.equal((await invoke(reconcile, { reference }, auth)).code, 401);
  assert.equal(requests.length, 0);
  const result = await invoke(reconcile, { reference, amount: 1 }, {
    authorization: "Bearer " + process.env.PAYMENT_RECONCILE_SECRET,
  });
  assert.equal(result.body.settled, true);
  assert.equal(result.body.customer, undefined);
  assert.equal(requests[1].body.p_amount, 35000);
});

test("customer-paid Paystack fee is excluded from certificate settlement on browser and webhook", async () => {
  const payment = provider("success");
  Object.assign(payment.data, { amount: 35533, requested_amount: 35000, fees: 533 });
  let requests = mockResponses(member, { reference }, payment, true);
  assert.equal((await invoke(checkout, recover, auth)).body.settled, true);
  assert.equal(requests[3].body.p_amount, 35000);
  requests = mockResponses(payment, true);
  assert.equal((await notify()).code, 200);
  assert.equal(requests[1].body.p_amount, 35000);
});

test("gross charges require exact requested price and matching itemized fees", async () => {
  for (const fields of [
    { amount: 35533, fees: 533 },
    { amount: 35533, requested_amount: 35000, fees: 532 },
    { amount: 35000, requested_amount: 34500, fees: 500 },
    { amount: 34999, requested_amount: 35000, fees: -1 },
    { amount: 35533, requested_amount: 35000, fees: "533" },
  ]) {
    const requests = mockResponses({ status: true, data: { ...charge, ...fields } });
    assert.equal((await notify()).code, 400);
    assert.equal(requests.length, 1);
  }
});
