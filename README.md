# Sherry's Plant Hire CC — Operations System

*Plant Hire with the Power to Inspire*

Internal job-card and invoicing system for Sherry's Plant Hire. Staff book jobs, operators fill in digital job cards on their phones, and completed job cards become invoice drafts automatically, so no one retypes hours, rates or charges.

```
Customer → Job / hire booking → Digital job card (phone) → Customer & operator sign-off
        → Office review (automatic calculation + missing-info checks) → Invoice draft
        → Management approval (number assigned, totals locked) → PDF / email / accounting export
```

---

## What's in the box

| Module | Highlights |
|---|---|
| **Dashboard** | Active jobs, jobs today, equipment out, job cards in progress, **completed jobs awaiting invoice** (with a one-click *Create invoice*), draft invoices, invoices and revenue this month, equipment status, recent activity |
| **Jobs** | Auto numbering (`SPH-2026-0001`), several machines per job, a rate type and rate per machine, minimum hours per day, transport, labour and other charges, PO and reference fields, a status progress bar, booking-confirmation email |
| **Digital job cards** | Mobile-first: *Now* buttons, break and travel picked from chips, meter readings, a loads stepper, quick-add for transport, labour and extras, photos and documents (compressed in the browser), **signatures drawn with a finger**, a large *Submit Job Card* button |
| **Locking & override** | A customer signature locks the hours immediately. Once submitted or approved, a card can only be changed through a **manager override** that requires a reason, and every field change is audited |
| **Job card → invoice** | A pure billing engine (hourly with daily minimums, daily, weekly, fixed, job-level charges, site extras, VAT), a live preview, missing-information checks, **one click to approve the cards and create the draft**, a wording suggestion (AI optional) |
| **Invoices** | Draft editing, *Submit for approval*, ***Review & Approve Invoice*** (management only; the gap-free number is assigned at approval), branded PDF, email with the PDF attached, mark as sent, payments (partial or full), automatic overdue status, cancel and re-invoice |
| **Accounting layer** | An `AccountingProvider` interface (`src/lib/accounting`) with a CSV provider that exports invoice lines and customers, a PDF invoice register, payment-status import. API providers plug in without changes elsewhere |
| **Customers / Equipment** | Profiles with sites, history, spend, outstanding balance and **negotiated customer rates**; a plant register with photos, hour meters (updated from job cards), maintenance log, status history, utilisation and revenue |
| **Reports** | Revenue by month, customer and equipment; jobs by customer; utilisation; most-hired machines; hire hours; jobs completed and awaiting invoice; average days from completion to invoice; operator activity. Date, customer and equipment filters, CSV export, print to PDF |
| **AI (optional)** | Reads a photographed **paper job card** into a review screen, and suggests invoice descriptions. A person always approves the result. The missing-information checks are deterministic rules, not AI |
| **Notifications** | Job assigned, starts today, job card incomplete or returned, customer signature missing, job completed, ready to invoice, invoice awaiting approval, equipment moved to maintenance or out of service. Duplicates are suppressed |
| **Audit log** | Every create, update and status, rate and hours change, with who, when, and field-level before and after values. Sensitive entries are visible to management only |

## Roles

| | Management / Admin | Operations / Office | Operator / Driver |
|---|:-:|:-:|:-:|
| Dashboard, jobs, customers, equipment, job cards | ✅ | ✅ | — |
| Prepare invoice drafts, submit for approval | ✅ | ✅ | — |
| **Approve, email, record payments** | ✅ | — | — |
| Revenue reports | ✅ | operational only | — |
| Users, settings, audit log, manager override | ✅ | — | — |
| Assigned jobs and job cards (mobile) | ✅ | ✅ | ✅ own only |

These rules are enforced in **PostgreSQL row-level security, triggers and database functions**, not just the UI. Operators read their jobs through financial-free views (`operator_jobs`, `operator_job_equipment`) and never receive rates, invoices or settings.

---

## Tech stack

Next.js 15 (App Router, Server Actions) · React 19 · TypeScript · Tailwind CSS 4 · Radix / shadcn-style components · **built-in PostgreSQL (PGlite, embedded in the app)** · `@react-pdf/renderer` · Resend (optional) · OpenAI (optional) · Railway hosting.

### Self-contained mock mode

This version needs **no external services and no configuration**. On start-up the app boots an embedded PostgreSQL engine inside the Node process and loads:

1. `db/bootstrap.sql`: roles, the user table, file-storage metadata
2. `db/migrations/*.sql`: the full schema, business rules, row-level security and views
3. `db/seed.sql`: realistic demo data, created by running the real workflow functions

