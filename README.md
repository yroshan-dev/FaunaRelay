# FaunaRelay

[![Tests](https://github.com/yroshan-dev/FaunaRelay/actions/workflows/test.yml/badge.svg)](https://github.com/yroshan-dev/FaunaRelay/actions/workflows/test.yml)

**“Did anyone feed the cats?”** Every home with pets has asked it. Shelters ask it all day.

FaunaRelay makes the answer easy to find. It's a shared chat for families, pet sitters and shelter teams, with an AI pet companion called Kiko. Tell Kiko what you did, in your own words, and everyone caring for the animal can see it.

**[Open the live app](https://faunarelay.kikocare.workers.dev)** · [Watch the demo (5 min)](https://drive.google.com/file/d/12rU3wy_0TZj8mLRc6fo3iT2g0l0dqcbQ/view) · [Read the story](https://www.linkedin.com/pulse/did-anyone-feed-cats-why-i-built-faunarelay-roshan-kumar-hqw7c)

[Try it in three minutes](#try-it-in-three-minutes) · [Start with your own animals](#start-with-your-own-animals) · [Which demo should I open?](#which-demo-should-i-open) · [Run locally](#run-locally)

<img src="frontend/assets/images/welcome.webp" width="420" alt="Kiko greeting Cooper and Bella in a sunny living room">

## Who it is for, and the problem

Usually, someone did feed the cats. But who, and when? The answer is somewhere in the family chat, between a shopping list and a birthday photo. So you scroll. Or you guess, and one cat gets two breakfasts, or none.

In a shelter, the same question gets bigger. There are more animals, more people, and a new shift arriving while the last one heads home. “I think someone did it” doesn't help the dog who is still hungry.

FaunaRelay is for everyone who shares that care, at home or in a shelter.

## What it does

People who look after animals have their hands full. They send a quick message and move on, and here that message is enough. **Just tell Kiko what you did, or ask Kiko what happened.**

- **Family tracking.** Owners, families and sitters see the same meals, medicine, cleaning and vet visits for each pet. If someone already gave breakfast, you find out before you fill the bowl again.
- **Shelter tracking.** The team follows every animal across shifts. When you go home, the next person gets a note of what was done, what's still open and what needs a check.

![Willow Creek's Home screen, with an unconfirmed tablet and unlogged breakfasts under Needs attention](docs/images/home.webp)

### Where the AI works

Kiko reads everyday messages and works out which animal, what care, and whether it was done, planned or uncertain. The server checks each action before saving it. Kiko also understands questions about care, and can fill in a new profile from a PDF or a short description for you to review.

With medicine, “I think” is not a yes. **Kiko never marks medicine as given. Only a person can confirm that.** The daily brief, profile summary and handover note use fixed rules and saved records, not AI.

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

## Start with your own animals

The demos are a good first look. When you're ready, start from scratch. You still need no account.

### 1. Pick your setup

Choose **Explore as guest → Start from scratch**. There are two sections, with three setups in each.

| Section                | Who it's for         | Setups                                     |
| ---------------------- | -------------------- | ------------------------------------------ |
| **Family & home pets** | Pets at home         | One pet, several of the same kind, a mix   |
| **Animal Centre**      | Shelters and rescues | One species, many species, wildlife rescue |

Pick the one that fits you and give your workspace a name.

### 2. Tell Kiko about your pet

Choose **Add your first pet → Describe to Kiko**, and write the way you'd tell a friend. You can copy this one:

> Biscuit is a 3-year-old male beagle, brown and white. He eats one cup of dry food for breakfast at 8 AM and wet food for dinner at 7 PM. He has a walk every evening at 6 PM. He is allergic to chicken. His rabies vaccine was given on 10 March 2026, and the next one is due on 10 March 2027.

Kiko fills in the profile: his meals, his evening walk, his chicken allergy and his vaccine dates. You check it, then save. You can also upload a PDF or fill in the form yourself.

### 3. Make it yours

Add a photo, or pick a **Picture background** for Biscuit's own little character. You can change both later.

### 4. See what's coming up

**Overview** shows what's next, like his rabies vaccine. **Medical** has health checks and hygiene tips to consider for a dog. Today's meals and walk are already in the **Planner**.

![Biscuit's profile, with his photo, his chicken allergy and his next rabies vaccine](docs/images/biscuit-profile.webp)

Then choose **Invite**, and share the care with someone. If anything feels new, take the tour, or just ask Kiko.

## Which demo should I open?

After **Explore as guest → Explore demo**, pick the one closest to your own life.

| If you are               | Open                                                | Try this first                                                                  |
| ------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| A family with pets       | **Family & home pets → Same species**               | In Chat, send "I fed Oliver and Luna breakfast." One message saves two records. |
| A pet sitter             | **Family & home pets → Try the sitter demo**        | Open **Sitter brief** on Home to see what the owner needs you to know.          |
| A shelter or rescue team | **Animal Centre → Open Willow Creek team chat**     | Follow the steps above.                                                         |
| Ready to use it yourself | **Explore as guest → Start from scratch** (no demo) | Follow [Start with your own animals](#start-with-your-own-animals).             |

### Getting the most from it

- **Name the animal and the care.** "I fed Luna breakfast" is clearer than "all done".
- **Say when you are unsure.** Kiko keeps it open for someone to check.
- **Check Planner before you repeat care.** Kiko can misread a message, and Planner shows what was saved.
- **Set up each animal's routine once.** Meals, medicine, cleaning and walks then appear in Planner every day.

## What's next

Today, Kiko runs on Google's Gemini. Next, I want to make Kiko an animal care specialist: trained on the way caregivers really talk, and using more of each animal's own history. The better it knows them, the more useful it can be.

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

## About this project

Roshan Kumar built FaunaRelay for Outskill's 48-hour AI Orchestrator Hackathon, with help from Claude and ChatGPT.

## License

The code is under the [MIT License](LICENSE). Photos, fonts and bundled libraries keep their own licenses, listed in [Credits](docs/CREDITS.md).
