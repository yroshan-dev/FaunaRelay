# Project guide

## Repository description

A browser-based pet and shelter care demo that connects caregiver chat, animal profiles and daily tasks, flags possible repeats and keeps unresolved care visible across shifts.

Suggested topics include `animal-welfare`, `pet-care`, `hackathon`, `javascript`, `svg-animation` and `pdfjs`.

## How the demo works

| File | Responsibility |
| --- | --- |
| `dist/index.html` | Application shell and script order |
| `dist/app.js` | Workspace records, chat import, task matching, confirmations and handover |
| `dist/experience.js` | Guest entry, workspace selection, tours, preferences and animal picker |
| `dist/intake.js` | Text extraction, manual review and conflicting profile fields |
| `dist/friends.js` | Original SVG characters, animation timing and interactions |
| `dist/app.css`, `dist/experience.css` | Responsive layouts, light and dark themes |
| `tests/` | Standalone Node.js regression checks |

A chat message has a position in its workspace's message list. A confirmed medication task references the same entry as the confirmation. The repeat check compares those references for the animal. This is a conservative prototype rule. It can flag distinct medications and miss descriptions it does not recognize.

A missed dose stays open until a follow-up is recorded. Follow-up preserves the missed outcome. Undo history belongs to the active workspace and lasts until reload.

## Data and security

Guest records use session storage with a 24-hour expiry. Uploaded files use temporary browser object URLs and clear on reload. Theme, motion and tour preferences can outlast the tab. The import preview is a convenience and does not guarantee anonymization.

Before handling real records, implement authenticated membership, server-side workspace isolation, expiring sitter access, durable record IDs, transactional duplicate checks, audit history, private file storage and deletion controls. Review imported text and document handling before adding model access. Keep credentials on the server. These items are future work.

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
