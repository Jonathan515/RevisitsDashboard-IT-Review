# Revisits Dashboard

**Performance reporting and daily operations for Cancel Save, Resale, and Revisits.**

[Live dashboard](https://cancelsaverenewal.online/) · [Features](#features) · [Build](#build) · [Data and access](#data-and-access) · [IT review guide](IT-REVIEW.md)

## Features

| Workspace | What you can do | Review the code |
| --- | --- | --- |
| **Operations Board** | Switch departments and see monthly Appointments Issued at a glance. | [Workspace selector](dist/workspace.html) · [Board metrics](dist/operations-board.js) |
| **Department dashboards** | Review trends and rep performance. Publish Excel or CSV reports with authorized access. | [Dashboard](dist/index.html) · [Report importer](dist/reporting-import.js) |
| **Manager View** | Compare completed months across teams and export an editable PowerPoint. | [Manager View](dist/manager.html) · [PowerPoint export](dist/manager-deck.js) |
| **Ren** | Ask reporting questions, compare departments, and draft huddle updates. | [Chat interface](dist/cosmo.js) · [Smart Search](dist/manager-smart-search.js) |
| **Operations Seasons** | Complete daily tasks, earn badges, and submit bonus missions for review. | [Seasons](dist/seasons.html) · [Mission submissions](dist/bonus-missions.js) |
| **Huddles** | Review team activity and prepare meeting notes. | [Department huddles](dist/departments.html) |

## Repository map

| Path | Contents |
| --- | --- |
| [`dist/`](dist/) | Frontend source and assets |
| [`worker/`](worker/) | Build script, Worker routes, and third-party preview styles |
| [`drizzle/`](drizzle/) | D1 schema migrations and migration journal |
| [`.openai/hosting.json`](.openai/hosting.json) | Existing Sites hosting configuration |

Production source commit `aaab2c2dac704d86a53bc871b4b5837b72483e39` is included in the Git history, along with earlier experiments and rollbacks. The review commits update this README.

## Build

From the repository root, use a current Node.js release:

```bash
node worker/build.mjs
node --check dist/server/index.js
```

The build packages the frontend assets and Worker into `dist/server/index.js`. That generated file is ignored by Git. A working hosted deployment requires the Sites gateway, its authentication context, and a Cloudflare D1 binding named `DB`. The build command alone does not provide a local login or an emulator.

The checked-in hosting manifest points to the existing production site. Create a separate project and D1 database for a staging deployment. Apply migrations in journal order to that database. Review `0007_reset_daily_quest_progress.sql` in particular. It records the prior one-time reset and recreates the two quest progress tables when applied.

## Data and access

- The site's hosting layer controls sign-in and supplies identity headers. Treat the trusted gateway and its handling of those headers as part of the deployment boundary. Review any alternate deployment for header spoofing before enabling access.
- D1 stores uploaded reports, territory snapshots, task state, and bonus mission submissions. Department scope comes from the selected route or query parameter. The dashboard uses browser storage for some state and report fallbacks.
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

Use the hosting environment to supply values. The frontend also loads pinned third-party packages on demand for Smart Search, PowerPoint export, and bonus mission rules. See their import URLs in the source paths above. Historical commits contain prototype integrations and assets that can differ from the current release.

## GitHub review workflow

Push the included Git history to a **private, company-owned** repository and grant reviewers access through your organization's normal process. Keep production deployment credentials in the hosting environment. Pushing this source to GitHub does not configure GitHub Actions or deploy the site.
