# IT review guide

## Current hosting

| Layer | Current setup |
| --- | --- |
| User-facing domain | https://cancelsaverenewal.online |
| Hosting | ChatGPT Sites. The platform address is https://cancel-save.abloompartridge16.chatgpt.site. |
| Application | The build packages HTML, CSS and JavaScript with a server-side Worker. |
| Database | Cloudflare D1, bound to the Worker as `DB` in [.openai/hosting.json](.openai/hosting.json). |
| Access | Sites controls access to the deployment. The Worker uses identity headers from the trusted hosting gateway. The configured data-owner account can publish shared reports and review bonus missions. |
| GitHub | This repo is a private source snapshot for review. It has no production deploy workflow. Production continues to run on Sites. |

The package represents the source for Sites version 83. The production source commit is `aaab2c2dac704d86a53bc871b4b5837b72483e39`. The hosting URLs were checked against the Sites project on December 9, 2026.

## Where information is stored

| Information | Location and handling |
| --- | --- |
| Shared department reports | D1 tables `shared_reporting` and `department_reporting`. The app parses uploaded Excel or CSV files and publishes normalized rows. |
| Territory reports | D1 tables `shared_territory` and `department_territory`. These hold imported snapshots. |
| Supervisor tasks and XP | D1 stores quest checkmarks and mission approvals. XP and badge levels are calculated from that recorded activity. |
| Bonus mission answers | D1 holds submission metadata, the uploaded file encoded as Base64, review status and feedback. File downloads are restricted to the submitter or configured reviewer. |
| Huddle working notes and UI state | Some working notes, report fallbacks and preferences are stored in the browser using local storage. This browser state is separate from shared D1 records. |
| Ren requests | Direct reporting answers use D1. Claude-assisted requests send the question, relevant aggregate report data and recent chat turns to Anthropic. Smart Search downloads a model and runs matching in the browser. |
| PowerPoint exports | The browser generates the file on demand from Manager View data. The user downloads the result. |
| Secrets | Runtime environment configuration in Sites. The repo documents configuration names and contains no runtime secret values or live database export. |

## Code entry points

- [Worker routes, authorization and D1 queries](worker/index.mjs)
- [Verified build command and runtime settings](README.md#build)
- [Database migration journal](drizzle/meta/_journal.json)
- [Reporting import](dist/reporting-import.js)
- [Mission submission and review interface](dist/bonus-missions.js)
- [Ren client](dist/cosmo.js) and [Smart Search integration](dist/manager-smart-search.js)
- [PowerPoint export integration](dist/manager-deck.js)
- [Third-party huddle canvas notices](dist/huddle-canvas-notices.txt) and [RanjUI license](worker/ranjui/LICENSE)

For a test deployment, use a separate Sites project and database. The included hosting manifest identifies production, and the migration history includes a one-time quest reset.
