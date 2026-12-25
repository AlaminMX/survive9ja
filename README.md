# Survive9ja

Discuss. Express. Build. Survive.

The Square hosts public discussions about life in Nigeria. The Diaries hosts firsthand stories. The Community is the public profile layer. Reading and participation are free.

## Local preview

```sh
npm ci
npm run dev -- --port 4173
npm run build
npm run lint
```

Open http://localhost:4173. Vite development with no Supabase settings shows labelled fictional content and disabled account and publishing controls. The sample records are never written to the database. The production build excludes the fixtures and requires Supabase to load the feeds.

## Supabase and Vercel

1. Create a Supabase project and run the SQL files in order, as the project owner, in the Supabase SQL editor. Start with `202611180001_accounts.sql`, then apply `202611180002_square.sql`, `202611180003_moderation.sql`, and `202611180004_diaries.sql`. Each file is transactional and can be rerun after its prerequisites. To replay the full set, run it in numeric order. Keep the private schema out of the exposed Data API schemas.
2. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` to your project URL and `VITE_SUPABASE_ANON_KEY` to your public anon key. Restart Vite after editing these values. Service-role keys, SMTP credentials and OAuth secrets belong in the relevant provider settings.
3. In Supabase Authentication URL Configuration, set **Site URL** to `https://www.survive9ja.com.ng`. Never use a protected deployment alias. Add `/auth`, `/onboarding`, `/reset-password`, and the legacy `/auth?reset=1` for that origin to **Redirect URLs**. Add the equivalent local URLs for testing. Add these same paths for each preview hostname you intend to test. Use the exact scheme and hostname for each deployment.
4. Enable the Email provider and **Confirm email**. Keep the confirmation and password recovery templates wired to `{{ .ConfirmationURL }}`. Set up SMTP for the pilot and verify mail delivery before inviting members.
5. In Google Cloud, create a web OAuth client and register `https://<project-ref>.supabase.co/auth/v1/callback` as its authorised redirect URI. In Supabase Authentication Providers, enable Google and enter that client ID and secret. Configure the Google consent screen and add pilot test users if the app is in testing mode.
6. Import the source into Vercel using the Vite preset. Set both public Vite variables in the desired environments, build with `npm run build`, and publish `dist`. `vercel.json` rewrites deep links to the SPA. Confirm `/auth`, `/diaries` and a public profile open directly on the final deployment URL.

Signup creates a private provisional profile. After email confirmation or Google sign-in, the member completes their profile and accepts the v1 Terms and Privacy Policy. Existing members can review the updated policies in Edit profile.

### Grant moderator or admin access

Find the confirmed user in Supabase Authentication and copy their UUID. Run this in the SQL editor. The account must also complete onboarding before using `/admin`.

```sql
insert into public.user_roles (user_id, role)
values ('REPLACE_WITH_AUTH_USER_UUID'::uuid, 'admin')
on conflict (user_id, role) do nothing;
```

Use `moderator` for the same pilot moderation permissions. `/admin` shows up to 50 open reports, oldest first. Actions are logged with actor, target, report, time and note. Resolve closes a report. Use its ID under recent reports to reopen the review context for restore or unban.

## Feed and publication rules

- Latest sorts by creation time then UUID, both descending. Trending scores discussions from the preceding seven days using `(reactions + 2 × visible replies) / (hours since posting + 2)^1.5`. Reactions to the discussion itself count toward its score. Activity under hidden roots and replies beneath hidden parents is excluded. Score ties use Latest ordering. The cursor holds score, creation time and UUID and the feed uses a fixed timestamp until refreshed. Moderation still takes effect immediately on subsequent reads.
- In Nigeria matches the public country of Nigeria. Diaspora matches the public Based abroad opt-in. Anonymous diaries are excluded from both location filters. Public histories list named, visible top-level content.
- Verified, onboarded and unrestricted members get 10 discussions and 60 replies per UTC day. Diary authors must also have a 24-hour-old account and get five stories per UTC day. Reply quotas are shared across The Square and The Diaries. Limit counters use an atomic upsert inside the publication transaction. Membership restrictions and publication are serialised per account.
- Anonymous publication defaults off in the editor and is disabled at the database level. Keep it disabled until the deployed Data API checks below pass. After verification, a project owner can enable it with `update community_private.pilot_config set anonymous_diaries = true where singleton;`. Use the same statement with `false` to stop new anonymous publications. Existing stories retain their original attribution. Private owner editing is available from profile settings.

## Pilot smoke test on the deployed backend

