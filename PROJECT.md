# Project guide

## Repository description

A browser-based pet and shelter care demo that connects caregiver chat, animal profiles and daily tasks, flags possible repeats and keeps unresolved care visible across shifts.

Suggested topics include `animal-welfare`, `pet-care`, `hackathon`, `javascript`, `svg-animation` and `pdfjs`.

## How the demo works

| File                                  | Responsibility                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| `dist/index.html`                     | Application shell and script order                                                  |
| `dist/app.js`                         | Workspace records, chat import, task matching, confirmations and handover           |
| `dist/experience.js`                  | Guest entry, workspace selection, tours, preferences and animal picker              |
| `dist/intake.js`                      | Text extraction, manual review and conflicting profile fields                       |
| `dist/friends.js`                     | Original SVG characters, animation timing and interactions                          |
| `dist/app.css`, `dist/experience.css` | Responsive layouts, light and dark themes                                           |
| `tests/`                              | Standalone Node.js regression checks                                                |
| `server.mjs`                          | Guest access, input limits, domain actions, duplicate checks and atomic persistence |
| `dist/records.js`                     | Stable UUIDs, UTC time conversion and view projection                               |
| `dist/relay.js`                       | Save acknowledgments, draft retention, reload, undo and reset                       |
| `db/schema.ts`, `drizzle/`            | D1 schema and versioned migrations                                                  |

A medication report and matching completed task reference the same confirmation message UUID. The server checks other confirmations for that animal on the workspace day. A separate administration requires documented evidence. A missed dose stays open until follow-up, with its original outcome retained. A session can undo up to 25 changes per workspace, even after a refresh.

Use fictional data only. Guest workspaces are kept for 7 days after their creator last opened the app. Files clear on refresh. Demo speaker controls are simulations. The import preview cannot guarantee anonymization. See the [README](README.md) for database, privacy and deployment details.

## Manual checks

- Confirm that a single medication task completes from chat. Check that another attempt shows the previous source. Repeat in reverse order.
- Test two pending medication tasks for the same animal and make sure the app asks which one matches.
- Archive the last pet, open Archived and restore it.
- Pause and resume animation. Finish the tour, return from another tab and check Kiko and the visible animals again.
- Compare the sample intake PDF with the description example. Check that the saved age follows the selected source.

## Credits

The bundled PDF.js distribution includes its [license](dist/pdfjs-license.txt). Sample animal and account photos link to their sources on Unsplash.

[Cooper](https://unsplash.com/photos/Fl5EtN4Z-i8) · [Bella](https://unsplash.com/photos/PHRanJd3BBE) · [Mochi](https://unsplash.com/photos/p1dxTbriG6I) · [Max](https://unsplash.com/photos/Ni_z8l2ACWI) · [Scout](https://unsplash.com/photos/ycwymr_AKJw) · [Sample account](https://unsplash.com/photos/VIpzYdCJNgs)

The sample records and care scenarios are fictional. Third-party assets retain their respective terms.
