# Architecture and data plan

WebOps Nexus separates user requests from scheduled monitoring. The Next.js App Router serves React views, a cookie-authenticated JSON API and a public status route. The worker and manual checks call the same Node.js probe and incident engine. PostgreSQL is authoritative. Prisma migrations are versioned with the application.

```mermaid
flowchart LR
  U[Operator] --> N[Next.js on Vercel]
  P[Visitor] --> S[Public status projection]
  N --> A[Session and ownership checks]
  A --> D[(PostgreSQL)]
  S --> D
  A --> M[Monitor]
  W[Persistent Node worker] --> M
  W --> D
  M --> G[URL and DNS guard]
  G --> H[Authorized public HTTP or HTTPS site]
  M --> R[Domain registry]
  M --> D
  W --> E[SMTP]
  A --> I[Optional AI service]
```

## Data boundaries

Each user owns websites, notifications, maintenance periods through websites, and branded status pages. Projects group sites by label. A check belongs to one site and records the outcome of one request. An incident has a typed cause and an ordered history. Session tokens are kept as digests. Activity records document mutations. Administrative permissions cover account access. Public status pages expose only the selected names, aggregate health, incident summaries and maintenance dates. Demo records are explicitly identified and never scheduled for network traffic.

## Delivery order

1. Provision PostgreSQL, migrate the schema, implement sessions and account permissions.
2. Implement network policy, scheduled leases, request measurements and persistence.
3. Derive trends and reports from stored observations. Reconcile incidents, alerts and maintenance.
4. Add the operator workspace, public views, alerts, assistant and exports.
5. Exercise authorization, monitoring transitions, navigation and responsive behavior. Document operation and limitations.

## Measurement definitions

The worker polls every three seconds after the previous batch and claims up to eight due sites. A conditional update reserves each site for 60 seconds. The transaction checks the same token before storing a measurement. Pausing, deleting or reconfiguring a site invalidates an outstanding claim. A crashed worker leaves a claim that can expire. The next due time is the completion time plus the configured interval.

A bounded DNS lookup checks every result. A validated connection pins one IP while preserving the original hostname for HTTP and TLS. The request uses a new connection, no authentication or cookies, a single GET and an eight-second transport deadline. A redirect response is a measurement of the requested endpoint. No redirect target is fetched.

| Indicator | Calculation |
| --- | --- |
| Availability | 200–399 counts as available. A slower than configured available response is degraded. Other statuses or transport failures count as offline. |
| Response | Milliseconds from starting resolution to receiving response headers. Averages include observed timings and exclude absent timings. |
| Document load | Total elapsed time through the initial response body, capped at 2 MiB. Larger responses retain time to headers and omit load duration. |
| Uptime | 100 × successful and degraded checks divided by all recorded checks. This is sample-weighted. A gap with no samples is unknown. |
| Infrastructure health | 100 × (online + 0.5 × degraded) divided by enabled sites with a measured state. Round to an integer. |
| Performance | Rounded maximum of zero and 100 minus mean response milliseconds divided by 30 minus 50 times the failed fraction. Requires timed observations. |
| Security risk | Add 45 for HTTP, 6 per missing header and 19 for known TLS expiry within 14 days. Cap at 100. Missing responses have no score. The configurable expiry alert threshold is independent. |
| Trends | SQL groups counts and timing sums into 96 equal bins per period. Unobserved bins remain gaps. A comparison uses the previous interval of equal duration. |
| History bars | Two adjacent bins per bar. Failure takes precedence over degradation. Empty bars indicate missing measurements. |

These scores are transparent product heuristics. They do not establish compliance. The total-sites sparkline counts creation dates of remaining sites over 45 days. The incident sparkline counts issues that overlapped each interval. Infrastructure health and active incident counts always describe the most recent states.

## Operational semantics

An incident is unique by site and cause while active. Causes include outage, response degradation, upcoming certificate or domain expiration, plaintext HTTP and missing Content Security Policy. A successful subsequent check clears causes it disproves. A failed connection cannot establish that a previous header or latency problem has cleared. Detailed security recommendations also check HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy and Permissions-Policy.

The alert row doubles as the email outbox. A verified user must opt in. The worker reserves queued rows, tries SMTP and records sent or failed state. Failed attempts are delayed five minutes, up to five attempts. A crash after SMTP acceptance can cause a duplicate. The in-app alert is available independently of delivery. The dashboard shows the latest 100 alerts, 50 audit entries and 12 raw checks per site.

Only explicit assistant requests can call the AI provider. Inputs include the question, site names, availability, response summaries, incident counts, HTTP outcome and header counts for at most 15 individual sites. Local rules remain available on provider failure. The assistant has no tool execution or configuration privileges.

## Security references

The password derivation settings use Node scrypt with N=131072, r=8, p=1, a random 16-byte salt and a timing-safe comparison. See the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). The monitor combines input restrictions, DNS validation, address pinning and disabled redirect following. See the [OWASP SSRF prevention guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html). Deployment should enforce independent network egress restrictions.
