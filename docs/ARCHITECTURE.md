# Architecture

FaunaRelay is one Cloudflare Worker with a D1 database and a folder of static files.

```text
Browser  ──►  Worker (/api)  ──►  D1 database
                   │
                   └──►  Gemini, then Workers AI, then built-in rules
```

## Where to find things

### Frontend

The scripts in `frontend/scripts/` are plain browser scripts that share one page. They load in the order set in `frontend/index.html`.

| File            | Responsibility                                               |
| --------------- | ------------------------------------------------------------ |
| `app.js`        | Main screens and forms: home, animals, planner, alerts       |
| `experience.js` | Welcome, workspace choice, Kiko's tour, settings             |
| `relay.js`      | Talks to the server: saving, live updates, invites, undo     |
| `cards.js`      | Care cards for meals, medicine, vaccines, cleaning and walks |
| `overview.js`   | Shared status, 7-day history, summaries and chat labels      |
| `planner.js`    | The planner's overview and its PDF report                    |
| `team.js`       | The team page, one page for each person, and access          |
| `chat.js`       | The chat page: search, filters, older messages, suggestions  |
| `table.js`      | The planner's table view                                     |
| `intake.js`     | Fills a profile from a PDF or a description                  |
| `sheet.js`      | Makes the care card PDF on the device                        |
| `friends.js`    | The animated characters                                      |

### Backend

| File               | Responsibility                                                      |
| ------------------ | ------------------------------------------------------------------- |
| `index.js`         | Entry point, health check and hourly clean-up                       |
| `api.js`           | Handles one request: who is asking, what they may do, what is saved |
| `changes.js`       | Checks every change before it is saved, including limited access    |
| `workspace.js`     | Starts a workspace and moves it to a new day                        |
| `storage.js`       | Database queries, request limits and clean-up                       |
| `handover.js`      | Who did what, and the handover note                                 |
| `helpers.js`       | Small checks used everywhere                                        |
| `kiko/models.js`   | Calls Gemini, then the backup model                                 |
| `kiko/prompts.js`  | What the model is told and the shape of its reply                   |
| `kiko/requests.js` | Works out what a person is asking for                               |
| `kiko/answers.js`  | Answers written from the records, without the model                 |
| `kiko/actions.js`  | Turns a checked suggestion into records                             |

`shared/records.js` holds the record rules that the browser, the server and Kiko all use.

`tools/build.js` copies the browser files into one flat folder, `dist/client`. It also writes `backend/generated.js`, which contains the demo records and the table setup. Neither is edited by hand or committed.

## How a chat message becomes a record

1. The browser sends the message to the Worker, which saves it.
2. The Worker sends the model the message and short codes for the animals, people and tasks. It never sends record IDs.
3. The model replies in a fixed shape that allows a fixed set of actions.
4. The Worker checks each action against the latest records. Repeats are refused, unclear animals become a question, and medicine stays unconfirmed.
5. The change is saved with an undo step, and every connected device shows it within a few seconds. After about 2 quiet minutes, open devices check every 12 seconds. A hidden tab does not check until it is shown again.

If Gemini is busy or over its limit, Workers AI answers under the same checks. If neither answers, built-in rules and the **Log** buttons still work.

## Saving safely

Each save carries the revision it was based on. If someone else saved first, the browser fetches the latest version, applies the change again and the server repeats its checks. Edits to different fields merge. If two people edited the same field, the second person is asked before their version replaces the first.

## Database

| Table            | What it stores                                                   |
| ---------------- | ---------------------------------------------------------------- |
| `visitors`       | A digest of each guest's session and when it ends                |
| `workspaces`     | One JSON document per workspace, with its revision and time zone |
| `members`        | People who joined by invite, and their access                    |
| `presence`       | When each person was last active                                 |
| `invites`        | A hash of the active invite link, never the link itself          |
| `undo_history`   | Up to 25 earlier versions of a workspace                         |
| `request_limits` | Short-lived request counters                                     |

To change a table, edit `database/schema.ts` and run `npm run db:generate`.

## Privacy and security

- The Gemini key is a Cloudflare secret. It is never in the code or sent to the browser.
- A secure, HTTP-only cookie identifies each guest. There are no real accounts, and people who share a browser profile share a session.
- For each AI request, the AI provider receives the message, the workspace name, caregiver names and roles, animal profiles with notes, health records and care cards, today's tasks and medicine, open alerts, and up to 15 of today's chat messages. Google may use free-tier content to improve its products, so use fictional data.
- Uploaded files stay on the device. Only the text of a PDF is sent, to fill the profile.
- Each guest can make 90 requests a minute and 60 AI requests a day. Each internet connection can make 240 requests a minute, start 30 new guests a minute and make 200 AI requests a day.
- A workspace is deleted 7 days after its creator last opened the app. The 7 days are renewed at most once an hour, so it can be up to an hour less. Ending a session deletes it immediately.

## Deploying

Pushing to `main` builds and publishes the live app with the settings in `wrangler.jsonc`. To run your own copy, create a D1 database, put its ID in that file, add the `GEMINI_API_KEY` secret and run `npx wrangler deploy`. Missing tables are created on first use.
