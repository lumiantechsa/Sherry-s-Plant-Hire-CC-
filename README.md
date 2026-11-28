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

These rules are enforced in **PostgreSQL row-level security, triggers and RPCs**, not just the UI. Operators read their jobs through financial-free views (`operator_jobs`, `operator_job_equipment`) and never receive rates, invoices or settings.

---

## Tech stack

Next.js 15 (App Router, Server Actions) · React 19 · TypeScript · Tailwind CSS 4 · Radix / shadcn-style components · Supabase (Postgres, Auth, Storage, RLS) · `@react-pdf/renderer` · Resend · OpenAI (optional) · Railway hosting.

```
src/
  app/(app)/…            pages (dashboard, jobs, job-cards, my-jobs, customers, equipment, invoices, reports, …)
  app/api/…              PDF, search, export and report CSV route handlers
  lib/billing/           calculate.ts (pure billing engine), checks.ts (missing-info rules), load.ts
  lib/accounting/        AccountingProvider interface + CSV provider
  lib/actions/           server actions (zod-validated, run under the user's RLS session)
  lib/pdf/  lib/email/  lib/ai/
supabase/migrations/     schema, business logic, RLS/storage, views
supabase/seed.sql        realistic demo data (runs the real workflow functions)
tests/                   unit (vitest), e2e (Playwright), security (RLS) checks
```

---

## Local development

Requirements: Node 20.9+, Docker (for the local Supabase stack).

```bash
npm install
```

```bash
npx supabase start
```

```bash
cp .env.example .env.local
```

Put the URL, anon key and service-role key that `supabase start` printed into `.env.local`, then:

```bash
npx supabase db reset
```

```bash
npm run dev
```

Open http://localhost:3000. `db reset` applies the migrations and loads the demo data.

### Demo logins (password `SherryDemo2026!`)

| User | Role | Try |
|---|---|---|
| `ahmed@demo.sherrysplanthire.co.za` | Management | Approve the waiting invoice, reports, settings, audit log |
| `nadia@demo.sherrysplanthire.co.za` | Office | Dashboard → *Awaiting invoice* → *Create invoice* |
| `sipho@demo.sherrysplanthire.co.za` | Operator (phone) | *Continue today's job card* → sign → *Submit* |
| `thabo@…`, `johan@…` | Operators | |

The demo data includes 5 customers, 9 machines in every status, 3 active jobs (one with today's card open), 2 completed jobs awaiting invoice, 3 invoices (paid, sent, awaiting approval), a scheduled job and a draft job. Company details and banking in the seed are **placeholders**: change them under Settings.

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

The last command runs the billing engine and accounting unit tests. With the app running on `:3000` against a freshly reset demo database:

```bash
npm run test:e2e
```

That runs the full 13-step workflow across three roles in real browsers. It needs Playwright with Chromium installed. To check RLS and permissions directly against the API:

```bash
npm run test:security
```

---

## Production deployment

### 1. Supabase

1. Create a project (region: Johannesburg or the nearest available).
2. Link it and push the schema:

   ```bash
   npx supabase link --project-ref YOUR_REF
   ```

   ```bash
   npx supabase db push
   ```

3. In **Authentication → Providers → Email**, **disable sign-ups** (accounts are created by management only) and set the minimum password length to 10.
4. In **Authentication → URL configuration**, set the Site URL to your app URL and add `https://YOUR-APP/auth/confirm` to the redirect URLs.
5. Optionally, in **Authentication → SMTP**, configure Resend's SMTP so password-reset and invite emails come from your domain.
6. Create the first admin account:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_REF.supabase.co SUPABASE_SERVICE_ROLE_KEY=... npm run create-admin -- ahmed@sherrysplanthire.co.za "Ahmed"
   ```

   Do **not** run `seed.sql` on the production project. It creates demo users.

### 2. Railway

1. Create a new service from this GitHub repo. `railway.json` sets the build (`npm ci && npm run build`), start (`npm run start`, which binds to `$PORT`) and health check.
2. Add the variables from `.env.example` (Supabase URL, anon key, service-role key, `NEXT_PUBLIC_APP_URL`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`, `OPENAI_API_KEY`).
3. Add your custom domain and update `NEXT_PUBLIC_APP_URL` and the Supabase redirect URLs to match.

### 3. Email

Verify the sending domain in Resend, then set `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS`. Every send is recorded in `email_logs` with its status. Without configuration, production records a **failure**, never a silent "sent". Invoices are only emailed when someone clicks *Email invoice*, unless management turns on *Settings → Email invoices automatically when approved* (off by default).

---

## Security notes

- All business data is accessed with the **signed-in user's session**, so RLS applies everywhere. The service-role key is used only for Auth administration (creating and disabling users) in `src/lib/supabase/admin.ts`, and only on the server.
- Workflow rules live in the database: signature locks, approval rights, gap-free invoice numbering, immutable approved invoices, one live invoice per job, and role changes restricted to admins.
- Server actions validate input with zod. CSV exports guard against formula injection. Emails are HTML-escaped.
- Private storage buckets (`job-cards`, `equipment`, `imports`) are served through 1-hour signed URLs and protected by storage RLS. Only the logo bucket is public.
- Rate limits cover sign-in, password reset, search, uploads, emails, AI and exports. They are in-memory and per instance, so move them to Redis if you run several instances.
- Disabling a user bans them in Supabase Auth and blocks their RLS access immediately.
- Security headers include HSTS, `X-Frame-Options: DENY`, nosniff and a referrer policy.

## Accounting integration

The accounting package is still to be confirmed, so the app only uses `AccountingProvider` (`src/lib/accounting/types.ts`). To add Sage, Xero or QuickBooks:

1. Implement `exportInvoices` and `exportCustomers` (or push through the API) and `parsePaymentImport`.
2. Register the provider in `src/lib/accounting/index.ts`.
3. Set `ACCOUNTING_PROVIDER`.

Exported invoices are stamped (`accounting_exported_at`, `accounting_reference`).

## Branding

The official logo has not been supplied yet, so a typographic name lockup is used and no logo has been invented. Upload the real logo under **Settings → Company → Logo**. A PNG or JPG appears on the app, emails and PDFs.
