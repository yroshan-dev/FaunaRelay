# Features and rules

## Shared workspaces

1. Open a workspace and choose **Chat → Invite**. Share the link or show the QR code.
2. The other person enters a name or picks an unused caregiver. No account is needed.
3. Messages, tasks, profiles and alerts reach every connected device within a few seconds, or about 12 seconds when the chat has been quiet.

Each person acts only as themselves, and the server enforces it. The owner can remove people, turn off the link or reset the workspace. Turning off the link also turns off its QR code.

## Access

People who join start with **limited access**. They can view records, chat, ask Kiko, download care cards, log planned meals and walks, and mark cleaning as done. They cannot add or edit animals, care cards, medical records or tasks, import chats, or close alerts.

What they write in chat still reaches the records through Kiko. Finished care is logged, new animals and health details become drafts for the owner, and medicine stays unconfirmed until the owner or someone with full access confirms it.

The owner taps **Access** beside a name to change the type:

| Workspace | Invites and removes people | Full access | Limited access     |
| --------- | -------------------------- | ----------- | ------------------ |
| Family    | Owner                      | Family      | Sitter or guest    |
| Shelter   | Head                       | Employee    | Trainer, Temporary |

The rules are in `limitedChange` in `backend/changes.js` and tested in `tests/backend/access.mjs`.

## Care cards

Each animal has cards for meals, medicine, vaccines, cleaning and walks. The server turns them into planner tasks every day. Overdue cleaning shows a notice for up to 2 days, then a warning in Alerts. A daily job warns after 1 missed day. Kiko never works out a vaccine date.

Shelter animals can be saved without a name. They are called by colour, breed, sex and kind, with a number when several match.

## Medicine

- The AI never marks medicine as given.
- An unclear report stays unconfirmed until a different person checks it. If nobody else can confirm medicine, the owner can check their own report and must record how.
- A possible repeat dose is stopped, with who logged it and when. A separate dose can be recorded only with a reason and a confirmation that it was checked.
- A missed dose stays open until someone follows up.

## Animal profiles

Every animal uses the same layout: photo and facts, four sections, then the actions.

| Section   | Holds                                                                        |
| --------- | ---------------------------------------------------------------------------- |
| Overview  | Open alerts, allergies, Kiko's summary, care at a glance, past 7 days, notes |
| Medical   | Vaccines, medical history with visit types, Kiko's care guide                |
| Routine   | Meals, medicine, cleaning and walks, today's tasks                           |
| Documents | Uploaded files and the care report PDF                                       |

**Picture background** in the animal's form offers None and six colours. It shows behind the character and as a ring around a photo, and is not used in the PDFs.

Rules for what it says:

- The animal's own records decide what is shown, not its species. Nothing is shown for a vaccine that was never recorded.
- Care nobody logged is **Not logged**. **Missed** appears only when a person recorded a missed dose.
- A day without saved records says so. It is never filled in.
- A status always has words, never only a colour, and the app never calls an animal healthy.
- Kiko's summary and daily brief are written from the records with fixed rules. No AI is asked.
- A follow-up stays open until a person marks it as done. After its date it shows under Needs attention.

All screens and PDFs read the same functions in `frontend/scripts/overview.js`. New demos start with fictional past days, and never from before an animal arrived. Other workspaces show only their own history.

## Planner

**Overview** shows today's totals, what needs attention, then care by type, species and animal. It filters by caregiver, animal, time and status, and groups by care, animal, caregiver or time. The report PDF has one short entry for each animal. **List** shows today's tasks. **Table** shows meals, medicine, cleaning and vaccines for each animal, for today and the next 6 days. The table stores nothing of its own, so logged care appears there at once.

## Team and chat

**Team** counts the tasks planned for each person, whoever logged them. A person's page also shows what they logged themselves. Access and presence filters appear once a workspace is shared.

**Chat** search looks through every kept message. **Care saved** shows messages that saved finished care. **Needs review** shows messages with open medicine, health alerts, repeat meals or drafts. The newest 40 messages are shown first. Suggestions above the message box only fill it in, and never suggest medicine.

## Handing over

**Finish my visit**, **Finish my shift** and **Hand over** post a note with what the person did, what is still open and what needs checking. They see the note before it is posted. It records the time of the handover, not the hours worked.

Kiko answers questions such as "What did the sitter do today?" from the saved records. The model may only point to a person and a date, so it cannot invent finished work.

## Care report PDF

An animal's profile, the sitter brief and the shift handover can download care cards as a PDF. It is made on the device and nothing is uploaded.
