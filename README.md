# FaunaRelay

[![Tests](https://github.com/yroshan-dev/FaunaRelay/actions/workflows/test.yml/badge.svg)](https://github.com/yroshan-dev/FaunaRelay/actions/workflows/test.yml)

**Better care, together.** FaunaRelay helps families, pet sitters and shelter teams share the care of their animals. Write what you did in the group chat, and Kiko, your AI pet companion, turns it into care records everyone can see.

**[Open the live demo](https://faunarelay.kikocare.workers.dev)** · [Try it in three minutes](#try-it-in-three-minutes) · [Which demo should I open?](#which-demo-should-i-open) · [Run locally](#run-locally)

<img src="frontend/assets/images/welcome.webp" width="420" alt="Kiko greeting Cooper and Bella in a sunny living room">

## Who it is for, and the problem

It's a busy morning in a house with three cats. One person offers to feed them, then gets called away. Another says they fed Bella. Did the other two eat?

Now picture the same problem in a shelter with thirty animals and a whole team. Eleven dogs in one block have been fed, but Max is still waiting.

Care updates get lost in the group chat, so nobody is sure who fed the pet or gave the medicine. FaunaRelay is for people who share that care.

## What it does

Kiko is the heart of the app. There is no form to fill in. **Just tell Kiko what you did, or ask Kiko what happened.**

- **Family tracking.** Owners, families and sitters share one view of each pet's meals, medicine, cleaning and vet visits.
- **Shelter tracking.** A team follows every animal across shifts, gets a warning before a meal is repeated, and hands over with a clear note.

![Willow Creek's Home screen, with an unconfirmed tablet and unlogged breakfasts under Needs attention](docs/images/home.webp)

### Where the AI works

Kiko reads everyday messages and works out which animal, what care, and whether it was done, planned or uncertain. The server checks each action before saving it. Kiko also understands questions about care, and can fill in a new profile from a PDF or a short description for you to review.

**Kiko never marks medicine as given. Only a person can confirm that.** The daily brief, profile summary and handover note use fixed rules and saved records, not AI.

### Also in the app

- **Planner** shows the day at a glance, a task list and a seven-day table, with one report PDF for every animal.
- **Team** shows what each person has planned and what they logged.
- **Chat** has search, plus filters for saved care and messages that need review.
- **Dark mode** is in Settings, and the app works on phones and computers.

## Try it in three minutes

This is the written version of the demo. You need no account and no install, and every animal and person in it is fictional.

**Start here:** open the [live demo](https://faunarelay.kikocare.workers.dev) and choose **Explore as guest → Explore demo → Animal Centre → Open Willow Creek team chat**. Kiko offers a tour. Choose **Skip tour** to follow these steps.

### 1. Tell Kiko what you did

Look at **Block A · Breakfast**. It says **11/12 dogs fed**. Send this in the chat:

> I just fed Max his breakfast.

Kiko finds Max, logs his breakfast, and the count becomes **12/12**.

**Why it matters:** you write one normal sentence, and the whole team knows Max has eaten.

![Team chat after the message, with Max's breakfast saved and 12 of 12 dogs fed](docs/images/chat-12-of-12.webp)

### 2. Report the same meal again

> I fed Max his breakfast.

Kiko doesn't log it twice. It says who logged the meal and when, and asks you to check before feeding again.

**Why it matters:** two helpful people can easily feed the same dog twice.

### 3. Be unsure about medicine

> I think Max had his tablet, but I am not sure.

Kiko won't guess. The message is marked **Medicine not confirmed** and an alert stays open until a person checks it.

**Why it matters:** "I think so" should never turn into a medicine record.

![The repeat meal warning, then the tablet message marked Medicine not confirmed with an open alert](docs/images/medicine-not-confirmed.webp)

### 4. Just ask Kiko

Open **Ask Kiko** at the top of the screen and ask:

> Who did what today?

**Why it matters:** someone starting a shift can ask instead of scrolling. The answer comes from the saved records.

### 5. Open Max's profile

Go to **Animals** and choose **Max**. **Overview** shows what needs attention and his past 7 days. **Medical** holds his health history, such as his sensitive stomach. **Routine** has his meals, medicine and cleaning.

**Why it matters:** anyone can step in. If the vet doesn't use the app, download the **Care report · PDF**.

![Max's profile, showing which feeding, medicine and cleaning was logged in the past 7 days](docs/images/max-past-7-days.webp)

### 6. Hand over the shift

Go to **Home → Shift handover → Finish my shift** and choose **James Davis**. You see the note before it is posted: what was done, what needs checking and what is still open.

**Why it matters:** the next person starts with the facts, not with questions.

### Got a phone nearby?

Choose **Invite** in the chat and scan the QR code. Type a name, choose **Join chat**, and send a message from the phone. Both screens update without a refresh.

<img src="docs/images/phone-chat.webp" width="300" alt="The Willow Creek chat on a phone, after a caregiver who joined by link logged Max's breakfast">

These counts are for a fresh demo. If Max has already eaten, choose **Settings → Reset demo** to start again.

## Which demo should I open?

After **Explore as guest → Explore demo**, pick the one closest to your own life.

| If you are               | Open                                                | Try this first                                                                  |
| ------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| A family with pets       | **Family & home pets → Same species**               | In Chat, send "I fed Oliver and Luna breakfast." One message saves two records. |
| A pet sitter             | **Family & home pets → Try the sitter demo**        | Open **Sitter brief** on Home to see what the owner needs you to know.          |
| A shelter or rescue team | **Animal Centre → Open Willow Creek team chat**     | Follow the steps above.                                                         |
| Ready to use it yourself | **Explore as guest → Start from scratch** (no demo) | Add an animal, then invite someone who helps with the care.                     |

### Getting the most from it

- **Name the animal and the care.** "I fed Luna breakfast" is clearer than "all done".
- **Say when you are unsure.** Kiko keeps it open for someone to check.
- **Check Planner before you repeat care.** Kiko can misread a message, and Planner shows what was saved.
- **Set up each animal's routine once.** Meals, medicine, cleaning and walks then appear in Planner every day.

## What's next

Today, Kiko runs on Google's Gemini. The next step is to make Kiko an animal care specialist, fine-tuned on how caregivers really talk and using more of each animal's own history.

## Privacy and limits

- Use fictional details only. Anyone with an active invite link can join and view the records. New people start with limited access, which the owner controls.
- Guest workspaces are kept for seven days after the owner last opens them. Guest uploads clear on refresh.
- Chat messages can be sent to Google Gemini or Cloudflare Workers AI.
- FaunaRelay does not give veterinary diagnoses, treatment or dosing advice.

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

More detail: [Features and access rules](docs/FEATURES.md) · [Architecture](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md) · [Credits](docs/CREDITS.md)

## Built with

Roshan Kumar built FaunaRelay with Claude. ChatGPT helped make the first version of the screens before the hackathon's official start.

## License

The code is under the [MIT License](LICENSE). Photos, fonts and bundled libraries keep their own licenses, listed in [Credits](docs/CREDITS.md).
