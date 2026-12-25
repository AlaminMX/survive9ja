import { useEffect, useRef, useState } from "react";
import { db, message } from "./api";

type Identity = {
  initialize(options: {
    client_id: string;
    ux_mode: "popup";
    nonce: string;
    callback: (response: { credential?: string }) => void;
  }): void;
  renderButton(element: HTMLElement, options: {
    type: "standard"; text: "continue_with"; size: "large"; shape: "pill"; width: number;
  }): void;
};

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
function identity() {
  return (window as Window & { google?: { accounts?: { id?: Identity } } }).google?.accounts?.id;
}

let loading: Promise<Identity> | undefined;
function loadGoogle() {
  if (!loading) {
    loading = new Promise<Identity>((resolve, reject) => {
      const api = identity();
      if (api) return resolve(api);
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.referrerPolicy = "origin";
      script.onload = () => {
        const loaded = identity();
        if (loaded) resolve(loaded);
        else reject(Error("Google sign-in unavailable."));
      };
      script.onerror = () => reject(Error("Google sign-in unavailable."));
      document.head.append(script);
    });
  }
  return loading;
}

export function GoogleSignIn({ disabled, onError }: {
  disabled: boolean;
  onError: (error: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [redirect, setRedirect] = useState(!clientId);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const target = host.current;
    const client = db;
    if (!target || !client || redirect) return;
    let active = true;
    let submitted = false;
    const timeout = window.setTimeout(() => setRedirect(true), 9000);

    async function render(api: Identity, container: HTMLDivElement) {
      // Google receives the digest. Supabase validates the ID token against the original nonce.
      const nonce = crypto.randomUUID();
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
      if (!active) return;
      api.initialize({
        client_id: clientId,
        ux_mode: "popup",
        nonce: Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join(""),
        callback: async ({ credential }) => {
          if (!active || submitted || !client) return;
          submitted = true;
          setBusy(true);
          onError("");
          try {
            if (!credential) throw Error("Google did not finish signing you in.");
            const { error } = await client.auth.signInWithIdToken({ provider: "google", token: credential, nonce });
            if (error) throw error;
          } catch (error) {
            if (active) {
              setRedirect(true);
              onError(message(error));
            }
          } finally {
            if (active) setBusy(false);
          }
        },
      });
      api.renderButton(container, {
        type: "standard", text: "continue_with", size: "large", shape: "pill",
        width: Math.min(320, container.clientWidth),
      });
      if (container.querySelector("iframe")) window.clearTimeout(timeout);
    }
    void loadGoogle().then(api => {
      if (active) return render(api, target);
    }).catch(() => { if (active) setRedirect(true); });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      target.replaceChildren();
    };
  }, [redirect, onError]);

  async function continueInBrowser() {
    if (!db || disabled || busy) return;
    setBusy(true);
    try {
      const { error } = await db.auth.signInWithOAuth({
        provider: "google", options: { redirectTo: window.location.origin + "/auth" },
      });
      if (error) throw error;
    } catch (error) {
      setBusy(false);
      onError(message(error));
    }
  }

  if (redirect) return (
    <button className="button secondary google" disabled={disabled || busy}
      onClick={() => void continueInBrowser()}>Continue with Google</button>
  );
  return <div className="google">
    <div ref={host} inert={disabled || busy} />
    {busy && <p role="status">Finishing sign-in…</p>}
    <button type="button" className="text-button" disabled={disabled || busy}
      onClick={() => void continueInBrowser()}>Pop-up blocked? Continue in this tab</button>
  </div>;
}
