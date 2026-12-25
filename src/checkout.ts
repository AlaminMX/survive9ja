import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { db, message } from "./api";

const endpoint = "/api/paystack/checkout";

async function requestCheckout(verify?: string) {
  const session = (await db?.auth.getSession())?.data.session;
  if (!session) throw Error("Sign in to start checkout.");
  return fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify({ product: "certificate", verify }),
  });
}

async function startCheckout() {
  const response = await requestCheckout();
  const body = await response.json().catch(() => null);
  if (!response.ok || typeof body?.url !== "string")
    throw Error(typeof body?.error === "string" ? body.error : "Checkout is unavailable. Try again later.");
  const destination = new URL(body.url);
  if (destination.origin !== "https://checkout.paystack.com")
    throw Error("Invalid checkout destination.");
  window.location.assign(destination.href);
}

export function useCertificateCheckout(active: boolean) {
  const [params] = useSearchParams();
  const returned = params.get("checkout") === "1";
  const reference = params.get("reference") || params.get("trxref");
  useEffect(() => {
    if (active && returned && reference) {
      // A transient failure is covered by webhook delivery and the access refresh.
      void requestCheckout(reference).catch(() => {});
    }
  }, [active, returned, reference]);
  const [enabled, setEnabled] = useState<boolean>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!active || returned) return;
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        const available = response.ok && (await response.json())?.enabled === true;
        if (!controller.signal.aborted) setEnabled(available);
      } catch {
        if (!controller.signal.aborted) setEnabled(false);
      }
    }
    void check();
    // Browser Back can restore the pending button from the back/forward cache.
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      controller.abort();
      window.removeEventListener("pageshow", restore);
    };
  }, [active, returned]);

  async function buy() {
    if (!active || !enabled || busy || returned) return;
    setBusy(true);
    setError("");
    try {
      await startCheckout();
    } catch (reason) {
      setError(message(reason));
      setBusy(false);
    }
  }

  const status = enabled === undefined ? "Checking payment availability…"
    : enabled ? "" : "Payments are unavailable at the moment. Try again later.";
  return { returned, status, busy, error, buy };
}
