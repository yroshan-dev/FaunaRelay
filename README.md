# FaunaRelay

**A group chat for pet care, where the AI turns messages into care records.**

[Open the app](https://faunarelay.ryroshankumar.workers.dev) · [Architecture](docs/ARCHITECTURE.md) · [Features and rules](docs/FEATURES.md) · [Changelog](CHANGELOG.md)

![Kiko with Cooper and Bella](frontend/assets/images/welcome.webp)

One person feeds the dog. Another isn't sure, so they feed him again. FaunaRelay keeps the family, the sitter or the shelter team in one chat. Kiko, the AI assistant, reads each message and updates the planner, the animal's record and the alerts, so everyone can see what is done and what is left.

## What Kiko does

| You write                                    | Kiko does                                               |
| -------------------------------------------- | ------------------------------------------------------- |
| "I fed all the cats"                         | Marks each cat's breakfast done, linked to your message |
| "Gave Bella her breakfast" a second time     | Adds nothing and says who logged it and when            |
| "Bella is vomiting"                          | Raises an alert for the whole team                      |
| "I think Bella had the tablet"               | Keeps it unconfirmed until another person checks        |
| "Luna is a 3-year-old cat, allergic to fish" | Drafts a profile for you to review and save             |
| "What did Priya do yesterday?"               | Answers from the saved records                          |

The model only suggests. The server checks every suggestion against the records before anything is saved, and the AI never marks medicine as given.

## Run it on your computer

You need Node.js 22.13 or newer.

```sh
npm ci
npm test
npm run dev
```

Then open <http://127.0.0.1:4173>. Kiko's AI needs a key and works only on the deployed app. On your computer the simple built-in rules answer instead.

| Command          | What it does                                      |
| ---------------- | ------------------------------------------------- |
| `npm run dev`    | Builds and starts the app with a local database   |
| `npm test`       | Builds, then runs every frontend and backend test |
| `npm run build`  | Prepares `dist/client` and `backend/generated.js` |
| `npm run format` | Formats all code in one style                     |

## Project structure

```text
frontend/    What runs in the browser
  scripts/     Screens and interactions
  styles/      Layout, light and dark themes
  assets/      Images, fonts and sample PDFs
  vendor/      PDF.js and the QR code generator
backend/     The Cloudflare Worker: requests, rules and storage
  kiko/        The AI: models, prompts, answers and actions
shared/      Record rules used by both sides
database/    Table definitions and migrations
tests/       Frontend and backend tests
tools/       Build script and local server
docs/        Architecture, features and rules
```

## Built with

JavaScript, HTML and CSS, Cloudflare Workers and D1, Google Gemini, and Cloudflare Workers AI as the backup. There is no framework, and the only packages are developer tools.

## Good to know

This is a demo, so use fictional data only. Anyone with an active invite link can join that workspace. FaunaRelay cannot confirm that a medicine was really given, and it gives no diagnosis, treatment or dosing advice.

Photo and library credits are in [docs/CREDITS.md](docs/CREDITS.md).
