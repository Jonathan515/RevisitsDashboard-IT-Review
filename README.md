# Revisits Dashboard

**Performance reporting and daily operations for Cancel Save, Resale, and Revisits.**

[Live dashboard](https://cancelsaverenewal.online/) · [Features](#features) · [Build](#build) · [Data and access](#data-and-access) · [IT review guide](IT-REVIEW.md)

## December 18, 2026 · Changes since version 83

Managers can now compare all three teams on the same day, overlay prior trends and copy a huddle summary. The dashboard consolidates rep performance and updates chart interactions. Ren’s Quest adds a leaderboard, daily chests, a collection log and equipment that follows Ren into the chat launcher.

**For IT** · Start with [access and storage](IT-REVIEW.md) and [migration notes](IT-REVIEW.md#database-changes). The public demonstration is a separate project.

## Features

| Workspace | What you can do | Review the code |
| --- | --- | --- |
| **Operations Board** | Switch departments and see monthly Appointments Issued at a glance. | [Workspace selector](dist/workspace.html) · [Board metrics](dist/operations-board.js) |
| **Department dashboards** | Review trends and rep performance. Publish Excel or CSV reports with authorized access. | [Dashboard](dist/index.html) · [Report importer](dist/reporting-import.js) |
| **Manager View** | Compare completed months across teams and export an editable PowerPoint. | [Manager View](dist/manager.html) · [PowerPoint export](dist/manager-deck.js) |
| **Ren** | Ask reporting questions, compare departments, and draft huddle updates. | [Chat interface](dist/cosmo.js) · [Smart Search](dist/manager-smart-search.js) |
| **Ren’s Quest** | Complete tasks, open a daily chest, collect gear and submit bonus missions for review. | [Quest Hub](dist/seasons.html) · [Mission submissions](dist/bonus-missions.js) |
| **Command Center** | Review reporting gaps, compare trends and copy a team briefing. | [Overview](dist/departments.html) · [Comparisons](dist/departments.js) |
| **Collection log** | Inspect equipment and choose a collectible to pursue. | [Catalog](dist/treasures.js) · [Daily chest](worker/chest.mjs) |
| **Huddles** | Prepare department meeting notes. | [Huddle canvas](dist/huddle-canvas.js) |

## Repository map

| Path | Contents |
| --- | --- |
| [`dist/`](dist/) | Frontend source and assets |
| [`worker/`](worker/) | Build script, Worker routes, and third-party preview styles |
| [`drizzle/`](drizzle/) | D1 schema migrations and migration journal |
| [`.openai/hosting.json`](.openai/hosting.json) | Existing Sites hosting configuration |

This private review snapshot corresponds to Sites version **115**, source commit `784a275ed63f831bc2879e4e2245ada0b1741eec`. The browser upload carries the current files without the original Sites commit history.

## Build

From the repository root, use a current Node.js release.

```bash
node worker/build.mjs
node --check dist/server/index.js
node worker/chest.test.mjs
```

The build packages the frontend assets and Worker into `dist/server/index.js`. That generated file is ignored by Git. A working hosted deployment requires the Sites gateway, its authentication context, and a Cloudflare D1 binding named `DB`. The build command alone does not provide a local login or an emulator.

The checked-in hosting manifest points to the existing production site. Create a separate project and D1 database for a staging deployment. See the [database changes](IT-REVIEW.md#database-changes) before testing. Never replay historical resets against production.

## Data and access

- The site's hosting layer controls sign-in and supplies identity headers. Treat the trusted gateway and its handling of those headers as part of the deployment boundary. Review any alternate deployment for header spoofing before enabling access.
- D1 stores uploaded reports, territory snapshots, task state, chest rewards, and bonus mission submissions. Department scope comes from the selected route or query parameter. The dashboard uses browser storage for some state and report fallbacks.
- The configured data owner can publish shared reports and review bonus missions. Mission answers are stored in D1 and served as downloads to the submitter or reviewer. A review approval awards XP once per user, department, and report month.
- Ren's direct reporting answers use the database. Claude-assisted replies send the prompt, supplied aggregate reporting context, and a bounded recent conversation history to Anthropic. Browser-based Smart Search loads a Transformers.js model for local matching. Review these flows against company policy before approval.
- The package contains tracked source and example fixtures embedded in source. It contains no production database export, uploaded workbook, mission answer export, or hosting secret value. Keep this repository private because the source and history are for internal review.

## Runtime configuration

| Setting | Purpose |
| --- | --- |
| `DB` | D1 database binding |
| `SHARED_DATA_OWNER_EMAIL` | Authorized publisher and bonus mission reviewer |
| `ANTHROPIC_API_KEY` | Runtime secret for Claude-assisted Ren replies |
| `COSMO_CLAUDE_MODEL` | Claude model identifier |
| `SUPERVISOR_QUEST_DEMO_RESET` | Optional historical demo-reset configuration |

Use the hosting environment to supply values. The frontend also loads pinned third-party packages on demand for Smart Search, PowerPoint export, and bonus mission rules. See their import URLs in the source paths above.

## GitHub review workflow

Keep the repository private. Give authorized reviewers access through the company’s approved process. Compare each update against the last reviewed snapshot and review any changes made directly on GitHub before merging. Publishing files here does not update the running site or execute migrations.
