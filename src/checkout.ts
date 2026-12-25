import { useEffect, useState } from "react";
import { db, message } from "./api";

type Payment = {
  reference?: string;
  ready?: boolean;
  retry?: boolean;
  settled?: boolean;
  url?: string;
  error?: string;
  temporary?: boolean;
};

async function requestCheckout(verify: boolean): Promise<Payment> {
  const session = (await db?.auth.getSession())?.data.session;
  if (!session) throw Error("Sign in to check your payment.");
  const response = await fetch("/api/paystack/checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify({ product: "certificate", verify: verify || undefined }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body)
    return { temporary: response.status >= 500, reference: body?.reference, error: body?.error || "Couldn’t check payment. Please try again." };
  return body;
}

export function useCertificateCheckout(active: boolean) {
  const [payment, setPayment] = useState<Payment>({});
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState(0);

  useEffect(() => {
    if (!active) return;
    let current = true;
    let timer: number | undefined;
    let remaining = 5;
    async function recover() {
      try {
        const result = await requestCheckout(true);
        if (!current) return;
        // Retry verification only. Never initialize another payment on a timeout.
        if (!result.ready && !result.settled && (!result.error || result.temporary) && remaining-- > 0) {
          setPayment(previous => ({ reference: result.reference || previous.reference }));
          timer = window.setTimeout(recover, result.retry ? 500 : 5000);
          return;
        }
        setPayment(result);
      } catch (reason) {
        if (!current) return;
        if (remaining-- > 0) timer = window.setTimeout(recover, 5000);
        else setPayment(previous => ({ reference: previous.reference, error: message(reason) }));
      }
    }
    void recover();
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      current = false;
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", restore);
    };
  }, [active, check]);

  async function buy() {
    if (!active || !payment.ready || busy) return;
    setBusy(true);
    try {
      const result = await requestCheckout(false);
      if (!result.url) {
        setPayment({ reference: result.reference, error: result.error || "Checkout is unavailable." });
        return;
      }
      const destination = new URL(result.url);
      if (destination.origin !== "https://checkout.paystack.com")
        throw Error("Invalid checkout destination.");
      window.location.assign(destination.href);
    } catch (reason) {
      setPayment({ error: message(reason) });
    } finally {
      setBusy(false);
    }
  }

  function refresh() {
    setPayment({});
    setCheck(value => value + 1);
  }

  return { ...payment, busy, buy, refresh };
}