Use a signed-out browser, a newly confirmed member, an older verified member, and a separate moderator. Check network responses using both anon and ordinary member sessions.

1. Register by email, confirm from the inbox, and verify that the provisional profile cannot be read publicly. Complete onboarding with both policies checked. Attempt a duplicate username from the second account and check the readable error. Repeat onboarding via Google. Test email/password login, sign-out and password reset through the emailed link.
2. Publish Square discussions and use Latest, Trending, categories and public location filters. With more than eight matching posts, use Load more and verify there are no duplicates on a static feed. Add a reply and one child reply. Verify a further nested reply fails. Switch a reaction and verify the count stays at one. Try participation from a provisional account and confirm it fails.
3. Report a discussion and a reply using the sensitive information reason. Verify the ordinary member receives permission errors when calling moderation RPCs directly and cannot read private tables or alter roles. Sign in as moderator. Review context, hide the parent, verify public detail and feed omit it, restore it, and check that hiding a reply also suppresses its children. Ban the author, verify publishing and replying fail, then unban and retry. Resolve the report and verify the audit row in the SQL editor.
4. On a disposable project, send simultaneous eligible requests with separate connections or HTTP clients. Start from nine discussions, 59 replies and four diaries for one account. Confirm only one request in each pair succeeds, the counters stay at the caps, and a separate account is unaffected.
5. Verify a new member sees the 24-hour message in the editor and is rejected by the publish RPC. An older member should be able to publish and edit a named story. Try editing it as another account and verify denial. Change a diary reaction from I relate to Respect and verify that only the I relate count decreases. Check the mobile editor and reading column.
6. Keep anonymity off in production while testing on a disposable Supabase project. Enable the switch there and publish one anonymous diary. Verify the unchecked default, the anonymous byline and the author warning. From signed-out and ordinary member sessions, inspect `feed`, `read_thread` and `public_profile` network payloads, both location filters, and reaction payloads. The anonymous diary should have `author: null` and `owned: false`, with no author ID, profile link, avatar, location or anonymous entry in public profile history. Call the private owner functions as the other member and verify they reveal no owner data. Verify named replies remain named. Confirm the moderator queue has no anonymous author ID. Call the identity lookup as an ordinary member, then as a moderator with a note, and verify that only the latter succeeds and writes exactly one audit row. Hide the story and verify it disappears from public reads and activity.

## Local handoff

Chromium captures are in `work/screenshots/`. The local SQL checks used PGlite and native PostgreSQL with separate roles and Supabase-style identity claims. Two independent PostgreSQL connections tested concurrent submissions at each quota. Supabase Auth delivery, Google consent, deployed PostgREST responses and Vercel routing still require the project setup above.

### Production launch and recovery

- In Vercel, confirm the production deployment points to the intended commit. On the canonical domain, check direct navigation to `/messages`, `/onboarding` and `/reset-password`. In Supabase, compare the production migration list with the repository and review the Security Advisor findings before opening signups.
- Use dedicated accounts and non-sensitive test content. Check signup and email confirmation, then reset a password and sign in with the new password. Exchange a message between two test accounts and verify that a third account cannot read the conversation. Check that approved viewers can play restricted voice notes and that signed-out visitors and unrelated members cannot. Verify moderator access separately and confirm ordinary accounts cannot use admin actions.
- Set uptime checks for the canonical homepage and alert on Vercel function errors and Supabase database or Realtime saturation. Confirm someone receives a test alert. Check traffic capacity on a staging deployment with its own Supabase project using expected launch traffic and realistic sign-in, feed and chat usage. Track latency, errors, database connections and Realtime usage against the plans actually in use.
- Confirm the latest Supabase backup, its retention, and the recovery point your plan supports. Rehearse restoring to a separate project and verify that Auth, message access and voice playback work with a Vercel preview pointed at it. Include Storage objects in the recovery plan because a database backup does not restore uploaded files.
- If a release causes elevated errors, use Vercel to roll back to the last healthy deployment after checking that it is compatible with the currently applied database migrations. Recheck the homepage, sign-in and chat. If the incident involves data loss or exposure, restrict access to the affected feature and preserve logs before pursuing database recovery.

### Profile Survival Certificate

Apply the profile certificate migration before deploying the app. The certificate on **My profile** costs ₦350 through Paystack. Apply the numbering and paystack_certificates migrations in order. An administrator can open their own certificate without a payment record.

For a verified manual settlement, sign in as an administrator, open **Admin → Accounts**, confirm the payment and account details, then choose **Record certificate payment**. The record is tied to the account ID, and the audit log records the administrator who entered it. This records a manual settlement without initiating a Paystack charge.

