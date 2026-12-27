# FaunaRelay

**Shared pet care for families, sitters and shelter teams.** Tell the group chat what you did. Kiko, the AI assistant, turns your message into care records so the next caregiver can see who did what and what still needs attention.

[Open the live demo](https://faunarelay.kikocare.workers.dev) · [Run locally](#run-locally) · [Architecture](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md)

![Kiko greeting Cooper and Bella in a sunny living room](frontend/assets/images/welcome.webp)

## Try the Willow Creek demo

Eleven of the twelve dogs in Block A have had breakfast. Max is the last one. See how one chat message updates the team's feeding board.

1. Choose **Explore as guest → Explore demo → Animal Centre → Open Willow Creek team chat**.
2. In Chat, send **“I just fed Max his breakfast.”**
3. Watch Block A change from **11/12 to 12/12 dogs fed**. Open **Planner → List** to check Max's completed breakfast.
4. Ask **“What is left today?”** to see what the next shift still needs to do.

These counts are for a fresh demo. If you return to a saved workspace, Max may already have eaten.

For a household with three cats, choose **Family & home pets → Same species**. To see a visit from the sitter's side, choose **Try the sitter demo** on the same screen.

## What changes when you chat?

| Message                              | What to check                                                    |
| ------------------------------------ | ---------------------------------------------------------------- |
| “I fed all the cats”                 | Check each cat's meal in Planner after one group update.         |
| “Bella is vomiting”                  | Open Alerts to review the health concern and its source message. |
| “I think Bella had her tablet”       | The report stays unconfirmed until a person checks it.           |
| “Remind James to brush Bella at 6pm” | Look for Bella's 6 PM task assigned to James.                    |
| “Who did what today?”                | Compare Kiko's summary with the day's saved records.             |

Kiko proposes actions and the server checks them against the workspace records. Kiko can misread a correction or a repeated meal update. Check Planner before repeating care. Only a person can confirm that medicine was given.

## Sharing care

- **Plan the day.** Set up care cards on each animal's profile. List shows today's tasks, including walks. Table compares meals, medicine, cleaning and vaccines across animals over seven days.
- **Invite a caregiver.** Share a link or QR code. New people start with limited access. They can chat and log planned care. The owner controls access.
- **Hand over a visit or shift.** Preview completed care, open tasks and unresolved alerts before posting the note. Download a care card PDF from an animal's profile.

### Demo privacy and limits

Use fictional details only. Anyone with an active invite link can join and view records. The app keeps guest workspaces for seven days after the owner last opens them. Guest uploads clear on refresh.

The live app can send chat messages to Google Gemini or Cloudflare Workers AI. FaunaRelay does not provide veterinary diagnoses, treatment or dosing advice.

## Run locally

Use Node.js 22.13 or newer and npm.

```sh
git clone https://github.com/yroshan-dev/FaunaRelay.git
cd FaunaRelay
npm ci
npm run dev
```

Open <http://127.0.0.1:4173>. The local server uses SQLite in `.local/` and built-in rules for chat. No AI key is required. Use the [live demo](https://faunarelay.kikocare.workers.dev) to try model-backed replies.

| Command                | Purpose                                               |
| ---------------------- | ----------------------------------------------------- |
| `npm run format:check` | Check formatting without changing files.              |
| `npm test`             | Build the app and run the frontend and backend tests. |
| `npm run build`        | Generate `dist/client` and `backend/generated.js`.    |
| `npm run format`       | Apply Prettier formatting.                            |

## Project structure

The browser runs plain HTML, CSS and JavaScript. A Cloudflare Worker handles requests and stores shared records in D1.

| Directory             | Contents                                                                            |
| --------------------- | ----------------------------------------------------------------------------------- |
| [frontend](frontend/) | Screens, styles, images, fonts and bundled PDF and QR tools                         |
| [backend](backend/)   | Worker routes, permissions, storage and [Kiko's prompts and actions](backend/kiko/) |
| [shared](shared/)     | Record rules used by the browser and server                                         |
| [database](database/) | Schema and migrations                                                               |
| [tests](tests/)       | Frontend and backend tests                                                          |
| [tools](tools/)       | Build scripts and local server                                                      |

[Features and access rules](docs/FEATURES.md) · [Architecture](docs/ARCHITECTURE.md) · [Asset and library credits](docs/CREDITS.md)

## License

The code is under the [MIT License](LICENSE). Photos, fonts and bundled libraries keep their own licenses, listed in [Credits](docs/CREDITS.md).
