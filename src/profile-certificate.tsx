import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { message, rpc } from "./api";
import { profilePath } from "./profile-navigation";
import "./profile-certificate.css";

type CertificateAccess = {
  price_kobo: number;
  holder: string | null;
};

export function ProfileCertificate() {
  const [access, setAccess] = useState<CertificateAccess>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void rpc<CertificateAccess>("my_profile_certificate").then(
      (result) => { if (current) setAccess(result); },
      (reason) => { if (current) setError(message(reason)); },
    );
    return () => { current = false; };
  }, [attempt]);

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
          <p>₦{(access.price_kobo / 100).toLocaleString("en-NG")} per certificate</p>
          <p>Certificate payments are coming soon.</p>
        </div>
      ) : (
        <article className="printable-certificate profile-certificate">
          <div className="profile-certificate-paper">
            <div className="profile-certificate-masthead">
              <div><b className="profile-certificate-brand">Survive<span>9ja</span></b><em>…because you dey survive somehow</em></div>
              <img src="/certificate-nigeria-arms.png" alt="" />
              <div className="profile-certificate-commission">
                <strong>Federal Republic of Nigeria</strong>
                <em>Survival Affairs Commission<br />(Unofficial Division)</em>
              </div>
            </div>
            <div className="profile-certificate-title">
              <span>Certificate of</span>
              <strong>Survival</strong>
            </div>
            <p className="profile-certificate-intro">This is to officially certify that</p>
            <h2>{access.holder}</h2>
            <p className="profile-certificate-intro">and has exceeded the nationally recognised daily limit of ‘OMO’<br /> on multiple occasions.</p>
            <p className="profile-certificate-copy">Demonstrated exceptional ability to say “God dey” under economically hostile conditions.
              Survived Sapa without declaring bankruptcy, experienced multiple episodes of NEPA-induced darkness,
              maintained emotional stability despite repeated debit alerts, and successfully navigated the Nigerian economy
              without losing the will to live.</p>
            <p className="profile-certificate-banner">100% survivor. 0% guaranteed peace of mind.</p>
            <div className="profile-certificate-footer">
              <span className="profile-certificate-seal" aria-hidden="true">★<br />Still<br /> alive<br />★★★★★</span>
              <div>
                <strong>Congratulations.</strong>
                <p>You have suffered, adapted, improvised and survived.<br />Na person wey survive Nigeria go understand.</p>
              </div>
              <div className="profile-certificate-signature">
                <em>Survive9ja Team</em>
                <small>Survival Affairs Commission</small>
              </div>
            </div>
          </div>
          <button className="button secondary" onClick={() => window.print()}>Print or save as PDF</button>
        </article>
      )}
    </section>
  );
}