Apply the certificate numbering migration after the profile certificate migration. Eligible members receive a permanent serial and Lagos issue date the first time they open their certificate after numbering is enabled. Previously downloaded certificates did not record issuance dates, so they receive their serial on their first visit after the migration.

### If the deployed feed says Supabase is missing

Vite reads the public configuration during the Vercel build. Set the project URL and the Supabase **publishable** key or legacy **anon** key on the exact Vercel project serving the domain you use. Use `VITE_SUPABASE_URL` with `VITE_SUPABASE_ANON_KEY` (or `VITE_SUPABASE_PUBLISHABLE_KEY`). The build also recognises matching public pairs supplied by the integration under `NEXT_PUBLIC_SUPABASE_` or `SUPABASE_`. Keep the two values in the same environment scope and use values from the same Supabase project. Use the Production scope for your live domain and redeploy after changes.

Once a deployment has configuration, an empty feed is normal on a new project. A missing `public.feed` function indicates that the migrations still need to be applied in Supabase. After applying the four migrations and setting the Auth redirects for the live domain, use a test account to sign up, confirm your email, complete onboarding and publish the first discussion. See the pilot smoke test above before inviting members.

The full Survive9ja logo is served at `/survive9ja-logo.svg`. The header and favicon share `/brand-mark.svg`.

### Signup confirmation and branded email

In Supabase **Authentication → URL Configuration**, set **Site URL** to the live site origin and add the full onboarding URL (for example, `https://www.survive9ja.com.ng/onboarding`) to **Redirect URLs**. Add the equivalent `/onboarding` URL for each local or preview origin that sends signup emails. Keep `/auth` for Google sign-in and `/auth?reset=1` for older password recovery links. Add the full `/reset-password` URL for new recovery links. The app also routes valid recovery callbacks from the Site URL to the reset page. Send a new confirmation email after changing the settings. The sign-in page has a **Resend confirmation** action.

In Supabase **Authentication → SMTP Settings**, enable custom SMTP using an email provider with a verified sender address. Set **Sender name** to **Survive9ja**. Enter the provider's host, port and SMTP credentials in Supabase. In **Authentication → Email Templates → Confirm signup**, set the subject to **Confirm your email for Survive9ja** and paste `supabase/templates/confirm-signup.html` as the body. Keep `{{ .ConfirmationURL }}` so Supabase verifies the email before redirecting to onboarding. If the provider has click tracking for transactional email, disable it for these authentication links. Test with a new account and check both the From name and the destination.

### Profile photo upload

Apply `202611180005_avatars.sql` in the Supabase SQL Editor after the first four migrations. It provisions the public `survive9ja-avatars` bucket for cropped JPEGs and limits each upload to the signed-in user's own folder. The user crops the image in the browser before saving. The profile uses the resulting 512 × 512 JPEG, and the original stays on the device. Removing a photo clears it from the profile. Existing profile images continue to display until replaced or removed.

To check setup, choose a portrait or landscape JPG, PNG or WebP under 10 MB in profile settings. Zoom or reposition the crop, click **Use this crop**, and save. Check that the public profile displays the same circular framing and that another member cannot upload to the first member's storage folder.

## Survival Levels, Business Hub and credits

Apply the `community_expansion.sql` migration in filename order after the avatar migration. These changes use the existing Supabase accounts and moderator roles.

- At `/survival/awards`, members submit a visible named Diary with five short rubric responses and a three-question quiz. The submission contributes 20 points, correct answers 15 each, useful votes 2 each and vouches 3 each, with at most 35 voting points. Each eligible member can give one changeable vote per story. Level 2 needs 45 points and one correct answer. Level 3 needs 65 points, two correct answers and feedback from at least two members. Levels 4 and 5 need 80 or 90 points, all three answers and a separate moderator approval. The rubric scores completion and practical participation. Reviewers can assess the story's context and response for Levels 4 and 5. Awards represent community participation and can be withdrawn from public display by the holder.
- The public verification page only displays shared certificates to visitors. A signed-in holder can view and print their own private certificate. Anonymous Diaries are ineligible for the award workflow. A hidden story or banned account cannot produce a current public award. The Business Survivors directory checks the current Level 3 qualification in the database for both reading and publishing.
- Business profiles, product and service listings, initiatives and collaboration posts are available at `/business`. Listings and edits enter the admin queue before publication. Members can report listings, and moderators can publish, hide or restore them.
- Credit Book tracks earned and spent credits. A member who earns a Survival Level can claim one participation credit once. One credit buys a 24-hour post or public listing boost. Sponsored placements are labelled and separate from the organic ranking.

