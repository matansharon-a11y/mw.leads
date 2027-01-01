# MWP Leads

The standalone copy of Matan's "MWP Leads" page (a Claude artifact): a two-screen calling list
for the monday **Leads** board (5100640869). Same screens, ranking and buttons; it now runs on
GitHub Pages + Supabase instead of inside Claude.

- `web/`: the page (HTML/CSS/JS, no build step). `style.css` and the ranking in `app.js` are Matan's, unchanged.
- `supabase/migrations/`: tables `team`, `leads`, `sync_meta`, `lead_actions`; access rules; the every-minute sync job.
- `supabase/functions/sync`: reads monday (items + updates) into `leads`. Rules in `_shared/signals.js`.
- `supabase/functions/act`: one press on the lead screen → note and/or status (and Lost reason) in monday.
- `tests/signals.html`, `tests/app.html`: open through a local server (`python3 -m http.server 8800`).

## How it works

**Sync (every minute, plus Refresh and the page's own check every 30 s when the list is over 55 s old).**
Items from the Leads board, leaving out the Won, Lost and "Newsletter · Field Guides pop-up" groups.
Updates from the last 30 days on the first pass, then 2 days (100 a page, up to 8 pages). From the updates:

| Signal | Rule |
|---|---|
| Clicked "Call me" in the info email (`ecb`) | Flow Admin update starting `הליד לחץ` |
| Asked for a call, Meta form (`mcb`) | Flow Admin update matching the phone-call request, or the request in the About column (then = the day it came in) |
| Came back (`ret`) | `הליד חזר`, `התעניינות קודמת` or `lead returned` |
| No answer count (`na`) | team updates starting `No answer` / `לא ענ` |
| Last note | newest team update; skips Flow Admin, `נשלח אוטומטית…` and notes starting with `@` |

A lead changed from the page in the last 30 seconds is left alone. Leads that left the board (or those groups) leave the list.

**Ranking (on the page).** Priority 1: asked for a call (email button counts more), 2: came back in the last week,
3: New Lead from the last week. A signal counts only if newer than the last team note (Meta and came-back: also within 7 days).
3+ "No answer"s drops the priority. Sections: Call first · In progress · Old, never called (New Lead > 14 days) · Done today.
Won and Lost never show; Future sits behind "Call later (n)".

**Buttons.** No answer (posts "No answer", count +1), the 8 statuses, Lost → reason (Price, Dates, Not a fit, No response, Other),
Save the note only. Notes posted to monday carry no names (Jeinna, 10 Nov 2026); who did each press is kept only here: `lead_actions` (every press, with email and name, also failed ones), `note_authors` (monday update id → real author, so the sync keeps the right name), the stamp and the History.

**Stamps, locks and history (added 10 Nov 2026).**
- Every lead shows who last changed it and when ("✎ Emilia · 10 Nov, 14:32 · Status → Offer sent"), whether the change was made here or in monday (team notes, and Status changes from monday's activity log).
- Opening a lead locks it: everyone else sees it grayed out with "🔒 Name is working on this lead" and can't open it or press its buttons (the `act` function refuses too). The lock is renewed every minute and freed on Back or after a press; a tab left open frees it after 10 minutes (long enough for a phone call).
- The lead screen has a History list: every monday note and status change and everything done here, with name, date and time (`lead_updates`).
- Both directions: presses here go to monday at once; changes in monday reach here within a minute.

Known quirks kept from the original: the follow-up date is read but not used ("Follow up today" never shows); the Lost reasons are English on the Hebrew screen.

## Setup

1. GitHub: Settings → Pages → Source: **GitHub Actions**.
2. Settings → Secrets and variables → Actions:
   - Variables: none needed. The MWP Leads project's address and public key are in `web/config.js`; the site is https://leads.mw.photography/ (GoDaddy: CNAME `leads` → `matansharon-a11y.github.io`; GitHub → Settings → Pages → Custom domain). The old https://matansharon-a11y.github.io/mw.leads/ forwards there
   - Secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `CRON_SECRET` (long random text), `TEAM` (one per line: `email,Name`), `MONDAY_API_TOKEN` (later)
3. Push to `main` (or run the Deploy workflow). Until `MONDAY_API_TOKEN` is set the list stays empty and the page says the monday connection isn't set up.
   - Required, `MONDAY_TOKENS`: each person's own monday token, one per line `email,token` (the email they sign in to
     MWP Leads with). monday credits every change to the token's owner, so each person's changes are made with their
     own token and monday's activity log shows who did it. There is no fallback: someone without a line (or whose
     token monday refuses) can't save until it's set, and the app tells them so. `MONDAY_API_TOKEN` is only for the
     background sync's reading (reads don't show in monday's activity log); its catch-up of the history column is written
     with the key of whoever made the lead's latest change, or waits until that person's key is added. Each person makes their token in monday: profile picture → Developers → My access tokens.
4. Supabase → Authentication → Emails: set a custom SMTP server (the built-in sender allows only a few emails an hour).

## Team

**Sign-in: email + password (10 Nov 2026).** No sign-in emails are sent. Jeinna creates each account in Supabase → Authentication → Users → Add user → Create new user (email, a starting password, Auto Confirm User on). After the first sign-in the page asks the person to choose their own password (kept as `user_metadata.own_password`); "Change password" sits at the bottom of the list. A forgotten password (there's no "forgot password" link): Jeinna sets a new one in Supabase → SQL Editor with `update auth.users set encrypted_password = extensions.crypt('NEW_PASSWORD', extensions.gen_salt('bf')), raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"own_password": true}'::jsonb, updated_at = now() where email = 'their@email';` Other devices stay signed in.

Only the people in the `TEAM` secret can sign in (a trigger refuses any other login). One per line, `email,Name`.
Change the secret and re-run the Deploy workflow.
Since 8 Dec 2026 (Matan): people added straight in Supabase with `team.shared_monday = true` (no own monday token; they save with the shared
sync token and every note and history line still carries their name) stay on the team even when they're not in `TEAM`, and anyone in
`team_removed` (people who left) is never added back from `TEAM`. The names appear on notes in monday. No emails are kept in this repository.

## Contacts page (31 Dec 2026, asked for by Matan)
**Turned off 1 Jan 2027 (Matan) and replaced by the Operating System: https://ops.mw.photography/?leads=1.**
`web/contacts.html` now only sends people there, and the `contacts` function answers every request with 410
"Contacts moved to ops.mw.photography". The old code stays in the Git history. How it worked until then:

`web/contacts.html` + `contacts.js` + `contacts.css`: the monday Contact List (5101269283) in priority order, with a call log.
Same team sign-in. The backend is one function, `contacts-app/supabase/functions/contacts`, deployed alone by `.github/workflows/contacts.yml`;
it sits outside `supabase/` on purpose, so a change to it doesn't redeploy the database, `act` or `sync`. To show it as a tab inside
the Hub's MWP Leads, load `contacts.css` and `contacts.js` (without `MWPC_ONLY`) after `app.js`.
