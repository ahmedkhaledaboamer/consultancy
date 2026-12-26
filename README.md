# Legal ERP frontend

React, TypeScript and Vite frontend for a Dubai legal consultancy, in Arabic (right to left) and English.
It runs on a mock API (MSW) until the Laravel REST API exists. All names, cases and amounts are fictional.
Nothing is connected to a court, a tax authority, an e-invoicing provider or a bank.

**Built:** dashboard, clients and KYC, conflict checks, matters, documents, tasks, time, billing, e-invoicing by hand, client funds,
cases, hearings, legal deadlines, external advocates, accounting, HR, client portal, settings, search, notifications.

## Setup

Node 22.13 or later, and Google Chrome for the browser tests.

```sh
npm install
npm run dev          # http://localhost:5173, mock API on
```

Choose a demo account on the login page. The password is `password` and the code is `123456`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm test` | Unit tests and contract tests |
| `npm run test:e2e` | Browser tests in Arabic and English. Builds the demo first |
| `npm run build`, `npm run preview` | Production build in `dist`: no mock API and no demo data |
| `npm run build:demo`, `npm run preview:demo` | Static demo in `dist-demo`, with the mock API |
| `npm run contract:build` | Writes `openapi.yaml`, `API-CONTRACT.md` and the generated tables of `BACKEND-HANDOFF.md` |
| `npm run contract:check` | Fails when one of them is out of date, or when they list different endpoints |
| `npm run contract:lint` | Checks `openapi.yaml` with Redocly |
| `npm run contract:record` | Records the examples again from real answers of the mock API, then writes the documents |
| `npm run test:contract` | Only the contract tests |

## Demo roles

The role switcher in the header changes the person without a new login. It exists only while the mock API handles signing in.

| Role | Email | Sees |
| --- | --- | --- |
| Admin | `admin@apexaora.example` | The whole office, and the settings: users, roles, firm details, tax rates and templates. No salaries or payroll, no changes to employees or decisions about leave, no recording of time and no verifying of deadlines |
| Partner | `partner@apexaora.example` | All legal and financial work, accounting and the staff with their salaries. Approves KYC, time, invoices, client money, leave and payroll, and closes months. No settings |
| Legal consultant | `consultant@apexaora.example` | Matters that are not confidential and those they work on, with cases, documents, tasks and time. No billing |
| Accountant | `accountant@apexaora.example` | Billing, client funds, payments to advocates and accounting. No cases, no conflict checks and no closing of months |
| HR | `hr@apexaora.example` | Employees and their papers, salaries, payroll and leave. No clients and no matters |
| Client | `client@apexaora.example` | Only the client portal, with their own matters, hearings, shared documents and invoices |

Everybody in the office also has “My leave and payslips”. An administrator can change most of these permissions under
Settings. `API-CONTRACT.md` and `BACKEND-HANDOFF.md` list what each role may do before that.

## Environment variables

`.env.example` explains them. Put your own values in `.env.local`, which is not committed. They end up in the finished
files, so never put a secret in one.

| Variable | Development | Production | Demo |
| --- | --- | --- | --- |
| `VITE_API_URL` | `/api/v1` | `/api/v1` | `/api/v1` |
| `VITE_ENABLE_MOCKS` | `true` | `false` | `true` |
| `VITE_DEMO_BUILD` | – | `false` | `true` |
| `VITE_REAL_MODULES` | – | – | – |

A production build contains the mock API only when `VITE_ENABLE_MOCKS` and `VITE_DEMO_BUILD` are both `true`.

To connect Laravel, all at once or one module at a time, follow “Switching to the real API” in `BACKEND-HANDOFF.md`.

## Hosting the demo

`vercel.json` makes Vercel build the demo and serve `dist-demo`, because the production build can only show errors until
there is an API. It also answers every address of a page with `index.html`, so that links and page refreshes work. Another
host needs the same rule.

## Folders

| Folder | Content |
| --- | --- |
| `src/app` | Start, routes and guards |
| `src/features/<name>` | One module: `api.ts` (requests), `hooks.ts` (queries), `types.ts`, `schemas.ts`, components, pages |
| `src/components` | `ui` (shadcn), `common` (page states, form fields, tables, printed sheet), `layout` (frame and menus of the office and of the client portal) |
| `src/lib` | API client, formatting, permissions, shared hooks |
| `src/i18n/locales` | Every visible text, in English and Arabic |
| `src/mocks` | Mock API: `db` (data), `handlers` (endpoints), rules, `modules.ts` (switching) |
| `contract` | Source of the API documents: one file for each module, and the general text |
| `src/test/contract` | Compares the answers of the mock API with `openapi.yaml` |
| `e2e` | Browser tests |
| `public` | Logo, icon and the photos behind the sign-in pages, see [Photos](#photos) |

Components never import `src/mocks`. The linter stops it.

## Adding a feature

1. **Permission**: add it to `src/lib/permissions.ts`, give it to roles in `src/mocks/permissions.ts`, and name it in both
   `settings.json` files. `src/mocks/role-rules.ts` decides whether an administrator can change it.
2. **Types and requests**: `types.ts`, `api.ts` and `hooks.ts` in `src/features/<name>`. Money is a decimal string and stays one.
   A request that moves money gets an `idempotencyKey`.
3. **Mock**: data in `src/mocks/db`, a file in `src/mocks/handlers`, and its name in both `handlers/index.ts` and
   `modules.ts`. The rules belong here, as they will in Laravel.
4. **Texts**: one file with the same keys in `locales/en` and `locales/ar`, added to `src/i18n/resources.ts`.
   What is only true in the demo is only shown while `env.isMocked('<name>')`.
5. **Pages**: a lazy route in `src/app/router.tsx` with its permission, and an entry in `navigation.ts`. Use `QueryView` for loading, empty, error and no access.
   A printed page takes its texts from `useBoth`, because only the language of the page is loaded at the start.
6. **Contract**: a file in `contract/modules`, added to `contract/index.ts`, and its requests in
   `src/test/contract/calls/<name>.ts`. Then run `npm run contract:record`.
   `npm test` fails for an endpoint that is not described, and for a described answer that no test has seen.
7. **Tests**: rules in `src/mocks`, screens in `e2e/screens.spec.ts` or `e2e/office-screens.spec.ts`.

## Cases, hearings, deadlines and advocates

- A case is one dispute. Its court levels are a chain inside it, each with its own number.
- Hearing times are entered and shown on the clock of Dubai, whatever the zone of the device. Browser
  tests run in several zones. The calendar (FullCalendar, MIT packages only) is loaded on demand.
- The API works out deadline dates, days left, urgency and licence states. The periods and references in
  `/deadlines/rules` are samples: demo data that must be verified by a qualified lawyer.
- `src/mocks/litigation-links.ts` is where they meet the tasks and documents modules: actions become tasks, and files become documents of the matter.

## Work modules: documents, tasks, time, billing, client funds

- The API decides everything about money: totals, VAT, balances, ages and hours arrive ready to show.
  The mock computes in whole fils. Financial requests carry an `Idempotency-Key`, so a repeat changes nothing.
- Uploads go in parts to `/uploads`. The demo keeps the bytes in IndexedDB for the browser tab:
  10 MB a file and 100 MB in all. When the storage is full the page says so.
- The firm profile of printed documents (TRN, address, licence, bank) starts as a placeholder and is
  edited under Settings. Printed pages say so until every stand-in is replaced.
- E-invoices of the UAE: the application says what has to be sent, what is missing and until when. People send it on the pages
  of their provider and record here what came back. Nothing is sent from here. The rules are in `src/mocks/einvoicing.ts`, and
  section 11 of `BACKEND-HANDOFF.md` says what a real connection would need.
- Printed pages (invoices, credit notes, receipts, the client funds statement, reports of the books and payslips)
  use `src/print.css`. Use the browser's "Save as PDF" to keep a copy.
- `createTask()` in `src/mocks/tasks.ts` and `registerDocument()` in `src/mocks/documents.ts`
  let other mock modules add tasks and documents with a link to their origin.

## Office modules: accounting, HR, settings, client portal

- The books are worked out from the documents (invoices, payments, credit notes, costs, client funds,
  payroll) in `src/mocks/ledger.ts`, so they cannot drift from the other modules. Only manual entries are
  stored. `src/mocks/office-rules.test.ts` proves that they reconcile, also after changes.
- Invoices of suppliers are entered by hand. A payment turns one into an office expense, which is when it reaches the books.
- Client money is a liability with its own bank account. It is in no revenue or profit figure.
- Salaries are for HR and partners (`hr.salaries`). Administrators do not see them, on purpose.
- Leave entitlements, tax rates and VAT categories are sample data from the API. A UAE labour law specialist and a tax
  adviser must confirm them. End-of-service benefits are not calculated anywhere.
- Portal answers are put together field by field in `src/mocks/portal.ts`. Apart from signing in and their own
  notifications, client users get 403 everywhere else.
- Changed roles, tax rates, templates, firm details and settings for e-invoices take effect at once in the mock API.

## Reviewing page states

Add `?scenario=error`, `empty`, `forbidden` or `slow` to the dashboard, client,
conflict check, matter, document, task, timesheet, billing, client funds, case, hearing, deadline, advocate, accounting, HR, settings or portal pages. Changes made in the mock API last until
the browser tab is closed.

## Photos

The two photos behind the sign-in pages are by Katrin Bolovtsova on Pexels. The [Pexels licence](https://www.pexels.com/license/)
allows using and changing them on a website or in an app, free and without a credit. It does not allow selling them unchanged
or making them part of a logo or trademark.

| File in `public` | Photo | Seen on |
| --- | --- | --- |
| `login-law-1280.webp`, `-1920`, `-2560` | [Justice Figurine on Table](https://www.pexels.com/photo/justice-figurine-on-table-6077091/) | Wide screens. The card covers the middle third |
| `login-law-tablet.webp`, `login-law-phone.webp` | [Lady Justice and a Gavel](https://www.pexels.com/photo/6077123/) | Upright screens. Only the top is free |

Photos of the firm can take their place under the same file names and in the same sizes. The files are sharp and in full colour.
The page makes them soft and puts a navy layer on top, see `src/features/auth/components/auth-layout.tsx`.

## Documents

| File | Content |
| --- | --- |
| `API-CONTRACT.md` | Every endpoint, what the backend has to add, and the open questions. Generated |
| `openapi.yaml` | The same endpoints for tools. Generated |
| `BACKEND-HANDOFF.md` | Data, transitions, permissions, rules, jobs, build order, switching, points to confirm |
