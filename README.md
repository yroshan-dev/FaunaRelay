# FaunaRelay

**Turn a busy care chat into a clear handover.**

[Open the live demo](https://faunarelay-shift-26demo.reassuringbay16.chatgpt.site/) · [Jump to Willow Creek Animal Rescue](https://faunarelay-shift-26demo.reassuringbay16.chatgpt.site/#shelter) · [Project notes](PROJECT.md)

![Kiko with Cooper and Bella](dist/welcome.webp)

A caregiver feeds eleven dogs. A second promises to feed Max, then gets called away. A third starts the whole round again. Which dog still needs breakfast?

FaunaRelay brings the conversation, daily planner and animal profiles together. A caregiver can check the original message, resolve uncertainty and hand off the remaining work. The same approach works for a family sharing pet care or a shelter changing shifts.

## Try the demo in 90 seconds

1. Open [Willow Creek](https://faunarelay-shift-26demo.reassuringbay16.chatgpt.site/#shelter). Skip the optional tour. The breakfast board starts at **11 of 12**.
2. Choose **Ask Sarah**. Her answer leaves the group unclear. Choose **Only Max** and watch the count reach 12. Choose **All of Block A** instead to explore possible repeat meals.
3. In **Chat**, choose **Check medication**. Review the message and choose **Keep unconfirmed**. Open **Shift handover** to see what the next caregiver needs to check.
4. Open **Animals → Add profile → Upload a PDF → Try Olive’s PDF**. Choose **Describe to Kiko → Try example → Fill from description**. The PDF says three years and the description says five. Choose the source to keep before saving.

Use **Settings → Reset demo** to replay the scenario. For a fresh family workspace, begin at **Explore as guest → Start from scratch**.

## What Kiko's AI does

| You write                                    | Kiko does                                                      |
| -------------------------------------------- | -------------------------------------------------------------- |
| “I fed all the cats”                         | Marks each cat's breakfast done, linked to your message        |
| “Gave Bella her breakfast” a second time     | Adds nothing and says who logged it and when                   |
| “Bella is vomiting”                          | Raises an alert for the whole team and adds it to the handover |
| “I think Bella had the tablet”               | Keeps it unconfirmed until another caregiver checks            |
| “Luna is a 3-year-old cat, allergic to fish” | Drafts a profile for you to review and save                    |
| “Is Bella allergic to anything?”             | Answers from the records                                       |
| A PDF or a description                       | Fills the profile and lists medical details to approve         |

The model only suggests. `kiko.mjs` sends short codes instead of record IDs, accepts a fixed set of actions and checks each one against the latest records. Medicine is never marked as given by the AI. New profiles and medical facts need a person's approval. The author can undo Kiko's last step. Kiko does not diagnose or suggest doses.

Message text, animal records, caregiver names and today's tasks are sent to Google for each request. Google may use content from its free tier to improve its products, so use fictional data. The key stays on the server. Each guest can make 60 AI requests a day. If the first model is busy the server tries a second one, and then says so plainly.

## Share a workspace

1. Open a workspace and choose **Chat → Invite**, then copy the link.
2. Open the link on another phone or computer. Enter a name or pick an unused caregiver. No account is needed.
3. Messages, tasks, profiles and alerts appear on every connected device within a few seconds.

Each person acts only as themselves, and the server enforces it. A medication report needs a different person to verify it. If two people save at once, separate changes are merged. A meal or dose that is already recorded is refused, with who logged it and when. The owner can remove people, turn off the link or reset the workspace.

## What works today

- Family, sitter and animal centre demos show different care responsibilities.
- The planner and chat share medication confirmations. Ambiguous matches require a choice. Repeat entries prompt a review.
- A chat import preview masks common phone and email formats and keeps multiline messages together.
- Manual entry, text PDFs and written descriptions feed one editable animal profile.
- Caregivers can inspect sources, undo recent changes, archive profiles and copy a handover.
- The welcome picture stays still. Inside the app, animated characters start automatically and respond to taps and pointer movement. **Settings → Character animation** lets you pause motion or follow your device preference.
- Open **Medical history → Add record** on a profile to log a dated visit, vaccination, allergy, condition, procedure or test result. Include a source and any follow-up date supplied by a veterinarian. Use fictional data only.
- Open **Kiko’s care guide** during intake or on a profile for general health and hygiene guidance. The guide uses local rules, flags unresolved medication reports and displays recorded follow-ups. It cannot diagnose or prescribe.

## Server and database

The live Site runs a Worker and its own D1 database. The app uses a temporary guest session and invite links, with no real authentication or file storage. Kiko uses Google Gemini when a `GEMINI_API_KEY` secret is set. If Gemini is busy or over its limit, Kiko switches to Cloudflare Workers AI through the `AI` binding, which needs no key. If neither answers, simple built-in rules and the **Log** buttons still work. Every model's reply goes through the same checks. Choose fictional data. People sharing one browser profile share its guest cookie.

| Table          | What it stores                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------- |
| visitors       | Guest credential digest and expiration time                                                         |
| workspaces     | Owner, workspace verifier, time zone, revision and a bounded JSON document with UUID-linked records |
| members        | People who joined by invite, and the caregiver each one uses                                        |
| invites        | A hash of the live invite token for a workspace, never the token itself                             |
| undo_history   | Up to 25 previous workspace revisions and action descriptions                                       |
| request_limits | Short-lived request counters for each visitor and network address                                   |

The workspace document contains caregivers, animals, medical history, chat, tasks, medication reports and outcomes, repeat meal reviews and alerts. Guest workspaces are kept for 7 days after their creator last opened the app. Opening it again starts the 7 days over, with at most one write a day. Workspaces idle for a day lose their undo steps, which are the largest part of the database, and keep every record. Access checks enforce that cutoff independently of cleanup. Expired rows are physically removed on subsequent requests or when the Worker receives a scheduled event. A scheduled trigger is not assumed on Sites. Ending a guest session deletes the visitor and cascades to the workspaces and history immediately.

A Secure, HttpOnly, SameSite cookie carries the anonymous capability. Each workspace has a separate verifier derived from that random secret and its ID. The API never returns credentials in JSON. The app checks the request origin, limits request body size and text lengths, and throttles requests. Each visitor can send 90 API requests per minute, with an additional network limit. Do not commit credentials, database files or guest records.

Anyone holding an active invite link can join and see that workspace, so use fictional data. Connected devices ask for changes about every three seconds while the page is visible, and every twelve seconds after about two quiet minutes. These checks read the database and write nothing. Undo works only on your own change, while it is still the latest. The owner ending the session, or not opening the app for 7 days, closes the workspace for everyone.

Records use UUIDs. Only the rendering adapter uses temporary numeric form options. UTC instants and the workspace’s IANA time zone determine the day. Time-only entries use the workspace day. Imported dates default to day/month unless ISO or unambiguously month/day. Date-only medical entries retain their calendar dates, with local noon as a sortable instant. Unknown imported times retain their label.

A change request carries the current revision and typed record changes. The Worker checks references and validates task, medical and caregiver changes, then checks meal and dose conflicts. A conditional D1 batch saves the revision and undo history together. A stale write is refused. The browser then fetches the latest version, reapplies the change and lets the server run every check again. Edits to different fields merge. If two people edited the same field, the second person is asked before their version replaces the first. File bytes, names and object URLs stay in memory. Review any fields extracted from a document before saving them.

## Care card PDF and QR invites

An animal's page has **Download care card · PDF**. The Sitter brief and Shift handover can download every active animal's card in one file. The PDF is made on the device in `dist/sheet.js` and nothing is uploaded. It has the profile, open warnings, allergies, notes, meals, medicine, vaccines, cleaning, walks, medical history, today's tasks and Kiko's care guide. The text can be selected, and names in other scripts are drawn with the device's own fonts. Headings use Gelasio Bold under the SIL Open Font License (`dist/heading-license.txt`).

**Invite** shows a QR code for the same private link, made on the device with qrcode-generator (MIT). Turning off the link also turns off the code.

## Access for invited people

People who join by link or QR code start with **limited access**. They can view every record, chat, ask Kiko, download care cards, log planned meals and walks, and mark cleaning as done. They cannot add or edit animals, care cards, medical records or tasks, import chats, or close alerts. The Worker enforces this in `limitedChange` in `server.mjs`, so hiding buttons is only a convenience.

What they write in Chat still reaches the records through Kiko. Finished care is logged. New animals and health details become drafts for the owner to approve. Medicine stays unconfirmed until the owner or someone with full access confirms it.

The **Household** or **Care team** page lists everyone with their access type and when they were last active. The owner taps **Access** beside a name to change the type:

| Workspace | Invites and removes people | Full access | Limited access     |
| --------- | -------------------------- | ----------- | ------------------ |
| Family    | Owner                      | Family      | Sitter or guest    |
| Shelter   | Head                       | Employee    | Trainer, Temporary |

There are only two permission levels. The type is the readable name for one of them, and the Worker rejects a type that does not match its level. Access belongs to the person who joined, so someone who later joins under the same name starts with limited access. `tests/access.mjs` covers these rules.

Last active times are kept in the `presence` table, are written at most once a minute per person while a shared workspace is open, and are sent only to people in that workspace. They are deleted with the workspace.

## Planner table

**Planner** has two views. **List** is today's tasks. **Table** has one row for each animal with meals, medicine, cleaning and vaccines, for today and the next 6 days. It stores nothing: `dist/table.js` reads the same tasks and care cards as every other page, so logged care appears there at once and reaches everyone through the normal live updates. Animals that need attention come first. Later cleaning days are worked out from the last cleaning and are marked as expected.

## Handing over, and who did what

**Shift handover** and **Sitter brief** show today's situation. Inside them, **Finish my shift**, **Finish my visit** or **Hand over** lets a person post what they did, what is still open and what needs checking. They see the note before it is posted. It covers everything logged under their name since their last handover that day. It records the time of the handover, not hours worked.

Ask Kiko, or the chat, answers questions such as "What did Priya do yesterday?" The app writes these answers from saved records in `shift.mjs`. The model may only point to a person and a date, so it cannot invent finished work, and medicine keeps its real status. `tests/shift.mjs` covers this.

## Run locally

Use Node.js 24. The local server runs the Worker code against a separate SQLite database under `.local/`. The local HTTP cookie is restricted to loopback development.

```sh
npm ci
npm test
npm run dev
```

Open [the local app](http://127.0.0.1:4173/). A static file server alone cannot handle saves. The tests run the frontend, import and animation checks plus database integration checks for private copies, reload, revision conflicts, repeat meals and doses, dates, cleanup and rate limits. `tests/shared.mjs` covers separate guests sharing a workspace. `tests/kiko.mjs` simulates correct, wrong and missing model replies, so it needs no key.

## Build and deploy

Run `npm run build` to generate `dist/client` and `dist/server/index.js`. The Worker source is in `server.mjs`. The build compiles the fictional starter records from the same setup functions used by the UI. The browser transport and UUID conversion live in `dist/relay.js` and `dist/records.js`. For a new Site, use its own project ID in `.openai/hosting.json`, set the D1 binding to `DB`, leave R2 null and omit the static setting. The private hosting manifest is excluded from the public mirror. The Site applies the SQL under `drizzle/` before deployment. Edit `db/schema.ts` and run `npm run db:generate` to append future migrations.

### Cloudflare

`wrangler.jsonc` holds the Cloudflare setup. Create a D1 database, put its ID in that file and run `npx wrangler deploy`. Missing tables are created on first use because `SELF_SETUP` is on. This applies only to Cloudflare. An hourly trigger deletes expired guest data and the undo steps of idle workspaces.

The public demo is for coordination testing. It cannot verify identity or whether a medication was administered. It provides no diagnosis, treatment or dosing advice.

## Care cards

Each animal has cards for meals, medicine, vaccines, cleaning and walks. The rules live in `dist/records.js`, so the screen, the server and Kiko use the same ones. The server turns every card into today's planner task and starts them again each day. Cleaning returns when it is due: a notice for up to 2 days late, then a warning in Alerts. A daily job warns after 1 missed day. Kiko never marks medicine as given and never works out a vaccine date.

Shelter animals can be saved without a name. They are called by colour, breed, sex and kind, with a number when several match. Arrival is required, the expected end date is optional, and leaving keeps the history.
