# Installation and deployment runbook

## Local installation

Use Node.js 24 and npm. Install the lockfile using `npm ci`. For the bundled database, start with no .env and run `npm run local`. Use the exact URL [http://localhost:3000](http://localhost:3000). The launcher writes a local environment file only when absent. It starts a password-protected cluster in .local/postgres on 127.0.0.1 port 55438. Never reuse this local password, preview setting or PostgreSQL superuser in production.

The `--db-only` launcher option runs the local database, generation and migrations alone. With it running, use separate terminals for `npm run dev` and `npm run worker`. Keep only one embedded database process alive. For deployments or an existing database, skip the local launcher and use the external database setup in the README.

## Configuration

| Variable | Applies to | Meaning |
| --- | --- | --- |
| DATABASE_URL | Web, worker, Prisma | PostgreSQL connection URL. Require transport encryption and provider certificate validation off-machine. |
| DIRECT_URL | Prisma CLI | Optional direct migration URL when the application uses a pooler |
| APP_ORIGIN | Web and worker | Exact trusted origin with scheme and port, no trailing slash |
| LOCAL_PREVIEW | Both | Set false in production. True is restricted to local HTTP configuration and unavailable on Vercel. |
| SMTP_URL, MAIL_FROM | Both | Authenticated SMTP transport and approved sender, for example an smtps URL with URL-encoded credentials. Keep both private. |
| AI_API_KEY, AI_MODEL | Web | Optional server-only key and model for OpenAI Chat Completions. The default configured model name is gpt-4.1-mini. |
| TRUST_PROXY | Web | Set true only if a trusted reverse proxy sanitizes and overwrites X-Forwarded-For. Otherwise authentication rate limits share a bucket. |

## Deployment order

1. Create managed PostgreSQL, enable automated backups, restrict network access and choose a region near the worker. Use a DDL-capable migration account separately from a least-privilege runtime account. Store connection details in the host secret manager. The app opens at most six connections per Prisma adapter instance. Size the pooler for web concurrency plus the worker.
2. Run `npm ci`, `npm run db:generate` and `npm run db:deploy` in a controlled release job with the target environment loaded. Never run migration reset on a live database. Verify both migration entries using `npx prisma migrate status`.
3. Import the source repository into Vercel as a Next.js project. Use the project root, Node 24, `npm ci` including build dependencies and `npm run build`. Leave Next.js output detection enabled. Configure production secrets, set APP_ORIGIN to the final HTTPS origin and LOCAL_PREVIEW to false. Keep preview databases and credentials separate from production. Configure allowed traffic, TLS, request body limits, rate limiting and security monitoring at the edge.
4. Deploy a long-running background process on a worker host such as Railway, Render or a container service. Use the same runtime database, SMTP variables and production origin. Run `npm ci --include=dev` and `npm run db:generate` at build time, then `npm run worker`. Alternatively build `docker build -f Dockerfile.worker -t webops-worker .` and provide runtime secrets to the container. Use an always-on process with restart on failure and log collection. The worker does not serve a public port.
5. Enforce outbound network policy on **both** web and worker runtimes because manual checks also use the transport. Block internal, metadata and reserved address ranges at the network boundary. Permit the necessary PostgreSQL, DNS, public web, configured mail, registry and AI destinations. Keep the web process and worker clocks synchronized.
6. Register the operator over HTTPS, confirm the account identity, then run `npm run admin -- operator@example.com` in a trusted release environment with the real registered email. Recheck Administration. Keep operator credentials and database access outside the repository.
7. Add a public HTTPS endpoint. Its first check runs on save. Checks do not require proof of ownership, so any registered account can monitor any public website, at five minute intervals or slower. Restrict registration if that is not acceptable. To unlock one minute checks, prove control using the value on its detail screen: either serve it over HTTPS at /.well-known/webops-verification.txt (one token per line, HTTP 200, no redirect), or create the TXT record under the _webops host. Use the file on shared hosts such as vercel.app, where you cannot edit DNS. Select Verify & check and leave the proof in place. The worker periodically rechecks control at the registration metadata refresh boundary. A failed proof returns the site to the five minute minimum and creates an in-app warning. Restore the file or record and verify again to regain faster checks.
8. In Settings, confirm the email address with the emailed code and enable alerts. Check the sender's delivery logs. AI calls require a configured provider account with access to the specified model. Review data handling before enabling it.

## Operating checks

- Check a site manually, then leave the browser closed through two intervals. Confirm advancing checks, worker logs and supported certificate dates. Exercise a controlled failure and recovery. The page should show one open incident per cause followed by a recovery event.
- The dashboard refreshes while visible. An overdue message indicates stale observations. Check worker connectivity, database leases, outbound DNS and credentials. A pending state means no check has completed yet.
- Private origins, arbitrary ports, URL credentials, tokens in query strings and single-label names are rejected. Choose a harmless public health path with no session requirement. A site protected by a challenge page can report the response of that page.
- For origin errors, compare the actual browser origin to APP_ORIGIN. For mail failures check address verification, opt-in, SMTP settings and the outbox state. For AI failures the UI uses a labeled rule-based fallback.
- Restrict database backups, test restoration in a separate environment and review data-retention needs. Checks older than 100 days, expired sessions and rate-limit records are pruned hourly. Demo workspaces expire after seven days. Other historical records persist until deleted through their owner relationships.
- Roll back an application release only to a schema-compatible image. For database recovery stop writers, restore a tested backup to a new instance, verify it and switch the connection secrets together. Keep the old database until the recovery is accepted.

## Deployment status

The local environment is independent of any cloud account. This repository contains deployment configuration and instructions. Publishing requires a target account, database, approved domain and environment secrets. The local build does not establish cloud availability or email and AI provider access.
