import { SupportEmail } from "./support-email";
import { Link } from "react-router-dom";

export const policyVersion = "v1";

export function Terms() {
  return (
    <>
      <p>Version 1 · <Link to="/privacy">Privacy policy</Link></p>
      <h2>Taking part</h2>
      <p>
        Survive9ja is a community for people with a connection to Nigeria.
        Reading, joining, posting, messaging and earning participation credits
        are free. Keep your sign-in details private and use <Link to="/support">support</Link> if
        you think someone else has accessed your account.
      </p>
      <h2>What you share</h2>
      <p>
        You keep ownership of your words, photos and recordings. By posting
        them, you give Survive9ja permission to store, format and show them to
        your chosen audience to operate the service. Share only material you
        have permission to use. Ask before posting someone’s voice or personal
        details. Others may copy or share public material.
      </p>
      <p>
        Follow the <Link to="/guidelines">community guidelines</Link>. Do not
        impersonate others, harass people, run scams, spam the community or
        share unlawful content. Check facts and business offers independently
        before acting on them.
      </p>
      <h2>Safety and moderation</h2>
      <p>
        Use the report option to flag content or a message. Moderators may hide
        content or restrict accounts to protect members. You can ask for a
        review through <Link to="/support">support</Link>. Include the relevant
        link and explain what happened.
      </p>
      <h2>Certificate of Survival</h2>
      <p>
        The optional digital Certificate of Survival on My profile costs ₦350
        once per account, plus a processing fee that you pay. Paystack shows the total before you pay. After verification,
        open <Link to="/profile/certificate">your certificate</Link> to download
        it as an image or PDF. Repeat downloads are free. This is a community
        keepsake. Survival Level badges and award certificates remain free.
      </p>
      <h2>Payment problems and refunds</h2>
      <p>
        If you were debited but your certificate is missing, refresh the
        certificate page and avoid paying again. For a duplicate debit, a
        missing certificate or a refund request, <Link to="/support">contact
        support</Link> or email <SupportEmail /> with the payment reference, amount and date. We review
        the payment record and delivery status. Never send card details, PINs,
        passwords or one-time codes. Your rights under applicable Nigerian
        consumer law remain in place.
      </p>
      <h2>Leaving or reviewing changes</h2>
      <p>
        You can stop using Survive9ja or <Link to="/support">request account
        deletion</Link>. Save your certificate first. Losing access to the
        account can prevent future downloads. Review the version shown here
        when we ask you to accept changes.
      </p>
    </>
  );
}

export function Privacy() {
  return (
    <>
      <p>Version 1 · <Link to="/terms">Terms of use</Link></p>
      <h2>Your account and public profile</h2>
      <p>
        Survive9ja uses your email, sign-in details, session records and
        policy acceptance to manage your account and keep it secure. If you
        sign in with Google, Google shares sign-in information with our
        authentication provider. Your sign-in email is separate from your
        public profile.
      </p>
      <p>
        When you sign up with a password or change it, we check whether it
        appears in known data breaches. Your browser creates a password hash
        and sends only its first five characters through our server to Have I
        Been Pwned. The full hash used for this check stays on your device.
      </p>
      <p>
        Anyone can see your username, display name, country, state or city,
        profile photo, bio and public badges when provided. Named posts,
        replies, public listings and voice notes can identify you. Avoid
        sharing sensitive details. You can <Link to="/settings/profile">edit
        your profile</Link> at any time.
      </p>
      <h2>Stories, conversations and reports</h2>
      <p>
        Anonymous Diaries hide the author from public view. Survive9ja keeps
        an account link. Authorised moderators can check the author for safety
        and the lookup is logged. Details in the story may still identify
        you. Replies carry your public identity.
      </p>
      <p>
        We store messages and conversation requests to deliver them to
        participants. Recipients can copy or report a message. Moderators can
        review reported messages, reports and relevant account details to
        address abuse. You and site administrators can see your{" "}
        <Link to="/support">support tickets</Link>.
      </p>
      <h2>Payments</h2>
      <p>
        For a profile certificate, we send Paystack your email, payment
        reference and amount. You enter payment details on Paystack’s checkout.
        We keep the account link, transaction reference, amount, payment
        status, timestamps and certificate records to verify access, avoid
        duplicate fulfilment and resolve payment issues.
      </p>
      <h2>Service providers and your device</h2>
      <p>
        Vercel hosts the site. Supabase handles authentication, data storage
        and live updates. These providers may process information such as IP
        addresses and request logs outside Nigeria. Your browser stores
        sign-in sessions, preferences and drafts. Sign out and clear site
        data on a shared device after saving work you want to keep.
      </p>
      <h2>Why we use and keep data</h2>
      <p>
        We use information to deliver the services you request, meet legal
        obligations and pursue legitimate interests such as protecting
        members and preventing fraud. Where we rely on consent, you can
        withdraw it. We keep account and content data while needed for the
        service. Payment, moderation and security records may need to remain
        for disputes, safety or legal obligations. Copies shared by others
        may remain after removal.
      </p>
      <h2>Your choices in Nigeria</h2>
      <p>
        Under the Nigeria Data Protection Act, you can request access,
        correction, deletion or a portable copy of your data, or object to or
        request limits on processing where applicable. <Link to="/support">Send
        a privacy request</Link> or email <SupportEmail /> and tell us what you need. We may need to
        verify your identity. You may also complain to the{" "}
        <a href="https://ndpc.gov.ng/">Nigeria Data Protection Commission</a>.
      </p>
    </>
  );
}
