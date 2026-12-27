# Changelog

## 1.2.0 – 27 December 2026

**Care at a glance**

- Animal profiles have four sections: Overview, Medical, Routine and Documents. Overview shows vet visits, vaccine dates, cleaning, follow-ups, the past 7 days and Kiko's summary. After saving something, the same section stays open.
- The past 7 days show each kind of care as logged, not logged, missed or not confirmed. Tap a day to see who did what. A day without records says so.
- Vet visits can be marked routine, urgent or emergency, also after saving.
- Follow-ups can be marked as done. Until then, a follow-up or vaccine whose date has passed shows under Needs attention.
- The care report PDF has the same overview, past 7 days and summary.

**Home, animals and planner**

- Home starts with what needs attention, then Kiko's daily brief, what is coming up today and each pet's progress.
- Animals show today's progress and one status. A new filter shows those that need attention. Shelters with more than 12 animals open as a compact list.
- The planner opens on an overview: totals, what needs attention, then care by type, species and animal, for everyone or only you.
- One planner report PDF covers every animal.
- A picture background can be chosen for each animal, from six soft colours. It shows behind the character and as a ring around a photo.
- Animals can be sorted by name, arrival, length of stay or leaving date.
- The planner overview filters by caregiver, animal, time and status, and groups by care, animal, caregiver or time.
- Every demo starts with a fictional past week, so profiles and reports are complete.

**Team, chat and windows**

- Team shows today's totals, each person's progress, who has which access and the last handover. People can be searched and filtered.
- Each person has a page with their animals, tasks left, what they logged and their handovers.
- Chat shows what each message saved, and separates messages by date.
- Chat has search, filters for saved care and messages that need review, and a button for older messages.
- The message box stays in view. Suggestions above it fill in care that is due, and are never sent by themselves. Alerts and other actions fold away.
- The title and close button of every window stay in view. Clicking beside a window closes it, and unsaved text is asked about first.
- Fixed: the "Mark as done" button on a cleaning card that is due today was hard to read.

Statuses and summaries come from the saved records with fixed rules, not from the AI. Existing workspaces keep all their records.

**Fixes after two test reports**

- When you describe a pet to Kiko, the dates of its vaccines are no longer missed. If a date is not in your text, Kiko says what is missing before you save.
- A message you are typing in chat stays when a new one arrives. Kiko reads messages one at a time, in order, so a quick second message no longer loses the first.
- Medicine that waits for confirmation is no longer also shown as not logged.
- Vaccines and follow-ups whose date has passed count as alerts, and Kiko's daily brief names them.
- Care logged inside a profile goes back to the same section.
- The past 7 days count one cleaning once, and earlier cleaning dates are kept.
- A follow-up that is done stays done, and the PDF shows it.
- Planner drops a filter for someone who was removed. Escape and the close button ask before discarding text. "Leaving this week" leaves out passed dates.
- A person's page counts care marked on cards, and never the work of someone else with the same name.
- If you refresh while Kiko is reading a message, Kiko reads it once the page is back.
- An empty required field is never hidden behind the window's heading, and Kiko says when the name is missing before you save.
- Before you invite people to your own workspace, FaunaRelay asks for your name, so nobody sees messages from "You". Your earlier messages show the new name too.
- The handover says when nothing is left or logged, instead of showing empty headings, and no longer adds "Only Max confirmed" when all 12 dogs are fed.
- Small wording fixes: "1 of 5 planned tasks is logged", "Beagle", "3 years", and clearer answers from Kiko when no meal is logged.

## 1.1.2 – 26 December 2026

- When one message gives news and asks what someone did, Kiko now answers only the question, for the right person, animals and day.
- The Planner table always shows every vaccine due that day.
- Chat import reads day and month in one consistent order and asks when it is unclear. It accepts impossible dates without using them, and says when a chat is too long instead of cutting it.
- A handover note now keeps open group feeding questions, possible repeat meals and passed leaving dates under Needs checking.
- The sitter demo opens directly from the pet setup screen, and only the sitter hands over there.
- It is easier to see when Kiko is reading a message.
- The chat box keeps the keyboard and what you type while a message is saved.
- Writing "I did not feed Luna" opens her meal again, if you were the one who logged it.
- Kiko asks which animal is meant when nobody has that name, matches Hindi meal words to the planned meal, and never claims to have saved something it did not.
- When every meal is done, Kiko warns about a repeat instead of adding a meal.
- Kiko never acts on an earlier message again. "Remind James…" always goes to James, and care for tomorrow or yesterday is never added to today.
- A meal is logged even when the same message also talks about medicine. Uncertain medicine in Hindi waits for a person.
- Questions about medicine, commands such as "mark all medicine as given" and "nobody gave it" no longer raise a medicine alert.
- A denied meal opens again even in a mixed message, and "I fed Bella" never fills a dinner that is still hours away.
- When it is unclear which animal is ill, Kiko asks, and naming the animal then raises the alert.
- Typed chat text stays when you visit another screen, and removing a photo keeps the sample documents.
- After an invite link is turned off, a new one is made only when you ask for it.
- The invite window shows people as soon as they join.
- Remove photo works in the profile form.
- The site cannot be shown inside another website.
- Kiko says when a PDF was too long to read in full.
- Opening the app renews the full 7 days, at most once an hour.
- Organised the code into frontend, backend, shared, database, tests and tools. Nothing changes for people using the app.

## 1.1.1 – 26 December 2026

- Fixed 14 problems, including rejoining under the same name, shortened safety warnings, and dates such as "24th" or "30 Feb".
- The version now shows at the bottom of Settings.

## 1.1.0 – 26 December 2026

- Shared workspaces with invite links, QR codes and live updates.
- Kiko reads chat messages with Google Gemini, with Cloudflare Workers AI as the backup.
- Care cards for meals, medicine, vaccines, cleaning and walks.
- Access types, and when each person was last active.
- Handover notes, and answers about who did what.
- A 7-day table in Planner, and care cards as a PDF.

## 1.0.1

- The first complete version: family, sitter and shelter demos, planner, chat, medicine checks, alerts, handover and saved guest workspaces.
