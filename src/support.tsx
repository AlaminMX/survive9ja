import { SupportEmail } from "./support-email";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { message, rpc } from "./api";

type Results = {
  tickets: { id: string; created_at: string; topic: string; details: string; username: string; reply: string | null }[];
  charges: { reference: string; username: string; paid_at: string }[];
};

export function SupportPage({ member }: { member: boolean }) {
  return <section className="narrow feature-page">
    <Link to="/" className="back">← The Square</Link>
    <h1>Support</h1>
    <p>Email <SupportEmail /> for help, even if you can’t sign in.</p>
    <p>Paid for your certificate and still waiting? <Link to="/profile/certificate">Check your certificate</Link> before paying again. If it’s missing, include your Paystack reference in your request.</p>
    <p>For a refund review, privacy request or account help, send a private request to the site administrators. Never include a password, card number, PIN or verification code.</p>
    {!member ? <p><Link to="/auth" state={{ next: "/support" }}>Sign in</Link> and complete your profile to send a request. <Link to="/auth?forgot=1">Reset your password</Link></p>
      : <Requests inbox={false} />}
  </section>;
}

export function SupportInbox() {
  return <Requests inbox />;
}

function Requests({ inbox }: { inbox: boolean }) {
  const [data, setData] = useState<Results>();
  const [version, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    void rpc<Results>("support_requests", { p_inbox: inbox }).then(
      value => { if (active) setData(value); },
      reason => { if (active) setError(message(reason)); },
    );
    return () => { active = false; };
  }, [version, inbox]);

  async function submit(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const details = String(fields.get("details")).trim();
    setError("");
    setInfo("");
    if (details.length < 5) return setError("Please enter at least five characters.");
    setBusy(true);
    try {
      if (id) await rpc("answer_support_request", { p_id: id, p_reply: details });
      else await rpc("submit_support_request", { p_topic: fields.get("topic"), p_details: details });
      form.reset();
      setInfo(id ? "Reply sent." : "Request sent. Return to this page to read the reply.");
      refresh(n => n + 1);
    } catch (reason) {
      setError(message(reason));
    } finally { setBusy(false); }
  }

  return <>
    {!inbox && <form className="form" onSubmit={event => void submit(event)}>
      <label>Topic<select name="topic">{["Payment","Privacy","Account","Other"].map(topic => <option key={topic}>{topic}</option>)}</select></label>
      <label>How can we help?<textarea name="details" required minLength={5} maxLength={1800} rows={4} /></label>
      <button disabled={busy} className="button primary">Send private request</button>
    </form>}
    {error && <p role="alert" className="notice error">{error}</p>}
    {info && <p role="status" className="notice">{info}</p>}
    {inbox && !!data?.charges.length && <section>
      <h2>Payments needing review</h2>
      <p>Compare each reference with Paystack before issuing a refund.</p>
      {data.charges.map(c => <p style={{overflowWrap:"anywhere"}} key={c.reference}>@{c.username} · {new Date(c.paid_at).toLocaleDateString("en-NG")} · {c.reference}</p>)}
    </section>}
    <h2>{inbox ? "Open requests" : "My requests"}</h2>
    <button className="text-button" disabled={busy} onClick={() => refresh(n => n+1)}>Refresh</button>
    {data && !data.tickets.length && <p>No requests yet.</p>}
    {data?.tickets.map(t => <article className="community-call" key={t.id} style={{overflowWrap:"anywhere"}}>
      <h3>{t.topic} · {new Date(t.created_at).toLocaleDateString("en-NG")}</h3>
      {inbox && <strong>@{t.username}</strong>}
      <p style={{whiteSpace:"pre-wrap"}}>{t.details}</p>
      {inbox ? <form className="form" onSubmit={event => void submit(event,t.id)}>
        <label>Reply to @{t.username}<textarea name="details" required minLength={5} maxLength={1800} rows={3} /></label>
        <button className="button primary" disabled={busy}>Reply and close</button>
      </form> : <p style={{whiteSpace:"pre-wrap"}}>{t.reply ? "Admin reply · "+t.reply : "Waiting for an administrator"}</p>}
    </article>)}
  </>;
}
