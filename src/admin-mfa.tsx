import { useEffect, useState } from "react";
import { db, message } from "./api";

const factorName = "Survive9ja admin";
type Authenticator = { id: string; friendly_name?: string };
type Setup = { qr_code: string; secret: string };

export function AdminMfa() {
  const [factors, setFactors] = useState<Authenticator[]>();
  const [selected, setSelected] = useState("");
  const [setup, setSetup] = useState<Setup>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    async function load() {
      if (!db) return;
      const { data, error } = await db.auth.mfa.listFactors();
      if (error) throw error;
      if (!current) return;
      if (!data.totp.length && data.all.some(f => f.status === "verified"))
        throw Error("This account uses a different second factor. Contact the project owner for recovery.");
      setFactors(data.totp);
      setSelected(data.totp[0]?.id || "");
    }
    void load().catch(reason => { if (current) setError(message(reason)); });
    return () => { current = false; };
  }, [revision]);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  async function enroll() {
    if (!db) return;
    const mfa = db.auth.mfa;
    const { data, error } = await mfa.listFactors();
    if (error) throw error;
    if (data.all.some(f => f.status === "verified")) {
      setRevision(n => n + 1);
      return;
    }
    // Retry an interrupted setup without accumulating unverified factors.
    const unused = data.all.find(f => f.status === "unverified" &&
      f.factor_type === "totp" && f.friendly_name === factorName);
    if (unused) {
      const removed = await mfa.unenroll({ factorId: unused.id });
      if (removed.error) throw removed.error;
    }
    const result = await mfa.enroll({ factorType: "totp", issuer: "Survive9ja", friendlyName: factorName });
    if (result.error) throw result.error;
    setSelected(result.data.id);
    setSetup(result.data.totp);
  }

  return (
    <section className="narrow feature-page" aria-labelledby="admin-mfa-title">
      <h2 id="admin-mfa-title">Administrator verification</h2>
      {!factors && !error && <p role="status">Checking your authenticator…</p>}
      {factors && !selected && (
        <>
          <p>Set up an authenticator app to secure your admin account. Keep a secure backup of your authenticator in case you lose your phone.</p>
          <button type="button" className="button primary" disabled={busy} onClick={() => void run(enroll)}>
            Set up authenticator
          </button>
        </>
      )}
      {setup && (
        <>
          <p>Scan this QR code in your authenticator app. Keep the code and setup key private.</p>
          <img src={setup.qr_code} width={224} height={224} alt="Authenticator setup QR code" />
          <details>
            <summary>Can’t scan? Show setup key</summary>
            <code style={{ overflowWrap: "anywhere" }}>{setup.secret}</code>
          </details>
        </>
      )}
      {selected && (
        <form className="form" onSubmit={event => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem("code") as HTMLInputElement;
          const code = input.value;
          input.value = "";
          void run(async () => {
            if (!db) return;
            const result = await db.auth.mfa.challengeAndVerify({ factorId: selected, code });
            if (result.error) throw result.error;
            // The auth event supplies the elevated session to the app shell.
            setSetup(undefined);
          });
        }}>
          {factors && factors.length > 1 && (
            <label>Authenticator
              <select value={selected} disabled={busy} onChange={event => setSelected(event.target.value)}>
                {factors.map((factor, index) => <option key={factor.id} value={factor.id}>
                  {factor.friendly_name || "Authenticator " + (index + 1)}
                </option>)}
              </select>
            </label>
          )}
          <label>Six-digit code from your authenticator
            <input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} pattern="[0-9]{6}" disabled={busy} />
          </label>
          <button type="submit" className="button primary" disabled={busy}>{busy ? "Please wait…" : "Verify code"}</button>
        </form>
      )}
      {error && <p role="alert" className="notice error">{error}</p>}
      {error && !factors && <button type="button" className="button secondary" onClick={() => {
        setError("");
        setRevision(n => n + 1);
      }}>Try again</button>}
      <button type="button" className="text-button" disabled={busy} onClick={() => void run(async () => {
        const result = await db?.auth.signOut({ scope: "local" });
        if (result?.error) throw result.error;
      })}>Sign out</button>
    </section>
  );
}
