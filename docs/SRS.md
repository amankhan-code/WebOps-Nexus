# Software requirements specification

**WebOps Nexus 1.0** · Software engineering project

## Problem

A small team responsible for several sites can discover a broken API from customer complaints, search separately for its certificate expiry and reconstruct the sequence of events from messages. That process delays triage and obscures whether a recent change improved reliability. The team needs comparable observations, a record of interventions and a controlled way to communicate availability.

## Objectives

- Show each operator the current state of their sites and the evidence behind the state.
- Detect availability, response and transport issues without privileged access to an origin.
- Give an owner a single incident timeline, notification preferences and exportable history.
- Publish only chosen service names and health information.
- Keep observed facts distinct from suggested causes and simulated examples.

## Users and scope

A visitor can read the landing page and published status pages. A registered operator manages a personal collection of sites. Projects are grouping labels. Administrators can grant or suspend account access. The scheduler independently processes eligible sites. A visitor in local preview can work with an isolated set of simulated records. Shared organization membership, billing, infrastructure changes, browser rendering traces, authenticated endpoint checks and active vulnerability discovery lie outside this release.

## Functional requirements

| ID | Required behavior | Acceptance evidence |
| --- | --- | --- |
| FR01 | Register, authenticate, change password and revoke sessions. Keep custom names and notification settings. | A new account opens with zero sites. A revoked cookie loses access. |
| FR02 | Scope reads and writes to the owner. Restrict role and suspension operations to administrators. | A second user cannot remove the first user's site. Suspending an account deletes sessions. |
| FR03 | Display totals, health, comparison metrics, recent incidents, and time and site filters. | A change of period reruns the query. Empty data produces a dash. |
| FR04 | Create, rename, group, pause, resume and remove up to 50 monitors per workspace. | Edits persist. Removing a site removes its checks. URL changes require a new monitor so histories remain separate. |
| FR05 | Require explicit permission and deployed DNS proof. Restrict HTTP requests to public destinations. | A loopback URL fails. Pending sites cannot be scheduled. |
| FR06 | Run checks every 1, 5, 15, 30 or 60 minutes, with on-demand checks. | Each completed attempt records a timestamp, state and available timings, code and error. |
| FR07 | Derive sampled uptime, mean response, initial document load and a performance indicator. | Period totals match the underlying counts. Sites above their threshold show degradation. |
| FR08 | Capture valid TLS expiry, transport, header presence and supported registry expiry. | Show missing evidence as unknown. Warn according to the configured lead time. |
| FR09 | Open one incident per active cause per site. Classify, investigate, annotate, resolve and reopen incidents. | Repetition creates no duplicate. Recovery appends a dated event. |
| FR10 | Schedule and cancel maintenance. | Suppress new incidents and alerts during the window and keep checks for reporting. |
| FR11 | Provide in-app notifications and optional email delivery. | Read state survives reload. Delivery requires SMTP, a confirmed address and opt-in. |
| FR12 | Answer scoped operations questions using measured aggregates and provide a labeled local fallback. | Separate facts, sample observations, generated suggestions and rule-based advice. |
| FR13 | Compare 24 hours, 7 days, 30 days and a custom UTC range up to 31 calendar days. | PDF and CSV contain the selected window, the previous equal interval and incident data. |
| FR14 | Create, edit, publish, unpublish and delete a branded status page. | An anonymous visitor sees selected services, sampled uptime, public incident titles and maintenance. Draft and deleted URLs return 404. |
| FR15 | Show account activity and administrator controls. | Record account, monitor, incident, page and access changes. Logs omit password material. |
| FR16 | Support keyboard search, collapsed navigation, theme choice, small screens and loading, empty and failure states. | A phone can navigate, register and sign in. Ctrl+K opens search. |

## Non-functional requirements and constraints

| ID | Constraint | Verification approach |
| --- | --- | --- |
| NF01 | Keep credentials and tokens server-side except the opaque HttpOnly cookie. Compare request origins for mutations. | Inspect responses, cookie flags and cross-origin rejection. |
| NF02 | Resolve addresses before each connection. Reject unsafe resolutions, pin the selected peer and avoid redirect chaining. | Run URL, address, local transport and redirect tests. Use a restrictive production egress policy. |
| NF03 | Bound DNS lookup to 3 seconds, HTTP transport to 8 seconds and document measurement to 2 MiB. | Inspect request deadlines and test a large local response. |
| NF04 | Survive worker restarts and prevent stale writes. | Reclaim a lease after 60 seconds. Require the same token before committing a result. |
| NF05 | Update visible dashboards every 20 seconds. | Observe workspace requests while the tab is visible. Interval scheduling is best effort, subject to network and queue time. |
| NF06 | Preserve a reproducible installation and relational integrity. | Install from the npm lockfile and apply SQL migrations. Run database assertions and a production build. |
| NF07 | Use text with state colors, keyboard-accessible dialogs, motion preferences and an accessible small-screen menu. | Check keyboard navigation and desktop and mobile layouts. A formal accessibility audit is pending. |
| NF08 | Limit secrets, personal data and retention. | Verify public pages exclude email and notes. Expire sessions in seven days and retain checks for 100 days. |

## Main scenarios

**Onboard an endpoint.** An authenticated owner enters a website name, full URL, project, interval and threshold. Validation rejects credentials, non-public destinations and unsupported schemes. The deployed owner proves domain control and keeps the record available. The worker obtains a lease and saves the first measurement. The operator can then open detail history.

**Handle an outage.** A failed attempt opens a critical incident. The owner reads the alert, chooses Investigating and adds a private note. Later recovery ends the incident automatically. A public visitor sees the active title while the incident is open. A report retains the time interval after resolution.

**Publish availability.** The owner selects a title, unique slug, brand color and services, then explicitly publishes. Visitors access the link without an account. Unpublishing, deleting or disabling the owner withdraws the page.

## Release criteria

Run the core, database and browser suites, static checks and production build. Before exposing a deployment, also test an authorized HTTPS target with DNS proof, validate the worker from its actual egress network, verify mail and optional AI settings, test backup restoration, establish a load budget and review security. See [test evidence](tests.md) for what was actually exercised.
