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

Sites version **115** · December 18, 2026 · Source `784a275ed63f831bc2879e4e2245ada0b1741eec`. This snapshot covers the main dashboard only.

## Where information is stored

| Information | Location and handling |
| --- | --- |
| Shared department reports | D1 tables `shared_reporting` and `department_reporting`. The app parses uploaded Excel or CSV files and publishes normalized rows. |
| Territory reports | D1 tables `shared_territory` and `department_territory`. These hold imported snapshots. |
| Supervisor tasks and XP | D1 stores quest checkmarks and mission approvals. XP and badge levels are calculated from that recorded activity. |
| Chest rewards | D1 records the account ID, day and item. One daily claim per account across departments. The Worker also reads archived chest tables to preserve collectibles. |
| Leaderboard | The Worker calculates department rankings from recorded activity and returns aliases, points, level and rank. Aliases are pseudonyms. D1 retains account identifiers. |
| Ren customization | The browser stores preferences and collection targets. These can differ across devices even when the account owns the same items. |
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

- [Daily reward logic](worker/chest.mjs) and [regression tests](worker/chest.test.mjs)
- [Command Center](dist/departments.js) and [bundled Mosaic code and license](dist/mosaic-core.js)

## Database changes

**Review only.** GitHub uploads do not execute SQL. For a clean staging test use a separate project and empty D1 database, then follow all 15 journal entries in order. Never replay this sequence on the live database.

| Migration | Review focus |
| --- | --- |
| 0010 | Historical local login tables. Current sign-in uses ChatGPT. The Worker retires local login routes. Confirm retention of any legacy records with the hosting administrator. |
| 0011 | Deletes specific December 15 Cancel Save task records by timestamp. |
| 0012 | Adds daily chest claims keyed by user and day. |
| 0013 | Archives quest and chest tables by renaming them and creates fresh active tables. |
| 0014 | Archives and reopens the chest table. The Worker references both historical chest tables. |

Earlier reset scripts, including 0007, also change progress tables. Review retention and backup requirements before any database work.

## Acceptance checks

1. Run the [build and chest tests](README.md#build) with Node.js. The tests use simulated identities.
2. In isolated staging, verify ChatGPT sign-in, data-owner permissions, department selection and mission file access with separate test accounts.
3. Compare team totals with known sample reports. Check how missing periods affect the Command Center and copied summaries.
4. Confirm that switching departments cannot grant a second chest on the same day. Check the collection after signing back in.
5. Review Anthropic data sharing, local browser data on shared computers and retention of archived records before approval.