### Payment setup

Set `PAYSTACK_SECRET_KEY`, `PAYSTACK_MODE`, and `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` in the Vercel server environment. Use the existing Supabase project URL and publishable client key. Keep all secret keys server-side. Set `SURVIVE9JA_SITE_URL` if using a different HTTPS domain. The callback is `/profile/certificate?checkout=1`, and the Paystack webhook is `/api/paystack/webhook`. Use Paystack test credentials with a separate Supabase test project. Vercel production requires `PAYSTACK_MODE=live` and a live key. Update environment variables and redeploy before testing.

The only paid product is the ₦350 profile Certificate of Survival. Participation credits and Survival Level awards are free. The production webhook URL is `https://www.survive9ja.com.ng/api/paystack/webhook`. Set it in Paystack Live settings. Keep the live secret in Vercel Production as a sensitive value. The availability endpoint checks configuration only.

Run `node --test` for mocked checkout and verification tests. In an isolated test environment, check cancellation, a successful payment and webhook replay. Confirm the same serial on repeated downloads. Only the server can settle a charge after checking its reference, mode, currency, status and exact 35,000 kobo amount. A second successful payment for an existing certificate is flagged in `community_private.certificate_checkouts` with `needs_review = true`. Reconcile these references in Paystack. Repeated events for the same transaction require no action.

## Square likes

Square discussions and replies have one Like button. All earlier Square reaction types count as existing likes, so members can remove their previous reaction with the same button. New likes use the existing reaction storage and eligibility rules. Diary reactions keep their existing labels.

## Circles

Circles are public places for recurring topics. Browse at `/circles`, follow a Circle to save it under **Following**, or start a Circle with its first discussion. Discussion posts in Circles also appear in The Square with their Circle name. The **Drop a gist** composer opens ready to write and posts to **Everyone** by default. Use **Choose circle** to direct the gist to a public Circle. Choose **+ Create a Circle** to publish the gist as the first post in a new Circle. Personal stories still use The Diaries.

Apply the `circles.sql` migration in filename order after the community expansion migration in the environment you are reviewing. It seeds Campus Life, First Job & NYSC and Money & Everyday Life with one Survive9ja starter discussion each. Starter discussions have system attribution and can receive replies or be hidden by moderators. They do not belong to a user account.

Verified, onboarded members can create up to two Circles daily. Their first discussion uses the existing discussion quota. Creating the Circle, publishing its discussion and following it happen in one database transaction. Visitors can browse. Following, publishing and reporting require membership.

Apply `20261120071925_member_circle_management.sql` after the Circles migration. **Your Circles** lists the active Circles you created. Owners can rename their Circles without changing existing links.

Circle reports are private and appear in the admin dashboard. Archiving closes the Circle to new posts and hides its page and name. Published discussions remain in The Square and can be moderated individually. Restoring reopens the Circle with its followers and discussions intact.

## Member mentions

Apply `20261120075039_member_mention_search.sql` for username suggestions. In a gist, diary, or reply, type `@` followed by at least two username characters. Choose a suggestion with the arrow keys and Enter or tap it. Published `@username` text links to the public profile. Mentions do not send alerts.

## Admin dashboard

Open `/admin` with a confirmed, onboarded administrator account. The account directory includes incomplete signups and shows last sign-in. **Open sessions** counts members with a stored Auth session that has no expiry timestamp or expires in the future. It is an operational session view and can include offline members. The dashboard records moderator changes and deletions in the audit log. Moderators retain access to the existing moderation tools.

Apply the `admin_accounts.sql` migration in order. The Vercel deletion endpoint uses `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` server-side to remove managed profile photos before the protected database operation deletes the account, its sessions and associated content. If asset cleanup is interrupted, retry the same account. Administrator accounts are protected, and accounts with Paystack records require separate reconciliation to preserve payment history.

## Gist voice notes

After applying the `gist_voice_notes.sql` migration, verified members can record an optional voice note in **Drop a gist**, including Circle posts. The editor accepts clips up to one minute and 2 MB and lets members publish with just a title, category and audio after applying the voice-only migration. Tap the microphone in the writing field to start recording and tap the stop control to preview it. The private bucket enforces the file size and list of allowed MIME types. The editor checks playback and duration in the browser. Support for specific formats depends on the browser.

Audio is downloaded only on request. Deploy `play-gist-voice` in the same Supabase project with `supabase functions deploy play-gist-voice --no-verify-jwt`. The function checks the caller and gist visibility through PostgREST before fetching the private file, including when a moderator listens during report review. Unattached uploads expire for publication after a day. If a draft is abandoned after upload, remove its expired unattached object via the Storage API before deleting its reservation. Account deletion cleans up both voice notes and profile photos.

