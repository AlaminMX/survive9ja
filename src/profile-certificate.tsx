import { useEffect, useRef, useState } from "react";
import type { CertificateFormat } from "./certificate-download";
import { Link } from "react-router-dom";
import { message, rpc } from "./api";
import { useCertificateCheckout } from "./checkout";
import { profilePath } from "./profile-navigation";
import "./profile-certificate.css";

type CertificateAccess = {
  price_kobo: number;
  holder: string | null;
  serial: string | null;
  issued_on: string | null;
};

const conditions = ["Sapa", "NEPA", "Fuel scarcity", "Market prices", "Unexpected debit alerts", "Traffic (any city)", "“Who has 2k?”", "Transaction pending"];

export function ProfileCertificate() {
  const [access, setAccess] = useState<CertificateAccess>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState<CertificateFormat>();
  const [downloadError, setDownloadError] = useState("");
  const checkout = useCertificateCheckout(Boolean(access && !access.holder));
  const paper = useRef<HTMLDivElement>(null);

  async function download(format: CertificateFormat) {
    if (!paper.current || downloading) return;
    const certificate = paper.current;
    setDownloading(format);
    setDownloadError("");
    try {
      const { downloadCertificate } = await import("./certificate-download");
      await downloadCertificate(certificate, format);
    } catch {
      setDownloadError("Couldn’t download your certificate. Please try again.");
    } finally {
      setDownloading(undefined);
    }
  }

  useEffect(() => {
    let current = true;
    void rpc<CertificateAccess>("my_profile_certificate").then(
      (result) => { if (current) setAccess(result); },
      (reason) => { if (current) setError(message(reason)); },
    );
    return () => { current = false; };
  }, [attempt]);

  useEffect(() => {
    if (checkout.settled || checkout.temporary) setAttempt(value => value + 1);
  }, [checkout.settled, checkout.temporary]);

  return (
    <section className="narrow feature-page profile-certificate-page">
      <Link className="back" to={profilePath}>← Back to profile</Link>
      <h1>Certificate of Survival</h1>
      {error ? (
        <>
          <p className="notice error" role="alert">{error}</p>
          <button className="button secondary" onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}>Try again</button>
        </>
      ) : !access ? (
        <p role="status">Checking certificate access…</p>
      ) : !access.holder ? (
        <div className="community-call">
          <h2>Acquire your certificate</h2>
          <p>₦{(access.price_kobo / 100).toLocaleString("en-NG")} once for this account, plus Paystack’s processing fee.</p>
          {!checkout.ready ? (
            <>
              {checkout.error ? (
                <p className="notice error" role="alert">{checkout.error} If you were debited, don’t pay again. <Link to="/support">Contact support</Link> with your reference.</p>
              ) : (
                <p role="status">{checkout.settled ? "Payment confirmed. Loading your certificate…"
                  : checkout.reference ? "We’re checking your last payment. If you cancelled, check again after two minutes. If you were debited, don’t pay again."
                  : "Checking payment availability…"}</p>
              )}
              {checkout.reference && <p style={{ overflowWrap: "anywhere" }}>Payment reference: {checkout.reference}</p>}
              {(checkout.reference || checkout.error) && !checkout.settled && (
                <button className="button secondary" onClick={checkout.refresh}>Check payment again</button>
              )}
            </>
          ) : (
            <>
              <p>You pay the processing fee. Review the total on Paystack before paying. We share your email, reference and amount with Paystack. You can download your certificate again for free.</p>
              <button
                className="button primary"
                disabled={checkout.busy}
                onClick={() => void checkout.buy()}
              >
                {checkout.busy ? "Opening Paystack…" : "Pay with Paystack"}
              </button>
            </>
          )}
          <p>Already debited? <Link to="/support">Contact support</Link> with your payment reference before paying again.</p>
        </div>
      ) : !access.serial || !access.issued_on ? (
        <p className="notice" role="status">Certificate numbering is being set up. Please try again shortly.</p>
      ) : (
        <article className="printable-certificate profile-certificate">
          <div className="profile-certificate-paper" ref={paper}>
            <div className="profile-certificate-form">
              <div className="certificate-watermark" aria-hidden="true">
                {Array.from({ length: 75 }, (_, index) => (
                  <div key={index}>{"SURVIVE9JA · STILL ALIVE · ".repeat(19)}</div>
                ))}
              </div>
              <div className="certificate-masthead">
                <div className="certificate-logo">
                  <small>Survival Affairs</small>
                  <strong>S9</strong>
                  <small>Department</small>
                </div>
                <div className="certificate-brand">
                  <strong>Survive9ja</strong>
                  <em>…because you dey survive somehow</em>
                </div>
                <div className="certificate-number">
                  <span className="certificate-flag" aria-label="Nigeria" role="img" />
                  <strong>No. {access.serial.padStart(6, "0")}</strong>
                  <small>Form SAD-1, rev. Dec 2026</small>
                </div>
              </div>
              <div className="certificate-identity">
                <p className="certificate-title">Certificate of Survival</p>
                <p><em>This is to certify that</em></p>
                <h2>{access.holder}</h2>
                <small>(name of survivor)</small>
                <p>has, as of <time dateTime={access.issued_on}>{access.issued_on.split("-").reverse().join(" / ")}</time>, successfully survived Nigeria,<br />
                  and is hereby declared alive, breathing and (somehow) hopeful.</p>
              </div>
              <div className="certificate-details">
                <div>
                  <h3>Conditions endured</h3>
                  <ul>
                    {conditions.map((condition) => <li key={condition}><span aria-hidden="true">✓</span>{condition}</li>)}
                  </ul>
                </div>
                <div>
                  <h3>Findings of the Department</h3>
                  <p>Subject has repeatedly said “God dey” under economically hostile conditions and has exceeded the nationally recognised daily limit of ‘omo’ on multiple occasions. No appeal is possible.</p>
                  <p className="certificate-limit">Daily ‘omo’ limit: <strong>Exceeded</strong></p>
                </div>
              </div>
              <div className="certificate-attestation">
                <div className="certificate-signature">
                  <svg viewBox="0 0 245 58" fill="none" aria-hidden="true">
                    <path d="M5 47C20 21 36 5 42 15c7 10-4 37-2 34C54 30 68 12 79 17c13 7-4 22-9 25 20-18 36-29 43-25 8 5 0 14-9 18 14-4 24-17 32-16 5 1-6 14 3 13 15-2 21-13 34-13 7 0 7 7 16 8 16 1 30-9 49-17M44 54c50-9 107-12 164-10" stroke="#33498c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <p>Director-General, Survival Affairs<br /><em>(acting, since forever)</em></p>
                </div>
                <div className="certificate-stamp"><small>Survive9ja</small><strong>Still<br />Alive</strong><small>No refunds</small></div>
                <a className="certificate-imprint" href="https://www.survive9ja.com.ng/profile/certificate">
                  <img src="/certificate-profile-qr.png" alt="Scan to open your certificate page" />
                  <span>www.survive9ja.com.ng/profile/certificate</span>
                </a>
              </div>
              <div className="certificate-footer">
                <p>Survival is not for the weak. And apparently, neither is being Nigerian.</p>
                <small>Not legal tender. Not a visa. Not accepted by landlords. Void if the ‘omo’ limit is exceeded before 9am. Valid until further notice.</small>
              </div>
            </div>
          </div>
          <div className="item-actions profile-certificate-downloads">
            <button className="button secondary" disabled={Boolean(downloading)} onClick={() => void download("png")}>
              {downloading === "png" ? "Preparing image…" : "Save as image"}
            </button>
            <button className="button secondary" disabled={Boolean(downloading)} onClick={() => void download("pdf")}>
              {downloading === "pdf" ? "Preparing PDF…" : "Download PDF"}
            </button>
          </div>
          {downloadError && <p className="notice error" role="alert">{downloadError}</p>}
        </article>
      )}
    </section>
  );
}
