# Backend handoff

What the Laravel backend has to store, allow and refuse. Read it together with `API-CONTRACT.md` (every request and answer) and `openapi.yaml` (the same, for tools).

The tables between `<!-- … -->` marks are written by `npm run contract:build` from `src/mocks/permissions.ts`, the mock rules and the contract. Do not edit them by hand. The rest is written by hand.

**Status:** every module is built in the frontend and runs on a mock API. There is no backend yet. What the frontend itself still lacks, such as the page behind a password link, is under “Required of the backend, not in the mock yet” in `API-CONTRACT.md`.

The mock API is not a reference for security, speed or storage. It shows the rules and the answers. No part of the application is connected to a court, a tax or government system or an e-invoicing provider, and nothing in it may suggest that it is.

## Contents

1. [Entities and relationships](#1-entities-and-relationships)
2. [Suggested tables](#2-suggested-tables)
3. [Enums](#3-enums)
4. [Status transitions](#4-status-transitions)
5. [Permissions](#5-permissions)
6. [Rules the server must enforce](#6-rules-the-server-must-enforce)
7. [Jobs, alerts and notifications](#7-jobs-alerts-and-notifications)
8. [Build order for Laravel](#8-build-order-for-laravel)
9. [Switching to the real API](#9-switching-to-the-real-api)
10. [To be confirmed before go-live](#10-to-be-confirmed-before-go-live)
11. [E-invoices of the UAE](#11-e-invoices-of-the-uae)

## 1. Entities and relationships

| Entity | Belongs to | Has |
| --- | --- | --- |
| User | – | A role. A client user also has one client, and a member of staff at most one employee record |
| Role | – | Permissions, which an administrator can change |
| Client | A responsible consultant | Contacts, one KYC file, matters, folders, documents, client money |
| KYC file | A client | Required documents, decisions (never changed or deleted) |
| Matter | A client, a lead consultant | Team members, parties, one fee agreement, conflict checks, cases, tasks, time, expenses, invoices, quotations, documents, client money |
| Conflict check | A matter, or none for a quick check | Names checked, matches, decisions. A snapshot |
| Document | A client. Also a matter and a folder, or none | Versions, contract details, an origin such as a judgment |
| Task | A matter, an assignee | Checklist, comments, attached documents of the same matter, an origin such as a hearing |
| Time entry | A matter, a person. Also a task, or none | One rejection note at a time |
| Timer | A person, at most one each | – |
| Expense | A matter | At most one invoice line that is not cancelled |
| Invoice | A matter, and through it a client | Lines, payments, credit notes, a history, a copy of the firm and client details, one e-invoice once it is issued. Also the quotation it came from |
| Invoice line | An invoice | One source: a time entry, an expense, a fixed fee, a milestone or a retainer month. Or none |
| Payment | An invoice | A receipt number. Also the client money movement it came from |
| Credit note | An issued invoice | Lines that point at the lines of the invoice, a copy of the firm and client details, one e-invoice |
| E-invoice | An issued invoice or a credit note | Attempts in order, each with one answer or none |
| Quotation | A matter | Lines. At most one invoice |
| Client money movement | A client and one matter | At most one reversal. A transfer has one invoice |
| Case | A matter, a consultant. Also an advocate, or none | Levels in order, opponents (parties of the matter), hearings, deadlines, agreements |
| Case level | A case | Its own number, court, circuit, status and at most one judgment |
| Judgment | A case level | A document, or none |
| Hearing | A case and one of its levels | Attendees, required documents, one outcome, actions. Also the hearing it continues |
| Hearing action | A hearing | At most one task |
| Legal deadline | A case | A copy of the rule used, one verification at a time, one completion, a history |
| Deadline rule | An event and a type of court | – |
| Advocate | – | Courts, languages, files, agreements |
| Advocate agreement | An advocate and a case | Fees for each stage, payments |
| Account of the books | A heading, except the five main ones | Accounts below it, or lines of entries |
| Journal entry | – | At least two lines, and at most one reversal |
| Office expense | An account for the cost, and one that paid for it. Also the invoice of a supplier that it paid | One receipt, or none. At most one reversal |
| Invoice of a supplier | – | One file, or none. At most one office expense that is not reversed |
| Month of the books | – | Open or closed, and who closed or reopened it |
| Employee | An account of a user, or none | Salaries, papers, leave, payslips |
| Salary | An employee | The first month it counts for |
| Paper | An employee | One file, or none |
| Leave request | An employee, and the person who asked | One decision |
| Payroll | A month | One line for each employee, everybody who prepared it, one approval, one payment. A payslip is a line of an approved payroll |
| Tax category | – | Rates, each from a day on |
| Document template | – | A text in one language, with fields to fill in |
| Firm | One record | Names, addresses, tax number, licence, bank account. Also the settings for e-invoices |
| Notification | One person, or everybody with a permission | Who has read it |

The client portal has no records of its own. It reads matters, documents, invoices, hearings and client money.

## 2. Suggested tables

A proposal, not database code. Every table also has `id`, `created_at` and `updated_at`. Tables marked * need `lock_version` for optimistic locking.

Conventions:

- Money: whole fils in a `bigint`, or `decimal(15,2)`. Never a float. In the API it is a decimal string.
- Text shown in two languages: `…_en` and `…_ar`. How typed text is stored is open question 1 in `API-CONTRACT.md`.
- Moments in UTC, days as `date`. “Today” is the day in Dubai.
- Numbers such as `INV-2026-0001` are unique and come from a locked counter for each year, so two requests cannot get the same one.
- Records with a history are archived, cancelled or reversed, never deleted. Only these can be deleted: contacts, parties, draft or rejected time, draft journal entries, accounts of the books that nothing has used, and tax rates that have not started.

| Table | Main columns | Keys and limits |
| --- | --- | --- |
| `users` | name, title, email, password, role, client_id, invited_at, disabled_at, two-factor secret and recovery codes (encrypted) | email unique |
| `role_permissions` * | role, permission | Unique pair. Filled with the default of section 5, and read for each request |
| `firm_settings` * | name, address, city, emirate, trn, licence, phone, email, bank (name, account name, IBAN, SWIFT) | One row |
| `e_invoicing_settings` * | provider, participant_id, starts_on, send_within_days | One row. Keys of a connection belong in the environment of the server, never here |
| `settings_history` | area, text, by, at | Insert only. Names the changed fields of the firm, never their values |
| `clients` * | number, type, name, consultant_id, phone, email, address, city, emirate, region, country, participant_id, preferred_language, source, archived_at, archived_by, archive_reason | number unique |
| `client_individuals`, `client_companies` | The identity fields of each type, the TRN, and for an individual is_in_business. Identity numbers encrypted, with a hash for exact search | client_id unique |
| `client_contacts` | client_id, name, position, phone, email, is_main | One main contact for each client |
| `beneficial_owners` | client_id, name, percent | Shares add up to at most 100 |
| `kyc_files` * | client_id, status, risk, is_pep, screening, screened_on | client_id unique |
| `kyc_documents` | kyc_file_id, key, received_on, expires_on | (kyc_file_id, key) unique |
| `kyc_decisions` | kyc_file_id, decision, reason, decided_by, decided_at | Insert only |
| `matters` * | number, client_id, lead_id, type, title, description, details (JSON), status, is_confidential, opened_on, closed_at, closed_by, closing_note | number unique, index on status |
| `matter_team` | matter_id, user_id | Unique pair |
| `matter_parties` | matter_id, role, relation, type, name, identifier | – |
| `fee_agreements` | matter_id, type, hourly_rate, cap, fixed_amount, monthly_amount, hours_included | matter_id unique |
| `fee_milestones` | fee_agreement_id, title, amount, position | – |
| `conflict_checks` | number, matter_id, status, terms (JSON), created_by | – |
| `conflict_matches` | conflict_check_id, term, score, role, matched_on, name, client_id | – |
| `conflict_match_matters` | conflict_match_id, matter_id | Needed for hiding matches |
| `conflict_decisions` | conflict_check_id, decision, reason, decided_by, decided_at | Insert only |
| `folders` | client_id, matter_id, name | Name unique in its place |
| `documents` * | number, title, client_id, matter_id, folder_id, category, status, is_confidential, shared_at, shared_by, archived_at, archive_reason, origin_type, origin_id | – |
| `document_versions` | document_id, number, file_name, mime, size, storage_key, checksum, note, restored_from, uploaded_by | (document_id, number) unique, insert only |
| `document_contracts` | document_id, parties, starts_on, ends_on, renewal_notice_days, value | document_id unique |
| `uploads` | user_id, file_name, mime, size, received, storage_key, expires_at | Used once |
| `tasks` * | number, title, description, matter_id, assignee_id, priority, status, due_on, completed_at, origin_type, origin_id | – |
| `task_items`, `task_comments`, `document_task` | The checklist, the comments and the attached documents | – |
| `timers` | user_id, matter_id, task_id, description, is_billable, started_at | user_id unique |
| `time_entries` * | number, user_id, matter_id, task_id, worked_on, minutes, hourly_rate, description, is_billable, status, submitted_at, decided_by, decided_at, rejection_reason | 1 to 1,440 minutes |
| `hourly_rates` | user_id, rate, from | Only used when the matter has no rate of its own |
| `expenses` * | number, matter_id, spent_on, description, amount, tax_category, created_by | – |
| `tax_categories` | code, label, is_zero_by_definition | code unique |
| `tax_rates` | tax_category_id, rate, effective_from, created_by | (tax_category_id, effective_from) unique. A rate that has started never changes. It is copied to each line |
| `quotations` *, `quotation_lines` | number, matter_id, title, valid_until, status, notes, totals, sent_at, decided_at, invoice_id | – |
| `invoices` * | number, matter_id, status, supply_date, terms_days, payment_means, issued_on, due_on, net, vat, total, notes, quotation_id, created_by, issued_by, cancelled_at, cancelled_by, cancel_reason, firm and buyer (JSON copies) | number unique |
| `invoice_lines` | invoice_id, kind, source_type, source_id, description, quantity, unit_price, discount_type, discount_value, discount, tax_category, tax_rate, net, vat | One line that counts for each source |
| `payments` | receipt_number, invoice_id, paid_on, amount, method, reference, fund_movement_id, recorded_by | Insert only |
| `credit_notes`, `credit_note_lines` | number, invoice_id, issued_on, kind, occurred_on, reason, net, vat, total, firm and buyer (JSON copies), and for each line the invoice_line_id | Insert only, except for the two copies |
| `e_invoices` | invoice_id or credit_note_id, exemption, status, send_by | One for each paper that was issued. Index on (status, send_by) |
| `e_invoice_attempts` | e_invoice_id, provider, participant_id, sent_on, reference, recorded_by, recorded_at, outcome, answered_on, reason, answer_recorded_by, answer_recorded_at | Rows are never deleted. Only the answer of the last one can change |
| `client_fund_movements` | number, client_id, matter_id, type, direction, amount, date, reason, reference, invoice_id, status, requested_by, decided_by, decided_at, rejection_reason, reverses_id | reverses_id unique. A posted row never changes |
| `client_fund_balances` | client_id, matter_id, balance | Unique pair. Locked while a movement is posted |
| `courts`, `circuits`, `case_types`, `hearing_types`, `deadline_events`, `licence_authorities` | code, label, and the parent where there is one | Lists that people can change without a release |
| `cases` * | number, matter_id, type_id, client_role, claim_amount, opposing_counsel, consultant_id, advocate_id | – |
| `case_opponents` | case_id, matter_party_id | Unique pair |
| `case_levels` | case_id, position, level, case_number, year, court_id, circuit_id, status, filed_on | (court_id, case_number, year) unique when filled |
| `judgments` | case_level_id, issued_on, summary, outcome, amount_awarded, document_id, recorded_by, reviewed_at | case_level_id unique |
| `hearings` * | number, case_level_id, starts_at, duration_minutes, type_id, court_id, room, video_link, advocate_id, notes, previous_id, result, decision, recorded_by, recorded_at | Index on starts_at |
| `hearing_attendees`, `hearing_documents`, `hearing_actions` | People, what has to be ready, and what has to be done (with task_id) | – |
| `deadline_rules` | number, title, event_id, court_type, days, legal_reference, effective_from, effective_to | – |
| `deadlines` * | number, case_id, title, trigger_name, trigger_on, start_on, due_on, rule (JSON copy), responsible_id, verified_by, verified_at, completed_by, completed_at, completion_note, proof_document_id | Index on due_on |
| `deadline_history` | deadline_id, what, reason, before, after, by, at | Insert only |
| `public_holidays` | date, label | For working days. Not in the mock |
| `advocates` * | number, name, firm, licence_number, authority_id, licence_expires_on, phone, email, address | – |
| `advocate_courts`, `advocate_languages`, `advocate_files` | The courts, the languages and the papers | – |
| `advocate_agreements`, `advocate_stages`, `advocate_payments` | advocate_id, case_id, basis, rate, signed_on, document_id. Level and amount. Amount, day, method, reference | One agreement for each advocate and case |
| `accounts` | code, name, type, parent_id, is_heading, is_system, is_control, is_client_money, is_active | code unique |
| `journal_entries` *, `journal_lines` | number, date, description, reference, status, reverses_id, created_by, posted_by, posted_at. For each line account_id, debit, credit, note | number and reverses_id unique, index on date. A posted row never changes |
| `office_expenses` | number, date, payee, description, account_id, paid_from_id, reference, net, tax_category, tax_rate, vat, receipt_key, file_name, supplier_invoice_id, created_by, reversed_on, reversed_by, reversal_reason | number unique |
| `supplier_invoices` * | number, supplier, trn, supplier_number, issued_on, due_on, net, tax_category, tax_rate, vat, storage_key, file_name, size, created_by, refused_at, refused_by, refusal_reason | number unique. (trn, supplier_number) unique among those that are not refused |
| `accounting_months` | month, action (closed or reopened), reason, by, at | Insert only. The last closed month follows from it |
| `employees` * | number, user_id, name, title, email, department, nationality, phone, joined_on, left_on, emergency_contact | number and user_id unique |
| `employee_documents` * | number, employee_id, type, paper_number (encrypted, with a hash for exact search), issued_on, expires_on, storage_key, file_name, size | Index on expires_on |
| `salaries` | employee_id, basic, housing, transport, other, effective_from, recorded_by | (employee_id, effective_from) unique. Encrypted |
| `leave_types` | code, label, days_per_year, counts, is_verified | code unique |
| `leave_requests` | number, employee_id, type, from, to, days, note (encrypted), status, requested_by, decided_by, decided_at, rejection_reason | Index on (employee_id, from) |
| `payrolls` * | number, month, status, submitted_at, approved_by, approved_at, returned_by, returned_at, return_reason, paid_on, paid_by, payment_reference | month unique |
| `payroll_preparers` | payroll_id, user_id | Unique pair. Nobody in it may approve |
| `payroll_lines` | payroll_id, employee_id, basic, housing, transport, other, addition, addition_note, deduction, deduction_note | (payroll_id, employee_id) unique. Encrypted. Fixed from the submission on |
| `document_templates` * | number, name, description, category, language, title, paragraphs, is_active, updated_by | number unique |
| `activities` | subject_type, subject_id, client_id, matter_id, text, by, at | The history that people read. Insert only |
| `audit_log` | user_id, action, subject, before, after, ip, at | For control. Insert only, separate from `activities` |
| `notifications` | user_id, type, matter_id, title, body, url, read_at | One row for each person |
| `idempotency_keys` | user_id, path, key, request_hash, status, body, expires_at | (user_id, path, key) unique |

## 3. Enums

<!-- enums -->

| Enum | Values |
| --- | --- |
| AccountType | `asset`, `liability`, `equity`, `revenue`, `expense` |
| AdvocatePaymentMethod | `bank_transfer`, `cheque`, `cash` |
| CaseLevel | `first_instance`, `appeal`, `cassation`, `execution`, `arbitration` |
| CaseStatus | `preparing`, `filed`, `ongoing`, `reserved`, `judged`, `closed` |
| CheckStatus | `open`, `clear`, `conflict`, `partner_review` |
| ClientRole | `claimant`, `defendant` |
| ClientSource | `referral`, `website`, `existing_client`, `event`, `other` |
| ClientStatus | `active`, `archived` |
| ClientType | `individual`, `company` |
| ClosingItem | `work`, `documents`, `invoices`, `funds`, `client` |
| CreditKind | `price_changed`, `tax_error`, `cancelled`, `returned`, `supply_changed`, `volume_discount` |
| DeadlineStatus | `open`, `completed` |
| Decision | `clear`, `conflict`, `partner_review` |
| Department | `legal`, `finance`, `hr`, `operations` |
| DiscountType | `none`, `percent`, `amount` |
| DocumentCategory | `contract`, `pleading`, `judgment`, `evidence`, `correspondence`, `identity`, `finance`, `other` |
| DocumentStatus | `draft`, `in_review`, `approved`, `signed`, `expired` |
| DueState | `overdue`, `today`, `later`, `null` |
| EInvoiceStatus | `not_required`, `not_sent`, `pending`, `accepted`, `rejected` |
| Emirate | `abu_dhabi`, `ajman`, `dubai`, `fujairah`, `ras_al_khaimah`, `sharjah`, `umm_al_quwain` |
| EmployeeDocumentType | `passport`, `visa`, `emirates_id`, `work_permit`, `professional_licence`, `medical_insurance`, `employment_contract`, `other` |
| EntrySource | `manual`, `invoice`, `payment`, `credit_note`, `client_expense`, `office_expense`, `client_funds`, `advocate_payment`, `payroll` |
| EntryStatus | `draft`, `posted`, `reversed` |
| Exemption | `consumer`, `before_start` |
| ExpiryState | `expired`, `expiring`, `valid` |
| FeeBasis | `fixed`, `per_hearing`, `per_stage` |
| FeeType | `hourly`, `fixed`, `milestone`, `retainer` |
| FileKind | `pdf`, `image`, `other` |
| HearingResult | `heard`, `adjourned`, `reserved`, `judgment` |
| HearingState | `scheduled`, `needs_update`, `held`, `adjourned` |
| IdType | `emirates_id`, `passport` |
| InvoiceStatus | `draft`, `issued`, `partially_paid`, `paid`, `overdue`, `credited`, `cancelled` |
| JudgmentOutcome | `won`, `lost`, `partial`, `settled` |
| KycDocumentKey | `id_document`, `proof_of_address`, `source_of_funds`, `trade_licence`, `memorandum`, `signatory_id`, `owner_ids`, `vat_certificate` |
| KycStatus | `pending`, `approved`, `rejected`, `expired` |
| LeaveStatus | `pending`, `approved`, `rejected`, `withdrawn` |
| LeaveTypeCode | `annual`, `sick`, `unpaid`, `compassionate` |
| LicenceAuthority | `det`, `difc`, `dmcc`, `jafza`, `dafza`, `dda`, `adgm`, `other` |
| LicenceState | `valid`, `expiring`, `expired` |
| LineKind | `time`, `expense`, `fixed`, `milestone`, `retainer`, `other` |
| MatchLevel | `exact`, `strong`, `possible` |
| MatchRole | `client`, `opponent`, `related_party` |
| MatterStatus | `draft`, `conflict_review`, `active`, `on_hold`, `closed` |
| MatterType | `litigation`, `contract`, `advisory`, `company_formation`, `arbitration` |
| MovementStatus | `pending`, `posted`, `rejected` |
| MovementType | `deposit`, `disbursement`, `refund`, `transfer`, `reversal` |
| PartyRelation | `counterparty`, `guarantor`, `shareholder`, `family_member`, `insurer`, `witness`, `other` |
| PartyRole | `opponent`, `related_party` |
| PaymentMeans | `bank_transfer`, `cheque`, `card`, `cash` |
| PayrollStatus | `draft`, `submitted`, `approved`, `paid` |
| PortalInvoiceStatus | `due`, `partially_paid`, `overdue`, `paid`, `credited` |
| QuotationStatus | `draft`, `sent`, `accepted`, `declined`, `expired`, `converted` |
| RequestType | `deposit`, `disbursement`, `refund`, `transfer` |
| RequirementKey | `setup`, `conflict_check`, `client_kyc` |
| RiskLevel | `low`, `medium`, `high` |
| Role | `admin`, `partner`, `consultant`, `accountant`, `hr`, `client` |
| ScreeningStatus | `not_started`, `in_progress`, `clear`, `potential_match` |
| SearchType | `client`, `matter`, `case`, `hearing`, `deadline`, `advocate`, `invoice`, `document`, `task`, `entry`, `employee` |
| SettingsArea | `users`, `roles`, `tax`, `e_invoicing`, `templates`, `firm` |
| Side | `debit`, `credit` |
| SpokenLanguage | `ar`, `en`, `fr`, `ur`, `hi` |
| StoredDocumentStatus | `draft`, `in_review`, `approved`, `signed` |
| TaskPriority | `low`, `normal`, `high`, `urgent` |
| TaskStatus | `todo`, `in_progress`, `in_review`, `done` |
| TimeStatus | `draft`, `submitted`, `approved`, `rejected`, `billed` |
| Urgency | `overdue`, `day_1`, `day_3`, `day_7`, `day_14`, `later` |
| UserStatus | `active`, `invited`, `disabled` |
| Verification | `unverified`, `verified` |

<!-- /enums -->

Courts, circuits, case types, hearing types, deadline events, licence authorities of advocates and tax categories are lists of the API and not enums. The frontend has no fixed list of them. The kinds of leave are fixed, but their names, days and way of counting come from `GET /leave-types`.

## 4. Status transitions

Every step not listed here is refused with 409. Whatever belongs to a matter also needs access to it, except where `API-CONTRACT.md` says otherwise. The roles are the default ones of section 5.

### Matters

<!-- matter-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| draft | conflict_review | admin, partner, consultant | The details, the opponent of a dispute and the fee agreement are complete. | `POST /matters/{id}/status` |
| draft | active | admin, partner, consultant | The details, the opponent of a dispute and the fee agreement are complete. The latest conflict check is clear and covers the present names. The KYC of the client is approved and not expired. | `POST /matters/{id}/status` |
| draft | closed | admin, partner, consultant | All five points of the checklist are ticked, with a closing note of at least 10 characters. | `POST /matters/{id}/status` |
| conflict_review | draft | admin, partner, consultant | Any time. | `POST /matters/{id}/status` |
| conflict_review | active | admin, partner, consultant | The details, the opponent of a dispute and the fee agreement are complete. The latest conflict check is clear and covers the present names. The KYC of the client is approved and not expired. | `POST /matters/{id}/status` |
| conflict_review | closed | admin, partner, consultant | All five points of the checklist are ticked, with a closing note of at least 10 characters. | `POST /matters/{id}/status` |
| active | on_hold | admin, partner, consultant | Any time. | `POST /matters/{id}/status` |
| active | closed | admin, partner, consultant | All five points of the checklist are ticked, with a closing note of at least 10 characters. | `POST /matters/{id}/status` |
| on_hold | active | admin, partner, consultant | The details, the opponent of a dispute and the fee agreement are complete. The latest conflict check is clear and covers the present names. The KYC of the client is approved and not expired. | `POST /matters/{id}/status` |
| on_hold | closed | admin, partner, consultant | All five points of the checklist are ticked, with a closing note of at least 10 characters. | `POST /matters/{id}/status` |

<!-- /matter-transitions -->

A closed matter is final. Its details, documents, tasks and cases can be read but no longer changed, and no time can be added. Billing and client funds stay open, so that the last invoice can be issued and paid and money can be returned.

### KYC

<!-- kyc-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| pending, rejected, approved or expired | approved | admin, partner | No blocker: documents complete and valid, risk rated, screening clear. | `POST /clients/{id}/kyc/decision` |
| any | rejected | admin, partner | With a reason. | `POST /clients/{id}/kyc/decision` |
| approved | pending | admin, partner, consultant | The name or the identity details changed. | `PUT /clients/{id}` |
| approved | pending | admin, partner, consultant | The risk or PEP flag changed, or something required is missing. | `PUT /clients/{id}/kyc` |
| approved | expired | the server | The day after a required document expires. | – |

<!-- /kyc-transitions -->

### Conflict checks

<!-- conflict-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | open | admin, partner, consultant | The result and its matches are a snapshot. | `POST /conflict-checks` |
| open | clear or conflict | admin, partner, consultant | The user may see every matter in the matches. | `POST /conflict-checks/{id}/decision` |
| open | partner_review | admin, partner, consultant | Always possible. | `POST /conflict-checks/{id}/decision` |
| partner_review | clear or conflict | admin, partner, consultant | Also needs `conflicts.approve`. | `POST /conflict-checks/{id}/decision` |

<!-- /conflict-transitions -->

`outdated` is not a status. The answer says so when the names on the matter have changed since the check.

### Cases

The status belongs to the current level. Earlier levels keep the one they ended with.

<!-- case-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| preparing | filed | admin, partner, consultant | An advocate with a licence that has not expired is assigned. Case number, year and filing date are given. | `POST /cases/{id}/status` |
| preparing | closed | admin, partner, consultant | With a note of at least 10 characters. The matter is not closed. | `POST /cases/{id}/status` |
| filed | ongoing | admin, partner, consultant | The matter is not closed. The outcome of a hearing also does this. | `POST /cases/{id}/status` |
| filed | closed | admin, partner, consultant | With a note of at least 10 characters. The matter is not closed. | `POST /cases/{id}/status` |
| ongoing | reserved | admin, partner, consultant | The matter is not closed. The outcome of a hearing also does this, also from `filed`. | `POST /cases/{id}/status` |
| ongoing | closed | admin, partner, consultant | With a note of at least 10 characters. The matter is not closed. | `POST /cases/{id}/status` |
| reserved | ongoing | admin, partner, consultant | The matter is not closed. The outcome of a hearing also does this. | `POST /cases/{id}/status` |
| reserved | closed | admin, partner, consultant | With a note of at least 10 characters. The matter is not closed. | `POST /cases/{id}/status` |
| judged | closed | admin, partner, consultant | With a note of at least 10 characters. The matter is not closed. | `POST /cases/{id}/status` |

Only a recorded judgment leads to `judged`:

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| filed, ongoing or reserved | judged | admin, partner, consultant | The level is not an execution and has no judgment yet. | `POST /cases/{id}/judgments` |

A judged level can be followed by another one, which starts as `preparing`:

| Level | Can be followed by |
| --- | --- |
| first_instance | appeal, execution |
| appeal | cassation, execution |
| cassation | execution |
| arbitration | execution |
| execution | none |

<!-- /case-transitions -->

### Invoices

`draft` and `cancelled` are stored. The others follow from the balance and the due date.

<!-- invoice-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | draft | admin, partner, accountant | At least one line. Every item is still free to bill. | `POST /billing/invoices` |
| – | draft | admin, partner, accountant | The quotation is accepted. | `POST /billing/quotations/{id}/convert` |
| draft | issued | admin, partner | All time on it is approved and not billed. The invoice is locked from here on. | `POST /billing/invoices/{id}/issue` |
| draft | cancelled | admin, partner, accountant | With a reason. The number stays on record. | `POST /billing/invoices/{id}/cancel` |
| issued, partially_paid or overdue | partially_paid or paid | admin, partner, accountant | At most the balance. The new status follows from the balance. | `POST /billing/invoices/{id}/payments` |
| issued, partially_paid or overdue | partially_paid or paid | admin, partner | An approved transfer from client funds. Undoing it goes the other way. | `POST /client-funds/movements/{id}/approve` |
| any issued state | credited or paid | admin, partner | When nothing is left to pay: `credited` if nothing was paid, otherwise `paid`. | `POST /billing/invoices/{id}/credit-notes` |
| issued or partially_paid | overdue | the server | The day after the due date, while there is a balance. | – |

<!-- /invoice-transitions -->

### E-invoices

Of an issued invoice or a credit note. People record these steps by hand. A real connection would do them by itself, see point 15 of section 10.

<!-- e-invoice-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | not_sent | admin, partner | The start date has come, and the client is a company or a person in business. | `POST /billing/invoices/{id}/issue` |
| – | not_required | admin, partner | The client is a private person, or the start date has not come. This never changes afterwards. | `POST /billing/invoices/{id}/issue` |
| – | not_sent or not_required | admin, partner | It follows its invoice. | `POST /billing/invoices/{id}/credit-notes` |
| not_sent or rejected | pending | admin, partner, accountant | No detail of the two sides is missing. For a credit note, the e-invoice of its invoice is accepted. | `POST /e-invoices/{id}/submissions` |
| pending | accepted or rejected | admin, partner, accountant | With the day of the answer. A rejection has a reason. | `POST /e-invoices/{id}/answer` |
| accepted or rejected | rejected or accepted | admin, partner, accountant | To correct a mistake, until a credit note for the invoice has been sent. | `POST /e-invoices/{id}/answer` |

<!-- /e-invoice-transitions -->

### Quotations

<!-- quotation-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | draft | admin, partner, accountant | At least one line. | `POST /billing/quotations` |
| draft | sent | admin, partner, accountant | Still valid. | `POST /billing/quotations/{id}/send` |
| sent | accepted or declined | admin, partner, accountant | Still valid. The answer of the client. | `POST /billing/quotations/{id}/decision` |
| accepted | converted | admin, partner, accountant | Once. Makes a draft invoice. | `POST /billing/quotations/{id}/convert` |
| draft or sent | expired | the server | The day after `valid_until`. An expired draft can get a new date. | – |

<!-- /quotation-transitions -->

### Time entries

<!-- time-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | draft | partner, consultant | The matter is active or on hold. | `POST /time-entries` |
| – | draft | partner, consultant | A timer is running. | `POST /timer/stop` |
| draft or rejected | submitted | partner, consultant | One’s own entry, with a description. | `POST /time-entries/submit` |
| submitted | approved | admin, partner | Never one’s own entry. | `POST /time-entries/approve` |
| submitted | rejected | admin, partner | Never one’s own entry. With a reason. | `POST /time-entries/{id}/reject` |
| rejected | draft | partner, consultant | One’s own entry. | `PUT /time-entries/{id}` |
| approved | billed | admin, partner | The entry is on the invoice. | `POST /billing/invoices/{id}/issue` |

<!-- /time-transitions -->

### Legal deadlines

<!-- deadline-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | open, unverified | admin, partner, consultant | The case is not closed. | `POST /deadlines` |
| – | open, unverified | admin, partner, consultant | Suggested after a judgment and chosen by a person. | `POST /cases/{id}/judgments/{judgmentId}/deadlines` |
| open, unverified | open, verified | partner, consultant | By a lawyer. | `POST /deadlines/{id}/verify` |
| open, verified | open, unverified | admin, partner, consultant | Any change of a date, with a reason. | `POST /deadlines/{id}/dates` |
| open | completed | admin, partner, consultant | With a note or proof. Verified or not. Final. | `POST /deadlines/{id}/complete` |

<!-- /deadline-transitions -->

### Client funds

<!-- fund-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | posted | admin, partner, accountant | A deposit. | `POST /client-funds/movements` |
| – | pending | admin, partner, accountant | A disbursement, refund or transfer that the balance covers. | `POST /client-funds/movements` |
| – | pending | admin, partner, accountant | A reversal of a posted movement that has none. | `POST /client-funds/movements/{id}/reverse` |
| pending | posted | admin, partner | Never by the person who asked for it. Every rule is checked again. | `POST /client-funds/movements/{id}/approve` |
| pending | rejected | admin, partner | Never by the person who asked for it. With a reason. | `POST /client-funds/movements/{id}/reject` |

<!-- /fund-transitions -->

### Journal entries

Only entries that a person typed. An entry that comes from a document follows that document, and is corrected there.

<!-- journal-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | draft | admin, partner, accountant | At least two lines, on active accounts that are no control accounts. A day in an open month, not in the future. | `POST /accounting/entries` |
| draft | posted | admin, partner, accountant | Debits equal credits. Every rule of the draft is checked again. The entry is locked from here on. | `POST /accounting/entries/{id}/post` |
| draft | deleted | admin, partner, accountant | Any time. | `DELETE /accounting/entries/{id}` |
| posted | reversed | admin, partner, accountant | Once, with a reason, and never a reversal itself. It makes a second entry that is posted at once. | `POST /accounting/entries/{id}/reverse` |

<!-- /journal-transitions -->

### Office expenses

<!-- expense-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | recorded | admin, partner, accountant | A day in an open month, not in the future. It is in the books at once. | `POST /accounting/expenses` |
| recorded | reversed | admin, partner, accountant | Once, with a reason. The reversal is dated today. | `POST /accounting/expenses/{id}/reverse` |

<!-- /expense-transitions -->

### Invoices of suppliers

`refused` is stored. `paid` follows from an office expense that was made from the invoice and is not reversed.

<!-- supplier-invoice-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | open | admin, partner, accountant | The supplier has no other invoice with this number that was not refused. | `POST /accounting/supplier-invoices` |
| open | paid | admin, partner, accountant | A day in an open month, not in the future and not before the invoice. It makes an office expense. | `POST /accounting/supplier-invoices/{id}/payment` |
| open | refused | admin, partner, accountant | With a reason. Final. | `POST /accounting/supplier-invoices/{id}/refuse` |
| paid | open | admin, partner, accountant | The office expense that paid it is reversed. | `POST /accounting/expenses/{id}/reverse` |

<!-- /supplier-invoice-transitions -->

### Months of the books

<!-- month-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| open | closed | admin, partner | It has ended and follows the last closed month. It has no draft entries, and its payroll is approved if there is one. | `POST /accounting/periods/close` |
| closed | open | admin, partner | Only the last closed month, with a reason. | `POST /accounting/periods/reopen` |

<!-- /month-transitions -->

### Leave

<!-- leave-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | pending | admin, partner, consultant, accountant, hr | Within the employment and one calendar year, with no other leave on these days, and with enough days left. | `POST /me/leave` |
| – | pending | hr | The same, in the name of an employee. | `POST /hr/leave` |
| pending | approved | partner, hr | Never one’s own leave, or a request one made for somebody else. Enough days are still left. | `POST /hr/leave/{id}/decision` |
| pending | rejected | partner, hr | Never one’s own leave, or a request one made for somebody else. With a reason. | `POST /hr/leave/{id}/decision` |
| pending or approved | withdrawn | admin, partner, consultant, accountant, hr | One’s own leave, or a request one made for somebody else. Approved leave only until the day before it begins. | `POST /me/leave/{id}/withdraw` |

<!-- /leave-transitions -->

### Payroll

<!-- payroll-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | draft | hr | One for each month. Not for a month to come or a closed one, and somebody has a salary in it. | `POST /hr/payroll` |
| draft | submitted | hr | The amounts are fixed. | `POST /hr/payroll/{id}/submit` |
| submitted | draft | partner | Never by somebody who prepared it. With a reason. The amounts follow the salaries again. | `POST /hr/payroll/{id}/return` |
| submitted | approved | partner | Never by somebody who prepared it. The month is open. The payroll is locked from here on. | `POST /hr/payroll/{id}/approve` |
| approved | paid | hr | With a reference and the day of the payment, from the approval to today and in an open month. | `POST /hr/payroll/{id}/pay` |

<!-- /payroll-transitions -->

### Accounts of people

<!-- account-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | invited | admin | The email is not used by another account. | `POST /settings/users` |
| invited | active | the person | When the person signs in for the first time. | `POST /auth/two-factor` |
| active or invited | disabled | admin | Never oneself, and never the last active administrator. | `POST /settings/users/{id}/deactivate` |
| disabled | active or invited | admin | Back to what it was before. | `POST /settings/users/{id}/activate` |

<!-- /account-transitions -->

### Document templates

<!-- template-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | in use | admin | Only known fields stand between double braces. | `POST /settings/templates` |
| in use | retired | admin | Any time. Documents that were made from it stay as they are. | `POST /settings/templates/{id}/status` |
| retired | in use | admin | Any time. | `POST /settings/templates/{id}/status` |

<!-- /template-transitions -->

### Tax rates

<!-- rate-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| – | planned | admin | It starts tomorrow or later. Not for a category that is zero by what it means. | `POST /settings/tax-rates` |
| planned | deleted | admin | Until the day before it starts. | `DELETE /settings/tax-rates/{id}` |
| planned | current | the server | On its first day. | – |
| current | past | the server | On the first day of the next rate. It stays on record. | – |

<!-- /rate-transitions -->

### Documents

<!-- document-transitions -->

| From | To | Who | When | Request |
| --- | --- | --- | --- | --- |
| draft | in_review | admin, partner, consultant | The document is not archived and its matter is not closed. | `POST /documents/{id}/status` |
| in_review | draft | admin, partner, consultant | As above. A new or restored version also does this. | `POST /documents/{id}/status` |
| in_review | approved | admin, partner, consultant | As above. | `POST /documents/{id}/status` |
| approved | draft | admin, partner, consultant | As above. A new or restored version also does this. | `POST /documents/{id}/status` |
| approved | signed | admin, partner, consultant | As above. A signed document is final. | `POST /documents/{id}/status` |

<!-- /document-transitions -->

### Tasks

Any status can follow any other, for everybody who may change the task, while the matter is open.

## 5. Permissions

`GET /auth/me` answers with the permissions of the role. The interface only looks at those, never at the role. The names have to stay the same.

**An administrator can change what a role may do.** The tables below are the default, which a new installation starts with. A change counts from the next request. These permissions cannot be changed, also not by an administrator:

| Permission | Fixed for | Why |
| --- | --- | --- |
| All of them | client | Clients use their portal and nothing else |
| `portal.view` | everybody else | The same |
| `dashboard.view` | everybody | It is the start page of the staff |
| `settings.*` | everybody | Nobody can give themselves the settings, or lock everybody out |
| `hr.salaries`, `payroll.*` | everybody | Salaries stay with HR and the partner who approves payroll |
| `deadlines.verify`, `time.record` | everybody but partners and consultants | Only they do this work |

A permission to change something needs the one to see it, such as `billing.manage` and `billing.view`. `kyc.approve` needs `clients.view`, `leave.approve` needs `hr.view`, and `deadline_rules.manage` needs `deadlines.view`.

### Roles and permissions by default

<!-- permission-matrix -->

| Permission | admin | partner | consultant | accountant | hr | client |
| --- | --- | --- | --- | --- | --- | --- |
| `dashboard.view` | yes | yes | yes | yes | yes | – |
| `clients.view` | yes | yes | yes | yes | – | – |
| `clients.manage` | yes | yes | yes | – | – | – |
| `kyc.approve` | yes | yes | – | – | – | – |
| `conflicts.view` | yes | yes | yes | – | – | – |
| `conflicts.run` | yes | yes | yes | – | – | – |
| `conflicts.approve` | yes | yes | – | – | – | – |
| `matters.view` | yes | yes | yes | yes | – | – |
| `matters.manage` | yes | yes | yes | – | – | – |
| `matters.view_confidential` | yes | yes | – | – | – | – |
| `cases.view` | yes | yes | yes | – | – | – |
| `cases.manage` | yes | yes | yes | – | – | – |
| `cases.reassign` | yes | yes | – | – | – | – |
| `deadlines.view` | yes | yes | yes | – | – | – |
| `deadlines.manage` | yes | yes | yes | – | – | – |
| `deadlines.verify` | – | yes | yes | – | – | – |
| `deadline_rules.manage` | yes | yes | – | – | – | – |
| `advocates.view` | yes | yes | yes | yes | – | – |
| `advocates.manage` | yes | yes | – | – | – | – |
| `advocates.pay` | yes | yes | – | yes | – | – |
| `documents.view` | yes | yes | yes | yes | – | – |
| `documents.manage` | yes | yes | yes | – | – | – |
| `documents.view_confidential` | yes | yes | – | – | – | – |
| `tasks.view` | yes | yes | yes | – | – | – |
| `tasks.manage` | yes | yes | yes | – | – | – |
| `tasks.view_all` | yes | yes | – | – | – | – |
| `time.view` | yes | yes | yes | yes | – | – |
| `time.record` | – | yes | yes | – | – | – |
| `time.view_all` | yes | yes | – | yes | – | – |
| `time.approve` | yes | yes | – | – | – | – |
| `billing.view` | yes | yes | – | yes | – | – |
| `billing.manage` | yes | yes | – | yes | – | – |
| `billing.approve` | yes | yes | – | – | – | – |
| `client_funds.view` | yes | yes | – | yes | – | – |
| `client_funds.manage` | yes | yes | – | yes | – | – |
| `client_funds.approve` | yes | yes | – | – | – | – |
| `accounting.view` | yes | yes | – | yes | – | – |
| `accounting.manage` | yes | yes | – | yes | – | – |
| `accounting.close` | yes | yes | – | – | – | – |
| `hr.view` | yes | yes | – | – | yes | – |
| `hr.manage` | – | – | – | – | yes | – |
| `hr.salaries` | – | yes | – | – | yes | – |
| `payroll.manage` | – | – | – | – | yes | – |
| `payroll.approve` | – | yes | – | – | – | – |
| `leave.request` | yes | yes | yes | yes | yes | – |
| `leave.approve` | – | yes | – | – | yes | – |
| `settings.view` | yes | – | – | – | – | – |
| `settings.manage` | yes | – | – | – | – | – |
| `portal.view` | – | – | – | – | – | yes |

<!-- /permission-matrix -->

### Roles and actions by default

Every request that changes something, and the previews that only calculate. Reading needs the `….view` permission of the module. The limits for single records are in section 6 and at each endpoint in `API-CONTRACT.md`.

<!-- action-matrix -->

| Module | Action | Permission | admin | partner | consultant | accountant | hr | client |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Clients and KYC | Adds a client | `clients.manage` | yes | yes | yes | – | – | – |
| Clients and KYC | Changes the details of a client | `clients.manage` | yes | yes | yes | – | – | – |
| Clients and KYC | Archives a client | `clients.manage` | yes | yes | yes | – | – | – |
| Clients and KYC | Takes a client out of the archive | `clients.manage` | yes | yes | yes | – | – | – |
| Clients and KYC | Saves the risk rating, the screening result and the documents received | `clients.manage` | yes | yes | yes | – | – | – |
| Clients and KYC | Approves or rejects the KYC file | `kyc.approve` | yes | yes | – | – | – | – |
| Clients and KYC | Adds a contact person | `clients.manage` | yes | yes | yes | – | – | – |
| Clients and KYC | Changes a contact person | `clients.manage` | yes | yes | yes | – | – | – |
| Clients and KYC | Removes a contact person | `clients.manage` | yes | yes | yes | – | – | – |
| Conflict checks | Runs a check for one name, or for everybody involved in a matter | `conflicts.run` | yes | yes | yes | – | – | – |
| Conflict checks | Records the decision on a check | `conflicts.run` | yes | yes | yes | – | – | – |
| Matters | Creates a draft for a client | `matters.manage` | yes | yes | yes | – | – | – |
| Matters | Saves one part of a matter | `matters.manage` | yes | yes | yes | – | – | – |
| Matters | Moves a matter to another status | `matters.manage` | yes | yes | yes | – | – | – |
| Matters | Adds an opponent or a related party | `matters.manage` | yes | yes | yes | – | – | – |
| Matters | Changes a party | `matters.manage` | yes | yes | yes | – | – | – |
| Matters | Removes a party | `matters.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Makes a folder under a client or a matter | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Files an uploaded file as a document | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Changes the details of a document | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Moves a document to another status | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Adds an uploaded file as the newest version | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Makes an older version the newest one, as a copy | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Shares a document with the client, or takes that back | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Archives a document | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Takes a document out of the archive | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Fills a template in without saving it | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Fills a template in and files the result as a Word document | `documents.manage` | yes | yes | yes | – | – | – |
| Documents and uploads | Starts an upload | `documents.manage` or `accounting.manage` or `hr.manage` | yes | yes | yes | yes | yes | – |
| Documents and uploads | Sends the next part of a file | `documents.manage` or `accounting.manage` or `hr.manage` | yes | yes | yes | yes | yes | – |
| Documents and uploads | Drops an upload that nothing uses | `documents.manage` or `accounting.manage` or `hr.manage` | yes | yes | yes | yes | yes | – |
| Tasks | Adds a task | `tasks.manage` | yes | yes | yes | – | – | – |
| Tasks | Changes a task and its checklist | `tasks.manage` | yes | yes | yes | – | – | – |
| Tasks | Moves a task to any other status | `tasks.manage` | yes | yes | yes | – | – | – |
| Tasks | Ticks an item of the checklist, or takes the tick away | `tasks.manage` | yes | yes | yes | – | – | – |
| Tasks | Adds a comment | `tasks.manage` | yes | yes | yes | – | – | – |
| Tasks | Attaches a document of the same matter | `tasks.manage` | yes | yes | yes | – | – | – |
| Tasks | Takes a document off the task | `tasks.manage` | yes | yes | yes | – | – | – |
| Time | Starts a timer | `time.record` | – | yes | yes | – | – | – |
| Time | Stops the timer and saves the time as a draft entry | `time.record` | – | yes | yes | – | – | – |
| Time | Drops the running timer without saving anything | `time.record` | – | yes | yes | – | – | – |
| Time | Adds a draft entry for the user | `time.record` | – | yes | yes | – | – | – |
| Time | Changes a draft or rejected entry | `time.record` | – | yes | yes | – | – | – |
| Time | Deletes a draft or rejected entry | `time.record` | – | yes | yes | – | – | – |
| Time | Sends entries for approval | `time.record` | – | yes | yes | – | – | – |
| Time | Approves submitted entries | `time.approve` | yes | yes | – | – | – | – |
| Time | Sends an entry back with a reason | `time.approve` | yes | yes | – | – | – | – |
| Billing | Works out lines and totals of an invoice, a quotation or a credit note without saving | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Saves a draft invoice | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Changes a draft invoice | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Issues a draft | `billing.approve` | yes | yes | – | – | – | – |
| Billing | Cancels a draft | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Records money received for an issued invoice | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Issues a credit note against an issued invoice | `billing.approve` | yes | yes | – | – | – | – |
| Billing | Saves a draft quotation | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Changes a draft quotation | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Marks a draft quotation as sent | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Records the answer of the client to a sent quotation | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Makes a draft invoice from an accepted quotation | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Records an expense | `billing.manage` | yes | yes | – | yes | – | – |
| Billing | Changes an expense that is on no invoice | `billing.manage` | yes | yes | – | yes | – | – |
| E-invoicing | Records that a person sent it through the provider | `billing.manage` | yes | yes | – | yes | – | – |
| E-invoicing | Records the answer that came back for the last attempt | `billing.manage` | yes | yes | – | yes | – | – |
| Client funds | Records a deposit, or asks for money to go out | `client_funds.manage` | yes | yes | – | yes | – | – |
| Client funds | Approves and posts a pending movement | `client_funds.approve` | yes | yes | – | – | – | – |
| Client funds | Rejects a pending movement | `client_funds.approve` | yes | yes | – | – | – | – |
| Client funds | Asks for a posted movement to be undone | `client_funds.manage` | yes | yes | – | yes | – | – |
| Court cases | Adds a case to a matter, with the status `preparing` | `cases.manage` | yes | yes | yes | – | – | – |
| Court cases | Changes the details of the case and of its current level | `cases.manage` | yes | yes | yes | – | – | – |
| Court cases | Assigns an advocate, or replaces the present one | `cases.manage` | yes | yes | yes | – | – | – |
| Court cases | Moves the current level to another status | `cases.manage` | yes | yes | yes | – | – | – |
| Court cases | Takes a judged case to the next court level | `cases.manage` | yes | yes | yes | – | – | – |
| Court cases | Records the judgment of the current level | `cases.manage` | yes | yes | yes | – | – | – |
| Court cases | Answers the deadlines suggested after a judgment | `cases.manage` | yes | yes | yes | – | – | – |
| Court cases | Files an upload as a document of the matter of the case | `cases.manage` | yes | yes | yes | – | – | – |
| Hearings | Who is already busy at a time | `cases.manage` | yes | yes | yes | – | – | – |
| Hearings | Adds a hearing to a case | `cases.manage` | yes | yes | yes | – | – | – |
| Hearings | Changes a hearing without an outcome | `cases.manage` | yes | yes | yes | – | – | – |
| Hearings | Records what happened, what has to be done, and the next hearing | `cases.manage` | yes | yes | yes | – | – | – |
| Hearings | Turns a required action into a task | `cases.manage` | yes | yes | yes | – | – | – |
| Legal deadlines | What each rule would give for an event on a date | `deadlines.manage` | yes | yes | yes | – | – | – |
| Legal deadlines | Adds a deadline, from a rule or with dates set by the court | `deadlines.manage` | yes | yes | yes | – | – | – |
| Legal deadlines | A lawyer confirms the dates | `deadlines.verify` | – | yes | yes | – | – | – |
| Legal deadlines | The due date that the rule of the deadline gives for another start | `deadlines.manage` | yes | yes | yes | – | – | – |
| Legal deadlines | Changes the dates, with a reason | `deadlines.manage` | yes | yes | yes | – | – | – |
| Legal deadlines | Gives the deadline to another lawyer | `cases.reassign` | yes | yes | – | – | – | – |
| Legal deadlines | Marks the deadline as done, with a note or proof | `deadlines.manage` | yes | yes | yes | – | – | – |
| Legal deadlines | Adds a rule | `deadline_rules.manage` | yes | yes | – | – | – | – |
| Legal deadlines | Changes a rule | `deadline_rules.manage` | yes | yes | – | – | – | – |
| External advocates | Adds an advocate | `advocates.manage` | yes | yes | – | – | – | – |
| External advocates | Changes an advocate, such as a renewed licence | `advocates.manage` | yes | yes | – | – | – | – |
| External advocates | Records what was agreed for one case | `advocates.manage` | yes | yes | – | – | – | – |
| External advocates | Records a payment by the firm to an advocate | `advocates.pay` | yes | yes | – | yes | – | – |
| External advocates | Adds a paper of the advocate, such as a copy of the licence | `advocates.manage` | yes | yes | – | – | – | – |
| Accounting | Adds an account, or a heading for others | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Changes the names of an account, or its number while nothing uses it | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Takes an account out of use, or puts it back | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Deletes an account that nothing has used | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Adds up the lines of an entry without saving | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Saves a draft entry | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Changes a draft entry | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Deletes a draft entry | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Posts a draft entry | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Corrects a posted entry with a second one that turns its sides around | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Works out the VAT and the total of an office expense without saving | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Records an office expense and posts it | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Takes an office expense back | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Enters an invoice of a supplier | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Changes an open invoice of a supplier | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Records the payment of the whole invoice | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Marks an invoice that will not be paid, such as one with a mistake | `accounting.manage` | yes | yes | – | yes | – | – |
| Accounting | Closes a month | `accounting.close` | yes | yes | – | – | – | – |
| Accounting | Opens the last closed month again | `accounting.close` | yes | yes | – | – | – | – |
| HR | Adds an employee, with or without an account | `hr.manage` | – | – | – | – | yes | – |
| HR | Changes an employee, or records the last day | `hr.manage` | – | – | – | – | yes | – |
| HR | Records a new salary from the first day of a month | `hr.manage` and `hr.salaries` | – | – | – | – | yes | – |
| HR | Adds a paper to an employee | `hr.manage` | – | – | – | – | yes | – |
| HR | Changes a paper, such as a renewed visa | `hr.manage` | – | – | – | – | yes | – |
| HR | Counts the days of leave for an employee, and what is left afterwards | `hr.manage` | – | – | – | – | yes | – |
| HR | Asks for leave in the name of an employee | `hr.manage` | – | – | – | – | yes | – |
| HR | Approves or rejects a leave request | `leave.approve` | – | yes | – | – | yes | – |
| HR | Prepares the payroll of a month | `payroll.manage` | – | – | – | – | yes | – |
| HR | Sets the addition and the deduction of one person for this month | `payroll.manage` | – | – | – | – | yes | – |
| HR | Sends a draft payroll for approval, and fixes its amounts | `payroll.manage` | – | – | – | – | yes | – |
| HR | Approves a submitted payroll | `payroll.approve` | – | yes | – | – | – | – |
| HR | Sends a submitted payroll back with a reason | `payroll.approve` | – | yes | – | – | – | – |
| HR | Records that an approved payroll was paid | `payroll.manage` | – | – | – | – | yes | – |
| HR | Counts the days of one’s own leave, and what is left afterwards | `leave.request` | yes | yes | yes | yes | yes | – |
| HR | Asks for leave for oneself | `leave.request` | yes | yes | yes | yes | yes | – |
| HR | Takes a leave request back | `leave.request` | yes | yes | yes | yes | yes | – |
| Settings and administration | Adds an account | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Changes the name, the title, the email or the role of an account | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Closes an account | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Opens a deactivated account again | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Sets the permissions of a role | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Plans a new rate for a tax category | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Drops a planned rate | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Adds a document template | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Changes a document template | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Takes a template out of use, or puts it back | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Changes the details of the firm | `settings.manage` | yes | – | – | – | – | – |
| Settings and administration | Changes the settings for e-invoices | `settings.manage` | yes | – | – | – | – | – |
| Notifications | Marks one as read | signed in | yes | yes | yes | yes | yes | yes |
| Notifications | Marks all as read | signed in | yes | yes | yes | yes | yes | yes |

<!-- /action-matrix -->

## 6. Rules the server must enforce

The interface checks many of these as well. That is only for comfort: anybody can send a request without it.

### Access

1. **Every request** checks the session, the account, the permission and the record, in this order. A deactivated account gets 401 from the next request on and cannot sign in again. The permissions of the role are read each time, because an administrator can change them.
2. **A confidential matter** is seen by its lead, its team, and those with `matters.view_confidential`. For everybody else it does not exist in: every endpoint about it, lists and their totals, filters, search results, the dashboard, calendars and printed lists, notifications, files, activity histories, conflict matches, the books, names of people and records on other pages.
3. Where money must stay correct, such as a list of invoices or the client funds, the row stays and the matter is shown as `restricted`, without id, title, description or reason.
4. **A file** gets the check of its document at each download. A document may also be confidential by itself. Then only those with `documents.view_confidential`, its author and the people of the matter may open it, and never an accountant. A link to a file expires and never replaces the check.
5. An uploaded file can only be used by the person who uploaded it.
6. Search must filter inside the query. Removing hidden rows afterwards gives away how many there are. It only looks in what the person may read, so a masked number cannot be guessed by searching for it.
7. Notifications are checked again when they are read, since a matter can become confidential later.
8. Nobody changes their own role or deactivates their own account, and one active administrator always remains. Lock the accounts while this is checked: two administrators can deactivate each other at the same moment.

### Starting work

9. **A matter becomes active** only with complete details, a fee agreement, a **clear conflict check** that covers the present names, and an **approved KYC** that has not expired. The same applies when it comes back from being on hold.
10. A conflict check may only be cleared by somebody who can see every matter in its matches. Everybody else can send it to a partner.
11. A change of the names or the identity of a client takes the KYC approval back.

### Cases

12. **A case is filed** only with an assigned advocate whose licence is valid on that day. An advocate with an expired licence cannot be newly assigned to a case or a hearing. One who is already on it stays, with a warning. Checked at the moment of saving, not from a list loaded earlier.
13. A judgment suggests deadlines but adds none. A person chooses.
14. A changed deadline needs a reason, loses its verification and keeps its history. Only a lawyer verifies.
15. A clash of hearings is a warning. The server answers 409 and accepts the same request with `confirm_clash: true`.

### Billing

16. **No double billing.** A time entry, an expense, a milestone, a fixed fee or a retainer month is on one invoice at most, drafts included. A cancelled draft frees its items. Two people who bill the same item at the same moment: one of them fails. Use a unique index or a lock, not only a check.
17. Only approved, billable time can be billed. Nobody approves their own time.
18. **No overpayment.** A payment, a transfer or a credit note is refused when it is above what is left. Lock the invoice while this is checked.
19. **An issued invoice is locked**: lines, prices, dates, client and tax rate. Corrections are made with a credit note. The details of the firm and of the client are stored with it, and with each credit note.
20. **The tax rate is the one of the supply date.** A draft whose rate no longer fits is refused with 409 when somebody issues it, so that a person sees the new total first. Only a rate for a day to come can be added or removed.
21. A cancelled draft keeps its number.

### E-invoices

22. **Whether one is needed** is decided when an invoice is issued, from the client and the start date in the settings, and does not change afterwards. A credit note follows its invoice.
23. It can be sent only while the address, the city and the emirate (or the state abroad) of both sides are known, and a credit note only after the e-invoice of its invoice was accepted. The answer cannot change any more once a credit note was sent.
24. **The printed page says what was sent.** The details of both sides are stored again with the invoice at that moment, and not later.
25. **What people typed on a line never goes into an e-invoice**, because it can say what a matter is about. The server uses general words for each kind of line. The invoice itself keeps the full text.
26. **Nothing may suggest a connection that does not exist.** Until there is one, every status is what a person recorded, and the pages say so. With one, the status comes only from the provider, and the two requests for recording it by hand go away.

### Client funds

27. **No negative balance**, for the matter it belongs to. Pending withdrawals count as gone when somebody asks for more. Check again when posting, with the balance locked.
28. **No mixing.** Money belongs to one client and one matter. A transfer can only pay an invoice of the same client and matter.
29. **No self-approval**, whatever the role.
30. **Reversal instead of editing.** A posted movement is never changed or deleted. A reversal is a new movement and needs approval too. Reversing a transfer also takes back the payment of the invoice.
31. Client money never counts as money of the firm. It has a bank account and accounts in the books of its own, is in no revenue, profit or total of assets, and the balance sheet shows it apart. Only the trial balance lists its two accounts among the others.

### Books

32. **A closed month takes nothing more.** No entry, office expense, invoice payment, client expense, client money, payment to an advocate or payroll can be dated in it, and a client expense cannot be moved out of it. Months close in order, after their end, without drafts and with their payroll approved. Lock the month while something is posted to it.
33. **A posted entry is never changed or deleted.** It balances, and it is corrected with one linked reversal.
34. Control accounts move only through their own module: unpaid invoices, client money, VAT, salaries, fees and costs of client work. A manual entry on one of them is refused.
35. **The books equal the modules** at every moment. The reconciliation report compares them. If automatic entries are stored, they are saved in the same transaction as their document.
36. The text of an automatic entry names its document, never a client or a matter.
37. **An invoice of a supplier is paid once**, as a whole. Its payment and the office expense are saved together. The same number of the same supplier is refused a second time.

### HR and payroll

38. **Salaries** are only in the answers for salaries, payroll and payslips. An employee, a list, the search, a notification, an error or a log never has an amount. The books have the total of a month.
39. **Payroll takes two people.** Nobody who prepared it, changed a line or submitted it can approve or return it, whatever their role. The amounts are fixed by the submission, and nothing changes after the approval. A salary cannot start in a month whose payroll is submitted.
40. A payslip exists once the payroll is approved. For `/me/…` the employee is always the signed-in person, never a value of the request.
41. **Nobody decides about their own leave**, or about a request they made for somebody else. The balance is checked again at the approval.
42. The kind of leave, the note and the reason of a rejection can be medical. Only HR, the approvers and the person see them. Others get neither a filter by kind nor the number of days that count, because both give the kind away.
43. Numbers of passports and other papers are masked without `hr.manage`, and their files stay closed.

### Client portal

44. **The client comes from the account**, never from the request. Whatever belongs to somebody else answers 404. A client user has no access outside the portal, except signing in and notifications.
45. Each answer is put together from its own list of fields. A new internal field must not appear by itself.
46. A confidential matter with everything on it, and a confidential document, do not exist in the portal. The same goes for drafts, cancelled invoices, notes, tasks, time entries, parties, deadlines and conflict checks.
47. A shared document is the version of the moment of sharing. Later ones stay inside the firm until somebody shares it again.

### Always

48. **Totals, discounts, VAT, balances, days of leave, ages of debts, overdue days and legal due dates are calculated on the server.** Amounts in a request that the server can work out are ignored or refused.
49. Each financial action is one database transaction: the payment, the invoice, the client money, the books, the history and the stored idempotency answer are all saved, or none of them.
50. Money is rounded to fils for each line, half up, and the totals are the sums of the lines. That is what the mock does. An accountant has to confirm it.
51. Every change writes the activity history and the audit log. Neither can be edited.

## 7. Jobs, alerts and notifications

### Scheduled jobs

Times are in Dubai. The days marked “mock” are used in the demo and should be settings.

| Job | When | What it does |
| --- | --- | --- |
| Deadline alerts | Daily, 07:30 (mock) | Tells the responsible person 14, 7, 3 and 1 days before the due date, and on the day itself as part of the last alert (mock). Once for each step. A changed date starts again |
| Overdue deadlines | Daily, 07:30 (mock) | Tells the responsible person the day after the due date, and every partner who may see the matter. An alert for an unverified deadline says so |
| Hearings | Daily | Hearings of tomorrow, and past ones without an outcome. The mock only shows them as a list, so this alert is a proposal |
| KYC expiry | Daily | From 60 days before a required document expires (mock). Afterwards the KYC counts as expired |
| Advocate licences | Daily | From 60 days before the expiry (mock), with the open cases of the advocate |
| Papers of employees | Daily, 07:15 (mock) | Tells everybody with `hr.manage` 60, 30 and 7 days before the end, and the day after it (mock). It names the person and the kind of paper, never the number |
| Contracts | Daily | A document counts as expired after its end. The list warns from 30 days before the last day for notice, and from 30 days before the end (mock) |
| Quotations | Daily, after midnight | Not needed for the status, which follows from the date. Useful for telling the person who sent it |
| Overdue invoices | Daily, after midnight | The same: the status follows from the date |
| E-invoices | Daily | What has to be sent within a few days, and what is late. The mock only shows them as a list with a filter, so this alert is a proposal |
| Accounts of people who left | Daily | An account that still works after the last day. The mock only shows a warning on the page of the employee, so this alert is a proposal |
| Uploads | Hourly | Deletes parts that nothing uses after a day |
| Idempotency keys | Daily | Deletes keys older than their storage time |
| Client funds | Nightly | Compares each stored balance with the sum of its movements and reports a difference |
| Books | Nightly | Compares them with the modules, as the reconciliation report does, and reports a difference |

Tax rates need no job: the rate follows from the date.

A job that misses its time must catch up, and running it twice must not send anything twice.

### Queued jobs

Emails such as an invitation, virus scans of uploads, files made from a template, and large exports. The answer of a request never waits for them.

### Notifications made by actions

These exist in the mock, inside the application only. Email or text messages are a decision for later.

| Event | Who gets it |
| --- | --- |
| A new task, or a task given to somebody else | The assignee, unless they did it themselves |
| Time submitted | Everybody with `time.approve`, except the person who submitted it |
| Time rejected | The person who recorded it, with the reason |
| A draft invoice created | Everybody with `billing.approve`, except the author |
| Client money waiting for approval | Everybody with `client_funds.approve`, except the person who asked |
| Leave requested | Everybody with `leave.approve`, except the person who asked. With the name and the dates, never the kind |
| Leave approved or rejected | The employee, if they have an account |
| Payroll submitted | Everybody with `payroll.approve`, except the person who submitted it. With the month, never an amount |
| Payroll approved or returned | Everybody with `payroll.manage`, except the person who did it |
| An invoice issued | The people of the client, with its number. Nobody if the matter is confidential |
| An invoice or a credit note issued that needs an e-invoice | Everybody with `billing.manage`, except the person who issued it |
| An e-invoice rejected | Everybody with `billing.manage`, except the person who recorded it |
| A document shared | The people of the client, without its title. Nobody if the matter is confidential |
| A deadline or a paper of an employee that comes closer or has ended | See above |

## 8. Build order for Laravel

Each step can go live in the frontend by itself with `VITE_REAL_MODULES` (section 9), once those it depends on are done.

| Step | Modules | Depends on | Includes |
| --- | --- | --- | --- |
| 1 | `auth`, `settings` | – | Users, invitations, roles with permissions that can change, Sanctum, two factors, `Accept-Language`, error format, audit log, idempotency keys. Firm details, tax rates, the settings for e-invoices and document templates, because later steps read them. The open work of an account stays at zero until step 5 |
| 2 | `clients` | 1 | Clients, contacts, KYC, `GET /consultants`, activity history |
| 3 | `conflicts`, `matters` | 2 | Together: the check reads the matters, and activating a matter reads the check. The rule for confidential matters, as one shared scope that everything later uses |
| 4 | `documents` | 3 | Uploads, private storage, versions, documents made from a template |
| 5 | `tasks`, `time` | 3, 4 | Tasks attach documents. Time names tasks. Hourly rates |
| 6 | `billing`, `einvoicing` | 5 | Counters, invoices, quotations, expenses, payments, credit notes. E-invoices as records that people keep by hand: they share the tables of the invoices, so both move together. The connection to a provider is a project of its own, see section 11. One shared check for a closed month, which refuses nothing until step 11 can close one |
| 7 | `funds` | 6 | Transfers pay invoices |
| 8 | `advocates`, `cases` | 3, 4 | Court lists, licences, agreements, levels, judgments. A judgment suggests deadlines, so the rules of step 9 are needed for it |
| 9 | `deadlines`, `hearings` | 5, 8 | Rules, alerts, clashes. Actions become tasks |
| 10 | `hr` | 1, 4 | Employees, papers, salaries, leave, payroll, and the pages about oneself |
| 11 | `accounting` | 6, 7, 8, 10 | Accounts, journal, invoices of suppliers, office expenses, months, reports. Automatic entries need every module that moves money |
| 12 | `portal` | 4, 6, 7, 9 | Reading only, limited to the client of the account |
| 13 | `notifications`, `search`, `dashboard` | All | They read everything, so they come last |

Test the rules of section 6 first, at the level of the API, with one test for each role and one with a confidential matter for each endpoint. `openapi.yaml` can check the answers of Laravel in the same way as those of the mock.

## 9. Switching to the real API

### Settings

They are read when the application is built or the development server starts, not in the browser. Nothing secret belongs in them: everybody can read them in the finished files.

| Variable | Meaning |
| --- | --- |
| `VITE_API_URL` | Address of the API, ending in `/api/v1` |
| `VITE_ENABLE_MOCKS` | `true` starts the mock API. Anything else does not |
| `VITE_DEMO_BUILD` | Must also be `true` before a production build contains the mock API. Only `npm run build:demo` sets it |
| `VITE_REAL_MODULES` | Modules that go to the real API while the mocks answer for the rest, with commas between them. Only used while the mocks run |

### Turning the mocks off

1. Put this in `.env.local`:

   ```sh
   VITE_API_URL=http://localhost:8000/api/v1
   VITE_ENABLE_MOCKS=false
   ```

2. In Laravel, list the address of the frontend in `SANCTUM_STATEFUL_DOMAINS` and in the allowed origins of CORS, with `supports_credentials` on. Set `SESSION_DOMAIN` to the parent domain that both share. On one computer, use `localhost` for both and not `127.0.0.1` for one of them.
3. Restart `npm run dev`. The demo accounts and the role switcher are gone, and signing in goes to Laravel.
4. In the browser, check that no request is answered “from service worker”. If one is, unregister the service worker once under “Application” in the developer tools.

For the real site run `npm run build`. The mocks and their data are not in the result, also when `VITE_ENABLE_MOCKS=true` was left in the environment.

Until then `vercel.json` makes Vercel publish the demo. For the real site, change its `buildCommand` to `npm run build` and its `outputDirectory` to `dist`, and set `VITE_API_URL` in the project settings of Vercel.

### One module at a time

```sh
VITE_API_URL=http://localhost:8000/api/v1
VITE_ENABLE_MOCKS=true
VITE_REAL_MODULES=auth,clients
```

The names are the tags of `openapi.yaml`: `auth`, `dashboard`, `clients`, `conflicts`, `matters`, `documents`, `tasks`, `time`, `billing`, `einvoicing`, `funds`, `cases`, `hearings`, `deadlines`, `advocates`, `accounting`, `hr`, `portal`, `settings`, `search`, `notifications`. An unknown name stops the start with a message.

- **The session is real as soon as one module is.** Signing in, `/auth/me` and signing out go to Laravel, also when `auth` is not in the list. The CSRF cookie comes from Laravel and is sent with every request. The mocks ignore it.
- The mocks follow the real session. They look for a user with the same id, and otherwise take the demo account with the same role. So “my tasks” of a mocked module can belong to a demo person.
- **Records do not cross.** A client created in Laravel does not exist for the mocked matters. Move modules in the order of section 8, and use the same numbers in the test data of Laravel as in the mock where a page needs both.
- The dashboard, the search, the notifications, the books and the client portal only know the mock data until they move. That is why they come late.
- This is for development only. It is no way to run a real office.

### When the session or the token ends

Both work with the mocks on and off, and have tests in `src/lib/session.test.tsx`.

- **401**, from any request: all loaded data is cleared and the login page opens with an explanation. After signing in, the same person comes back to the same page. Another person starts on their own first page: the dashboard, or the portal for a client. What was typed in an open form is lost.
- **419**: the frontend gets a new CSRF cookie and repeats the request once, with the same idempotency key. Several requests that fail together share one new cookie. If it fails again, the message is shown.

## 10. To be confirmed before go-live

Nothing here is a statement about the law. The demo uses samples, and somebody who is qualified has to decide.

### By a lawyer

1. Every deadline rule: the period, the event that starts it, the legal reference and from when it applies. The twelve rules in the mock are samples and must not be used.
2. How days are counted. The mock starts on the day after the event, counts calendar days with the start as the first day, and moves a Saturday or Sunday to Monday. It knows no public holidays, court holidays or periods in months.
3. Who may verify a deadline, and whether an unverified one may be completed.
4. What a legal consultancy may do itself and what needs a licensed advocate, for each court and level in the lists.
5. The names of courts, circuits, case types, levels and authorities, in both languages, and which level may follow which.
6. Conflict checks: how far they reach, who may clear one, and how long the result is kept.
7. KYC: the documents for each type of client, the risk levels, the screening, and duties to report. The screening result is typed in by hand. No list is searched.
8. Confidentiality: who sees a confidential matter, whether partners always do, and whether the client may see it in the portal.
9. How long files, KYC records, papers of employees and logs are kept, where they are stored, and the rights of the people in them.
10. The text of the document templates and whether an electronic approval is enough for them.

### By a tax adviser

11. **Every tax rate and category in the demo is a sample.** Which one applies to which service, to costs passed on, and to clients abroad.
12. The date that decides. The mock takes the rate of the supply date, and the rate of its own date for an office expense. The VAT summary counts invoices and credit notes on their issue date.
13. VAT that the firm paid. The summary takes it from office expenses only, so the invoice of a supplier counts from the day it is paid. Costs paid for clients and fees of advocates are recorded without VAT, and nothing says which VAT may not be claimed.
14. What an invoice and a credit note must show, and what happens when a rate changes between the service, the invoice and the payment.
15. Electronic invoicing. People record by hand what they did on the pages of their provider, and nothing is sent anywhere. To be confirmed: from which day the firm needs it, the last day for sending, which date of a job is its supply date, credit notes for invoices from before that day, private persons, clients abroad and in free zones, invoices by the hour for work over a longer time, and whether general words on the lines are enough. Section 11 has the details.
16. The reports are no tax return, and corporate tax is not worked out.

### By an accountant

17. The chart of accounts, and the accounts that each kind of document uses. An invoice is income on its issue date, a cost for a client counts on its own date, and the fee of an advocate on the day it is paid. Cash goes to the petty cash.
18. Depreciation, prepaid costs and the end of a year. All of them are entries by hand. The profit of earlier years is worked out and never moved to an account.
19. Who may post an entry they typed themselves, who closes a month, and when it may be opened again.
20. Rounding for each line or for each invoice, and discounts before or after VAT.
21. What a receipt must show, the numbering of all papers, and what happens to cancelled numbers.
22. Client money: the accounts, who approves, the reasons for which it may be used, the statement for the client, and how often it is compared with the bank.
23. Money owed back to a client after a credit note. There is no refund for it yet.
24. How payments by the firm to advocates are booked and approved.

### By a specialist in UAE labour law

25. **The kinds of leave, their days and the way of counting are samples**, marked `verified: false` in the API and on the page. Also who may take which kind from when, public holidays, leave that crosses the end of a year, and what is carried over or paid out. The mock knows none of it.
26. Pay for part of a month, for unpaid and sick leave and for overtime, and which deductions are allowed. The mock pays whole months, and HR enters additions and deductions by hand.
27. **End-of-service benefits are not calculated**, and no amount is put aside for them in the books.
28. How and when salaries have to be paid, and the wage protection system. The application only records that a payment was made. Nothing is sent anywhere.
29. What a payslip has to show, and in which language.
30. Which papers of employees may be kept, for how long, and who may see them.

### By the firm

31. The placeholders on printed documents: the tax number, the address, the licence and the bank account. An administrator replaces them under Settings, and printed pages carry a notice until none is left. In the mock they are in `src/mocks/db/seed-work.ts`.
32. What each role may do. The default of section 5 is a proposal.
33. The open questions in `API-CONTRACT.md`.

## 11. E-invoices of the UAE

For whoever builds the connection later. Read in the official documents in December 2026. Three decisions changed them during that year (66, 197 and 269), so read them again first. This is no legal or tax advice.

### How it works

The firm appoints one accredited service provider. The provider takes its invoices, checks them, passes them to the provider of the client and reports them to the Federal Tax Authority. It also delivers the invoices of suppliers. A PDF is no e-invoice. A client who is not on the network yet can still need the PDF as well.

| Yearly revenue | Provider appointed by | Required from |
| --- | --- | --- |
| AED 50 million or more | 30 October 2026 | 1 January 2027 |
| Less | 31 March 2027 | 1 July 2027 |

It is about every person in business, registered for VAT or not. Supplies to private persons are left out. A firm can start earlier.

### Time limits

| The firm | An invoice is issued and sent within | A credit note is issued and sent within |
| --- | --- | --- |
| Registered for VAT | 14 days from the date of supply | 14 days from the change, such as a new price or the end of an order |
| Not registered | 14 business days from the transaction, or from its payment if that came first | The same |

- The date of supply is the earliest of three days: the services were completed, the client paid, the invoice was issued. Contracts with periodic payments have a rule of their own.
- One invoice for all supplies of a month to the same client is due 14 days after the end of the month.
- The mock counts plain days, as many as the settings say. For an invoice it starts from the supply date that people enter, or from the issue date when that came first. For a credit note it starts from the day of the change, which people enter too. It knows neither business days nor invoices for a whole month.

### What the frontend has

- The start date, the provider, the number of the firm on the network and the days for sending, under Settings.
- The details that an e-invoice needs and that were missing: city, emirate or state, country, number on the network and TRN of a client, whether a person buys for a business, how the client is asked to pay, and the reason of a credit note from the official list.
- A page for each invoice and credit note that shows what has to be sent, what is still missing, until when, and every attempt with its answer. People record both by hand.
- A list of what has to be sent, is late, waits for an answer or was rejected.
- Invoices of suppliers, entered by hand with their file, until they are paid or refused.

### What is not built

- The XML file and its checks.
- The connection to a provider: sending, answers, and invoices of suppliers that arrive by themselves. It belongs in the backend, with the keys of the provider.
- A search for the number of a client on the network.
- Credit notes of suppliers, invoices that a client writes for the firm, foreign currencies, and payments in advance.

### Values for the XML

From PINT AE 1.0.4, the version of the format that was valid when this was written. The provider may take JSON or a table of its own instead. The names on the left are those of `API-CONTRACT.md`.

| In the API | In the file |
| --- | --- |
| Every file | Specification `urn:peppol:pint:billing-1@ae-1`, process `urn:peppol:bis:billing`, currency AED |
| `kind` | `invoice` 380, or 480 when everything is out of scope. `credit_note` 381, or 81. Negative invoices are not allowed |
| `marks` | A row of eight flags in this order: free zone, deemed supply, margin scheme, summary invoice, continuous supply, disclosed agent, e-commerce, export |
| `electronic_address` | Scheme `0235` and ten digits, which are the first ten of the TRN. `9900000099` for a buyer abroad, `9900000098` for one who is not on the network |
| `subdivision` | Required. There is no list of codes for it |
| `tax_category` | `standard` S, `zero` Z, `exempt` E, `out_of_scope` O |
| `payment_means` | `cash` 10, `cheque` 20, `bank_transfer` 30, `card` 54 or 55 |
| `unit` | `hour`: minutes, unit MIN with the base quantity 60, so that no rounding is needed. `one`: C62 |
| `corrects.kind` | `cancelled` DL8.61.1.A, `supply_changed` DL8.61.1.B, `price_changed` DL8.61.1.C, `returned` DL8.61.1.D, `tax_error` DL8.61.1.E, `volume_discount` VD |

### Sources

- Ministerial Decisions 243 and 244 of 2025 with their changes, the guidelines and the list of required fields: [Ministry of Finance](https://mof.gov.ae/en/about-us/initiatives/einvoicing/)
- Time limits: article 6 of Ministerial Decision 243, articles 25, 26, 62 and 67 of the [VAT law](https://mof.gov.ae/wp-content/uploads/2025/12/Federal-Decree-Law-No.-8-of-2017-and-amendments-en-3.12.25.pdf), and articles 59 and 60 of its [executive regulation](https://mof.gov.ae/wp-content/uploads/2026/10/Cabinet-Decision-No.-52-of-2017-of-the-Executive-Regulation-of-Federal-Decree-Law-No-8-of-2017-and-its-amendments_En.pdf)
- The format: [PINT AE](https://docs.peppol.eu/poac/ae/pint-ae/)