## Private messages

Apply the private text chat migration after people search and following. Mutual followers can start a chat. A one-way follower can send one request, and the recipient must accept it before either can send more. Declined requests stay closed. Either participant can block sending in the thread and report a received message. Moderators see the reported message and reason, and resolution is logged. Private messages are accessible only through participant-checked database functions.

For faster delivery, enable Supabase Realtime for the per-account `dm_changes` signal table. The migration adds it to the standard publication when available. The signal contains no message content. The app also checks for updates every 20 seconds while visible.

### Administrator and launch operations

- Open `/admin` with the administrator account. Enrol a TOTP authenticator on a trusted device and store its backup securely. The database requires a verified factor and an AAL2 session before granting admin authority. If a device is lost, the project owner should verify identity before removing the factor through Supabase Authentication. Never share setup images, codes or service keys.
- Check **Admin → Support** for requests and payments requiring review. Replies appear on the member’s `/support` page. Reconcile actual charges in Paystack before any refund. The checkout checks the account’s pending reference before allowing another attempt. Only a verified failed, abandoned or missing transaction can be closed after two minutes.
- New passwords entered through the app require 12 characters and a Pwned Passwords range check. This protects the app forms. Enable provider-side leaked-password protection and minimum length in Supabase when supported. Confirm the Auth redirect allowlist and verify delivery with a dedicated mailbox.
- **Survive9ja availability** checks public HTML, JavaScript and checkout configuration twice an hour on GitHub Actions. Enable failed-run notifications for the responsible account. These checks cannot confirm settlement or email delivery. Check Vercel runtime logs, Supabase health and the payment review queue during launch.
- Keep database backups and Storage objects outside the public repository in encrypted private storage. Include both avatar and voice buckets. Test recovery on an isolated project. Never restore test data onto production.

### Release checks and recovery rehearsal

1. Review the [database backup settings](https://supabase.com/dashboard/project/_/database/backups). For a project without managed backup downloads, use Supabase’s [backup and restore instructions](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) from a trusted operator device. Store exports outside the checkout and encrypt them. Record the last successful backup time. Never commit exports or put member data in public workflow artifacts.
2. Copy Storage files separately, preserving bucket names and paths. The database contains metadata only. Confirm that avatars remain public and voice recordings remain private on the restore target.
3. Restore to a separate, access-restricted project with outbound mail, payment keys and production integrations disconnected. Compare account, certificate and media counts. Test permission boundaries with dedicated test identities. Record the recovery time and securely dispose of temporary copies.
4. Before any schema push, compare the linked project's migration ledger with local files. Some early SQL was applied outside the CLI. Verify the objects and contents before reconciling historic entries. Never replay an existing schema solely because the ledger lacks an entry.
5. Verify signup, confirmation and recovery with a mailbox you control. Check inbox and spam delivery, the sender and final redirect domain. Never include raw confirmation URLs or tokens in issue reports. Confirm the new password works and a second user cannot see private support requests.
6. The availability workflow is read-only. Verify failed-run notifications in GitHub and investigate an outage through Vercel runtime logs and Supabase health. On rollback keep the server-side MFA and settlement checks. Older clients might not understand the new policy version or MFA prompt, so prefer a forward fix for those pages.

### Google sign-in

Use a Google Web application OAuth client. Register the exact origin `https://www.survive9ja.com.ng`. After Google has allowed the origin, set VITE_GOOGLE_POPUP=true and set the public web client ID in Vercel Production as `VITE_GOOGLE_CLIENT_ID` and use the matching client ID in Supabase. Keep the client secret only in Supabase. Google Identity Services signs in from the site using a nonce and a Google ID token. The same-tab fallback uses the Supabase callback registered in Google Cloud and requires `https://www.survive9ja.com.ng/auth` in Supabase Redirect URLs. Both paths send new members to onboarding and returning members to their profile or requested page.

In Google Auth Platform, set the Audience to External for public use, publish the app, configure the Survive9ja name and logo under Branding, and check Verification Center. Google controls which name and domain it displays.

### Certificate payment recovery

The certificate price is 35000 kobo. Keep customer fee passing enabled in
Paystack. Do not add another fee to the initialization amount. Verification
can exclude an itemized customer fee only if Paystack independently confirms
the exact requested amount and difference. A signed webhook and a member
opening the certificate page use the same idempotent settlement routine.
