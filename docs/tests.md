# Verification and test plan

## Recorded run

On 24 December 2026 the local Windows environment used Node 24.15.0, npm 11.12.1, embedded PostgreSQL, Prisma 7.10.1, Next.js 16.5.3 and Chrome through Playwright. Test outcomes refer to this machine and configuration.

| Command | Observed result |
| --- | --- |
| `npm test` | 23 passing core tests, zero failures or skips |
| `npm run test:db` | 8 passing database subtests plus the parent suite, 9 reported by Node |
| `npm run test:browser` | All five grouped workflows passed against the compiled local server, with no uncaught page errors |
| `npm run typecheck` and `npm run lint` | Completed without reported errors or warnings |
| `npm run build` | Prisma generation, optimized compilation, TypeScript, page generation and trace collection completed |
| `npm audit` | Reported zero known vulnerabilities at the time checked, after dependency updates |

The HTTP test used a real local Node server and a transport-level pinned address to exercise request handling. Separate tests confirmed the application-facing guard rejects loopback. Database state transitions use synthetic inputs on purpose. The browser ran the isolated demo and created a new empty account. None of these results describes the availability of any public domain.

## Reproduction

Run [local installation](../README.md) in a disposable workspace. The browser suite requires Chrome and a running local server. The database suite asserts the database address is 127.0.0.1 and deletes only its newly created accounts in teardown. The browser test signs up with a random address ending in example.invalid. It does not deliver email or contact an AI service. Test records are separate from user workspaces.

## Case matrix

Each row defines an action and observable acceptance criterion. Automated cases are implemented in [core.test.ts](../tests/core.test.ts), [integration.db.ts](../tests/integration.db.ts) and [browser.mjs](../tests/browser.mjs). Rows marked deployment require external setup and are unexecuted.

| ID | Area | Setup and action | Expected result | Suite |
| --- | --- | --- | --- | --- |
| T01 | Authentication | Hash the same password twice and verify both correct and changed input | Unique salts, correct password accepted, changed password rejected | Core |
| T02 | URL policy | Supply a mixed-case HTTPS hostname with port 443 | Canonical hostname and standard port | Core |
| T03 | URL policy | Try unsupported schemes, credentials, queries and non-standard ports | All rejected | Core |
| T04 | Destination | Try local, integer-loopback, IPv6 literal and internal hosts | Rejected before HTTP | Core |
| T05 | Destination | Classify private, link-local, multicast, reserved and mapped addresses | Deny unsafe ranges and accept ordinary global examples | Core |
| T06 | HTTP | Request the isolated server with a pinned transport peer | Correct Host, 200, timing and CSP header detected | Core |
| T07 | Redirects | Respond with 302 and a Location | Store 302 without requesting Location | Core |
| T08 | Size limit | Stream more than 2 MiB | Preserve headers and leave complete-document time empty | Core |
| T09 | Threshold | Set response equal to threshold, then exceed it | Online then degraded | Core |
| T10 | Availability | Classify 503 and missing HTTP code | Both offline | Core |
| T11 | Expiry | Use TLS and domain dates 12 days ahead with lead times 30 and 5 | Both warnings, then none | Core |
| T12 | Unknown evidence | Summarize zero samples and score an unobserved transport | Uptime and risk are null | Core |
| T13 | Analytics | Combine unequal buckets and omit one timing | Weighted uptime, valid timing mean, gaps retained | Core |
| T14 | Health | Mix paused, pending, online and degraded websites | Only the latter two contribute, yielding 75 | Core |
| T15 | Reports | Supply reversed and excessive date spans | Reject both ranges | Core |
| T16 | Ownership | Second account attempts removal, publication and an administrator action | No cross-account mutation or publication | Database |
| T17 | Incident deduplication | Save two failures under the same cause | One active incident and one alert | Database |
| T18 | Timeline | Investigate an outage then submit a successful observation | Resolved with three ordered events | Database |
| T19 | Performance | Record slow then normal response | Degradation opens and resolves | Database |
| T20 | Maintenance | Submit a 500 during a window | Measurement counted, no new incident | Database |
| T21 | Administration | Suspend and promote another user, then attempt self-change | Sessions revoked, role persisted, self-change denied | Database |
| T22 | Email | Enable mail for an unconfirmed account and try a wrong code | Both operations rejected | Database |
| T23 | Deletion | Remove a test site with check history | No orphan checks | Database |
| T24 | Dashboard | Change time range, filter chart, toggle series, sidebar and theme | Controls update and navigation remains usable | Browser |
| T25 | Search | Use Ctrl+K, search for Linear and press Enter | Matching website detail opens | Browser |
| T26 | Website | Pause, resume, rename and filter by new name | Correct action state and one matching record | Browser |
| T27 | Navigation | Open uptime, performance, security and incident pages | Corresponding data panels render | Browser |
| T28 | Incident workflow | Add a private note and move a ticket to investigating | Dialog saves and closes | Browser |
| T29 | Maintenance | Create a future window, then cancel it | Upcoming list becomes empty | Browser |
| T30 | Assistant | Ask for a summary in the sample workspace | Rule-based source is explicit | Browser |
| T31 | Exports | Apply custom dates and download both formats | Non-empty file, PDF signature and demo-labeled CSV | Browser |
| T32 | Public privacy | Publish one service and open in a fresh browser context | Selected name visible, unselected site, note and account email absent | Browser |
| T33 | Publication | Delete the published page and repeat GET | Anonymous response is 404 | Browser |
| T34 | Alerts | Mark all read, then select unread only | Empty state appears | Browser |
| T35 | Mobile | Switch to 390px, use drawer and register a new user | No document overflow and no sample sites in the new account | Browser |
| T36 | SSRF | Attempt to add a loopback URL as a signed-in user | Validation blocks creation | Browser |
| T37 | Sessions | Sign out, then sign in with the created credentials | Auth form appears, private empty workspace restored | Browser |
| T38 | Live DNS and HTTPS | Use an authorized test domain, prove ownership, inspect TLS, remove proof and await renewal | Correct verified dates, then pending ownership status | Deployment |
| T39 | Scheduler | Close browser, observe multiple intervals and deliberately fail then recover a controlled endpoint | New checks, one incident per cause and recovery timeline | Deployment |
| T40 | Providers | Verify a real mailbox, opt in and request an AI analysis with a configured key | Provider acceptance, confirmation, labeled generated advice | Deployment |
| T41 | Operational readiness | Exercise load, restore a backup and test an actual worker failover | Measured capacity, successful restoration and lease recovery | Deployment |

## Limits of the run

No external production deployment, external HTTPS monitoring, public DNS ownership proof, registry result, SMTP delivery or live AI answer was verified. No formal penetration, multi-region, load, disaster recovery or accessibility audit was conducted. The browser test verifies file creation and signatures, not every possible data or font layout.