Sign-in uses scrypt password hashes and an HMAC-signed, httpOnly session cookie. Uploaded photos and logos are kept in memory and served through short-lived signed URLs (`/api/files/…`), after the storage access rules have allowed it.

**Data resets to the demo set whenever the server restarts or redeploys.** That's intended for a mock. To make it permanent later, point the same SQL at a hosted PostgreSQL database: the schema and rules are standard Postgres.

```
src/
  app/(app)/…            pages (dashboard, jobs, job-cards, my-jobs, customers, equipment, invoices, reports, …)
  app/api/…              PDF, search, export, report CSV, file and health route handlers
  lib/db/                embedded engine, query builder, session auth, file storage
  lib/billing/           calculate.ts (pure billing engine), checks.ts (missing-info rules), load.ts
  lib/accounting/        AccountingProvider interface + CSV provider
  lib/actions/           server actions (zod-validated, run as the signed-in user)
  lib/pdf/  lib/email/  lib/ai/
db/                      bootstrap, migrations, demo seed
tests/                   e2e (Playwright); unit and security tests live next to the code
```

---

## Running it

Requirements: Node 20.9 or later. Nothing else is needed.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. The first request takes about 2 seconds while the database loads.

### Logins

**Quick access: username `Test`, password `Test`** (full management access).

Role demo accounts (password `SherryDemo2026!`):

| User | Role | Try |
|---|---|---|
| `ahmed@demo.sherrysplanthire.co.za` | Management | Approve the waiting invoice, reports, settings, audit log |
| `nadia@demo.sherrysplanthire.co.za` | Office | Dashboard → *Awaiting invoice* → *Create invoice* |
| `sipho@demo.sherrysplanthire.co.za` | Operator (phone) | *Continue today's job card* → sign → *Submit* |
| `thabo@…`, `johan@…` | Operators | |

The demo data includes 5 customers, 9 machines in every status, 3 active jobs (one with today's card open), 2 completed jobs awaiting invoice, 3 invoices (paid, sent, awaiting approval), a scheduled job and a draft job. Company details and banking in the seed are **placeholders**: change them under Settings. New users are created by management under **Users** with a temporary password. There is no email reset in this version; management uses *Reset password* to issue a new temporary one.

### Checks

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

`npm test` runs the billing, accounting and **database security** tests (row-level security and workflow permissions) against the embedded database. With the app running on `:3000`, freshly started:

```bash
npm run test:e2e
```

That runs the full 13-step workflow across three roles in real browsers, plus every module. It needs Playwright with Chromium installed.

---

## Deploying to Railway

1. Create a service from this GitHub repo. `railway.json` sets the build (`npm ci && npm run build`), start (`npm run start`, which binds to `$PORT`) and health check (`/api/health`).
2. That's it. No variables are required. Optionally add `SESSION_SECRET`, plus `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS` for real email, and `OPENAI_API_KEY` for AI (see `.env.example`).
3. Run a **single instance**. The data lives in that process's memory.

`/api/health` reports `{"ok": true, "database": "embedded", …}` once the database is loaded.

---

## Security notes

- Every request runs in its own database transaction **as the signed-in user** (`set local role authenticated` plus the user id), so row-level security applies to all business data. The privileged client in `src/lib/db/admin.ts` is used only for user administration.
- Workflow rules live in the database: signature locks, approval rights, gap-free invoice numbering, immutable approved invoices, one live invoice per job, and role changes restricted to management.
- Passwords are hashed with scrypt. Sessions are HMAC-signed, httpOnly and SameSite=Lax cookies, and are re-verified on the server for every page, action and API call. Disabled users are blocked immediately.
- Server actions validate input with zod. CSV exports guard against formula injection. Emails are HTML-escaped.
- Private files are only reachable through signed, expiring URLs, which are issued after the storage access rules allow it. Only the logo is public.
- Rate limits cover sign-in, search, uploads, emails, AI and exports.
- Security headers include HSTS, `X-Frame-Options: DENY`, nosniff and a referrer policy.

## Accounting integration

The accounting package is still to be confirmed, so the app only uses `AccountingProvider` (`src/lib/accounting/types.ts`). To add Sage, Xero or QuickBooks:

1. Implement `exportInvoices` and `exportCustomers` (or push through the API) and `parsePaymentImport`.
2. Register the provider in `src/lib/accounting/index.ts`.
3. Set `ACCOUNTING_PROVIDER`.

Exported invoices are stamped (`accounting_exported_at`, `accounting_reference`).

## Branding

The official logo has not been supplied yet, so a typographic name lockup is used and no logo has been invented. Upload the real logo under **Settings → Company → Logo**. A PNG or JPG appears on the app, emails and PDFs.
