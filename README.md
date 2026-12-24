# WebOps Nexus

WebOps Nexus is a self-hostable website operations workspace. It checks availability and latency, tracks TLS and security headers, records incidents and publishes selected service health. A persistent Node.js worker continues monitoring when every browser is closed.

![WebOps Nexus dashboard with labeled demo data](docs/overview.png)

## Run on a development machine

Use Node.js 24, npm, a regular user account and free local ports 3000 and 55438. The local launcher handles PostgreSQL for you. The initial install downloads native binaries. Keep npm package scripts enabled.

```sh
npm ci
npm run local
```

In Windows PowerShell use `npm.cmd` in place of `npm` if script execution is restricted. On the first launch, leave `.env` absent. The launcher creates it with a random local password, starts PostgreSQL on loopback, generates Prisma Client, applies migrations, then runs Next.js and the worker. Database files persist under `.local/postgres`. Keep the terminal open. Use Ctrl+C to stop and rerun the same command to restart. Never commit the data directory or the generated environment file.

- [Open the dashboard](http://localhost:3000/) for a private sample workspace. The badge identifies simulated data. The sample names and values illustrate the interface and say nothing about real services. Demo monitors never send HTTP requests. The demo clock is anchored at workspace creation and the worker prunes previews after seven days.
- [Visit the landing page](http://localhost:3000/home), [register](http://localhost:3000/register), or [log in](http://localhost:3000/login). New accounts have zero monitors.
- Choose **Add website** and supply any public website. Set the project, interval and latency threshold. The first check runs on save. Ownership verification is optional and unlocks one minute checks: publish the verification file or DNS TXT record shown in website details, select **Verify & check** and keep it in place.
- Click a website to inspect responses and manage checks. Use Ctrl+K or Command+K to jump between pages. Manage the profile through Settings. Click the avatar for account actions.
- To promote a registered account, run `npm run admin -- you@example.com` from a trusted operator terminal. Refresh the workspace to see Administration. Public registration never grants administrative access.

## Using your own database

For an external PostgreSQL instance, copy `.env.example` to `.env` instead of running the embedded launcher. Configure the database URL and exact browser origin. Use one database across web and worker processes.

```sh
npm ci
npm run db:generate
npm run db:deploy
npm run dev
```

In a second terminal run `npm run worker`. For a local production build use `npm run build` followed by `npm run start` with the database and worker running. A local embedded setup can run `npm run local -- --built` after a build, with the development processes stopped. See [deployment and operations](docs/deployment.md) for production isolation, Vercel, Docker, SMTP and AI settings.

## Technology

| Layer | Implementation |
| --- | --- |
| Product UI | Next.js App Router, React, TypeScript, Inter, Tailwind CSS, local shadcn-style components on Radix and CVA, Lucide, Motion, Recharts, Sonner |
| Server | Next.js route handlers, Zod, opaque database sessions, Node scrypt, Prisma with the PostgreSQL adapter |
| Operations | Node HTTP/TLS requests, address validation and pinning, RDAP, conditional database leases, Nodemailer, optional OpenAI Chat Completions |
| Reports and verification | Browser CSV and pdf-lib, Node test runner, Chrome with Playwright |

## Repository guide

| Path | Purpose |
| --- | --- |
| [app](app) | Application and API entry points, public status route, theme and responsive layout |
| [components](components) | Interactive operator shell, controls, charts, dialogs, reports and account tools |
| [lib](lib) | Auth, request policy, probe, incident transitions, aggregates, assistant and PDF layout |
| [worker.ts](worker.ts) | Monitor scheduler, email delivery and retention |
| [prisma](prisma) | PostgreSQL model, generated SQL and migration history |
| [tests](tests) | Core, database and browser suites |

## Engineering documents

1. [Software requirements, problem and scope](docs/SRS.md)
2. [Architecture and measurement definitions](docs/architecture.md)
3. [Use cases, classes, sequences, activity flows and ER diagram](docs/diagrams.md)
4. [Data dictionary and API contract](docs/schema.md)
5. [UI wireframes and screen map](docs/wireframes.md)
6. [Test plan, results and limitations](docs/tests.md)
7. [Installation, deployment and operations](docs/deployment.md)

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run test:db
npm run test:browser
npm run build
```

Run the database tests only with the local test database. The browser suite expects the local preview at port 3000 and a Chrome installation. Build with the dev server stopped. The browser suite creates temporary demonstration data and a randomly named login on the test database.

## Measurement boundaries

The worker performs an ordinary HTTP GET of a single path. The document metric ends at the final byte of that response and excludes client rendering and subresources. Redirects are recorded without following them. The header review checks presence. Domain expiry is best effort for .com and .net. The application provides operational indicators, not a penetration test, a real-user monitoring system or an SLA guarantee. Only monitor authorized websites.
