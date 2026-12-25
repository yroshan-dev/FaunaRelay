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

## What works today

- Family, sitter and animal centre demos show different care responsibilities.
- The planner and chat share medication confirmations. Ambiguous matches require a choice. Repeat entries prompt a review.
- A chat import preview masks common phone and email formats and keeps multiline messages together.
- Manual entry, text PDFs and written descriptions feed one editable animal profile.
- Caregivers can inspect sources, undo recent changes, archive profiles and copy a handover.
- Kiko and the illustrated animals respond to interaction. On desktop, select **Play animations** and hover over a character. **Settings → Character animation** controls motion. Click Cooper, Kiko or Bella in the welcome scene to see a greeting. Profile photos stay still alongside an animated character.
- Open **Medical history → Add record** on a profile to log a dated visit, vaccination, allergy, condition, procedure or test result. Include a source and any follow-up date supplied by a veterinarian. Use fictional data only.
- Open **Kiko’s care guide** during intake or on a profile for general health and hygiene guidance. The guide uses local rules, flags unresolved medication reports and displays recorded follow-ups. It cannot diagnose or prescribe.

## Run locally

Use Python 3 to serve the static files. No API key, package installation or build step is needed.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [localhost](http://127.0.0.1:8080/). Use HTTP so the PDF module and worker can load. Run the regression checks from the repository root with Node.js 20 or newer.

```sh
node tests/frontend.cjs
node tests/chat-import.cjs
node tests/motion.cjs
```

## Prototype boundaries

Use fictional data. This hackathon demo runs in one browser tab. Sign-in, permissions and multiple speakers are simulated. Kiko uses local parsing and scripted examples. There is no connected language model, cloud database or real-time synchronization.

Care records are temporary. The app cannot verify a person's identity, determine whether medication was administered or decide whether another dose is safe. Do not use it as a clinical record or dosing tool.
