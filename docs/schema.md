# Database and API reference

The authoritative [Prisma schema](../prisma/schema.prisma) defines every column, default, relation and model index. The [initial PostgreSQL migration](../prisma/migrations/20261224000000_init/migration.sql) and [email and incident migration](../prisma/migrations/20261224010000_email_and_incident_guards/migration.sql) are executable DDL. Both are required. Store dates in UTC and display local time in the operator UI.

| Relation | Identity and ownership | Main fields and invariants |
| --- | --- | --- |
| User | String ID, unique lowercase email | Salted password, display name, USER or ADMIN, disabled and demo flags, expiry lead days, email verification digest and opt-in |
| Session | Opaque token digest, user FK | Absolute expiry after seven days, indexes on user and expiry |
| Site | ID, user FK, unique user and URL | Name, URL, project, interval seconds, threshold milliseconds, permission challenge, enabled and verified flags, due time, lease token, latest transport and registration metadata |
| Check | Auto-increment bigint, site FK | Index on site and time, nullable status code, response and complete-document times, outcome, safe failure reason |
| Incident | ID, site FK | Severity, kind, title, stage, start and optional end. A partial unique index covers active site and kind pairs. |
| Event | ID, incident FK | Ordered time and private message |
| Maintenance | ID, site FK | Title, inclusive start and exclusive end |
| Alert | ID, user FK | Optional historical site identifier, severity, read flag, delivery state, attempts and retry time |
| Audit | ID, user FK | Timestamp and activity description |
| StatusPage | ID, user FK, globally unique slug | Title, hex color, published flag |
| _SiteToStatusPage | Prisma's implicit join table | Unique membership for a site and page. Enforce account ownership before connecting. |
| RateLimit | Digest key | Atomic counter with reset timestamp, no raw email or client address |

Deleting a user cascades through user-owned records. Removing a website also removes checks, incidents, their events, maintenance and page membership. Prior account-level alerts and activity remain. Disabling a user revokes sessions and excludes the account from scheduling and publication.

## HTTP API

JSON posts require the configured origin and a JSON content type. The session cookie is read server-side. The client never selects the acting user. Except for login, registration and local demo creation, operations require a current enabled account. Error bodies carry a readable `error` string. Invalid data, missing authentication, authorization failure, missing records, conflict and throttling use 400, 401, 403, 404, 409 and 429 respectively. The local preview can return an anonymous bootstrap marker without protected data.

| Method and path | Input and behavior |
| --- | --- |
| GET /api/workspace | Query `days` or epoch-millisecond `start` and `end`. Returns scoped website histories, rollups, incidents, alerts, pages, settings and activity. Administrators receive a restricted member list. |
| POST /api/register | name, email, password of 10–128 characters. Creates a USER and starts a session. |
| POST /api/login, /api/logout | Login accepts email and password. Logout uses the active cookie. |
| POST /api/demo | Local preview only. Starts an isolated sample session. |
| POST /api/site | Optional id, name, url, project, interval, threshold, authorized. URL is immutable after creation. |
| POST /api/check, /api/verify, /api/toggle, /api/remove | Site id for one authorized action |
| POST /api/incident | Incident id, stage and optional text in the note field |
| POST /api/schedule, /api/cancel | Schedule with site id, title and ISO start and end. Cancel with maintenance id. |
| POST /api/read | Optional alert id. Without one, mark all of the owner's alerts read. |
| POST /api/page, /api/delete-page | Save optional id, title, slug, color, sites array and published flag. Delete by page id. |
| POST /api/profile, /api/password | Save name, emailAlerts and expiryDays. Change a password with old and password. |
| POST /api/email-code, /api/email-confirm | Request a verification code or submit the code within 15 minutes. |
| POST /api/ask | Question, optional site id and days. Returns facts, an answer and the source label. |
| POST /api/admin | Administrator only. Target account id, role and disabled flag. No self-change. |
| GET /status/{slug} | Public HTML for published services only |

Report downloads are assembled in the browser from the selected workspace response. They do not require an unprotected download endpoint.
