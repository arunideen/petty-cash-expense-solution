# Product Requirements Document (PRD)
## Petty Cash · Expense · Payouts Platform with a Dynamic Approval Engine and AI Assistant

| | |
|---|---|
| **Product** | Small Payments Management (SPM) platform |
| **Document** | Product Requirements Document |
| **Version** | 1.0 |
| **Date** | June 2026 |
| **Status** | Scope locked |
| **Companions** | `sow.md`, `../architecture/workflow-diagram.md`, `../architecture/ai-integration-recommendations.md` |
| **Supersedes (context)** | `../reference/odoo19-petty-cash-expense-solution-report.md` (original full-Odoo design; this PRD reflects the de-scoped, greenfield direction) |

---

## 1. Overview

A purpose-built, multi-company / multi-branch platform to manage **petty cash (imprest floats), employee expenses & reimbursements, and electronic vendor payouts**, governed by a **dynamic approval-matrix engine**, with a built-in **AI assistant ("prompt mode")** and AI-assisted capture, review, and insight.

The platform deliberately **excludes a full accounting system**. Instead it keeps a lightweight **internal movement ledger** (running balances per float/document) and **exports journals/transactions** to the company's existing accounting system. Statutory/financial reporting remains the responsibility of that external system.

Built greenfield on **Supabase** (Auth, Postgres, Row Level Security, Storage, Realtime) + a **Python/FastAPI** domain service + a **Next.js/React** frontend, with an **AI layer** on Anthropic's Claude (Opus 4.8 for reasoning, Haiku 4.5 for high-volume tasks).

### 1.1 Objectives
- Replace spreadsheet/paper petty-cash and email-based approvals with a controlled, auditable digital workflow.
- Give every transaction a deterministic, role-resolved approval chain by company/branch/type/amount.
- Provide live float balances, budget pre-commitment control, and management visibility.
- Let users operate the system conversationally (natural-language "prompt mode") while preserving all controls.
- Hand clean, mapped journal data to the company's accounting system.

### 1.2 Non-goals (explicitly out of scope)
- Full double-entry general ledger, chart of accounts, statutory financial statements (Trial Balance / P&L / Balance Sheet / Cash Flow).
- Tax filing, payroll, fixed-asset accounting, bank reconciliation of the company's main accounts.
- Replacing the company's accounting system — the platform **integrates with** it, not replaces it.

---

## 2. Personas & roles

| Role | Description | Core rights |
|---|---|---|
| **Employee** | Raises own expenses/advances | Create own expenses/advances; view own docs; My Wallet; chat |
| **Custodian** | Holds a branch float | + own float, vouchers, top-up requests, reconciliation entry |
| **Approver** | Resolved by the matrix | + approve/reject items routed to them, RFI, delegate |
| **Branch Finance** | Branch-level finance ops | + branch-wide read, reimbursement prep, registers |
| **Finance Manager** | Company finance | + post, budget edit (own companies), matrices read, export |
| **Payout Releaser** | Releases electronic payouts | + release approved payouts; **must differ from the document's approver (SoD)** |
| **Administrator** | Configures the system | Masters (incl. **chart of accounts**, **vendors & bank accounts**), matrices, budgets, policies, payout-provider credentials; **no transaction posting (SoD)** |
| **Auditor** | Oversight | Read-everything, change-nothing |

Roles, `company_id`, and allowed `branch_ids` are encoded as **Supabase Auth JWT claims** and enforced by **RLS** at the database, plus SoD checks in the FastAPI write path.

---

## 3. Scope summary

**In scope:** masters & security (companies, branches, types/categories, **chart of accounts**, **vendors with bank accounts**, policies, users); dynamic approval engine; petty cash (floats, vouchers, top-ups, reconciliation); employee expense & reimbursement (incl. advances); vendor electronic payouts; operational budget control; internal movement ledger + accounting export; AI assistant + AI-assisted features; operational reports & dashboards.

**Out of scope:** see §1.2.

---

## 4. Functional requirements

> IDs are for traceability with the SOW acceptance criteria. **MUST** = required for go-live; **SHOULD** = high value, may phase; **MAY** = optional/future.

### 4.1 Masters & security (FR-MAS)
- **FR-MAS-1 (MUST)** Manage Companies and Branches (code, name, custodian/manager, active).
- **FR-MAS-2 (MUST)** Manage Expense Types and Categories with: budget-check flag, enforcement mode (off/warn/block), policy limits (per-claim/day/month), receipt-required threshold, and a **default Chart-of-Accounts account** (from the CoA master, FR-MAS-8) used to pre-select the account when the payment is accounted.
- **FR-MAS-3 (MUST)** Manage Policy Rules (e.g., grade × category limits) evaluated at submission.
- **FR-MAS-4 (MUST)** Users carry role + `company_id` + allowed `branch_ids`; enforced via Supabase Auth claims.
- **FR-MAS-5 (MUST)** **RLS record rules**: users see only their company's data and their allowed branches; employees see only their own documents unless elevated.
- **FR-MAS-6 (MUST)** Sequences per company+branch+doc type (e.g., `PCV/HQ-NBO/2026/00057`).
- **FR-MAS-7 (MUST)** Segregation of duties enforced in code: requester ≠ approver; approver ≠ poster; payout releaser ≠ approver; matrix/budget editor cannot approve what they configured.
- **FR-MAS-8 (MUST)** **Chart of Accounts (CoA) master** — accounts (code, name, type, ERP/external code, parent, active, selectable) per company, **importable from the ERP**. This is a **coding reference for the export only — not a general ledger.** When a payment is accounted, the user selects an account from the CoA **dropdown** (defaulted from the category's account, FR-MAS-2); the chosen account is stored on the movement-ledger row and included in the ERP export (FR-LED).
- **FR-MAS-9 (MUST)** **Vendor master + bank accounts** — vendors (code, name, tax id, contact, status) each with one or more **bank accounts** (account-holder name, account number, bank/branch, IFSC/SWIFT/routing, UPI VPA, primary flag, verification status, cached provider beneficiary refs). **All payment receivers must have bank-account details:** vendors via the vendor master, employees via their employee record. A reimbursement or payout **cannot be released to a payee without at least one verified bank account** (ties to FR-EX-5, FR-PO-4); verification status feeds KYC/penny-drop.

### 4.2 Dynamic approval engine (FR-WF) — core differentiator
- **FR-WF-1 (MUST)** Define **approval matrices** keyed by company + dimensions (branch, expense type, category, department) + amount band + document type, with specificity-based selection.
- **FR-WF-2 (MUST)** Matrix lines define ordered **tiers**: approver type (specific user / role / group), per-tier minimum amount, approval mode (single / all / quorum-n), SLA hours, and capability flags (can edit amount, can request info).
- **FR-WF-3 (MUST)** At submit, **resolve the chain**: roles → users in the document's context (e.g., "Branch Manager" = the document's branch manager). Unresolvable roles raise a blocking, actionable error — never silently skipped.
- **FR-WF-4 (MUST)** Sequential tier activation; active approver(s) receive a task + notification; downstream tiers show "waiting".
- **FR-WF-5 (MUST)** **Request for Information (RFI)**: an approver can pause for clarification; **SLA clock pauses**; target answers in a tracked thread; same approver resumes; fully audited.
- **FR-WF-6 (MUST)** **Delegation** — (a) standing delegation set by an admin (date range, scope), auto-assigning the delegate; (b) self-delegation by the active approver (one-off or standing). Both identities retained forever in the audit.
- **FR-WF-7 (MUST)** **Live amendment** — an authorized admin can add/remove approvers on an in-flight document with a mandatory reason; removed approvers are tombstoned (never hard-deleted); approved tiers are immutable; cannot remove the last path to completion; cannot introduce self-approval/SoD violations.
- **FR-WF-8 (MUST)** **SLA escalation** (cron): reminder at 50%, escalate to approver's manager at 100% (configurable); events logged.
- **FR-WF-9 (MUST)** Reject at any tier → mandatory reason, requester notified, resubmission per restart/resume policy. Amount edits that cross a band re-resolve the matrix (blocks "approve low, raise after").
- **FR-WF-10 (MUST)** **Immutable amendment log** capturing every RFI/delegation/add/remove/escalation: actor, affected user, from/to state, reason, timestamp, before/after snapshot.
- **FR-WF-11 (SHOULD)** Engine is **model-agnostic** — any document type inherits the same workflow contract.

### 4.3 Petty cash (FR-PC)
- **FR-PC-1 (MUST)** **Float (imprest)** per branch/custodian: limit, replenishment threshold, computed book balance, pending disbursements, available.
- **FR-PC-2 (MUST)** **Disbursement voucher**: header (float, date, payee type employee/vendor/other) + lines (category, description, amount, tax); receipt mandatory above threshold; runs policy + duplicate + budget checks, then the approval matrix; on approval reduces float balance via a ledger movement.
- **FR-PC-3 (MUST)** **Top-up / replenishment**: custodian-requested or cron-suggested when available < threshold; on approval replenishes (imprest) and records a ledger movement.
- **FR-PC-4 (MUST)** **Reconciliation**: denomination count vs book balance; variance posts via its own (stricter) approval matrix.
- **FR-PC-5 (SHOULD)** Auto-replenishment suggestion (cron) and float-health indicators.

### 4.4 Employee expense & reimbursement (FR-EX)
- **FR-EX-1 (MUST)** Capture expenses (mobile-friendly, receipt photo) with branch/type/category; group into expense reports.
- **FR-EX-2 (MUST)** Two modes: paid-by-employee → reimburse; paid-from-petty-cash/card.
- **FR-EX-3 (MUST)** Expense reports run the matrix workflow (FR-WF).
- **FR-EX-4 (MUST)** **Cash advances** with an outstanding-balance ledger and settlement against later claims.
- **FR-EX-5 (MUST)** **Reimbursement batches**: select approved+posted items per company/branch, generate payments (or route to payout) to the employee's **verified bank account (FR-MAS-9)**, mark paid, notify employees.
- **FR-EX-6 (MUST)** Duplicate-claim detection (employee + date + amount + category, plus AI semantic check — see AI-5).

### 4.5 Vendor electronic payouts (FR-PO)
- **FR-PO-1 (MUST)** **Provider abstraction** (RazorpayX first; Cashfree pluggable) supporting UPI/IMPS/NEFT/RTGS/card.
- **FR-PO-2 (MUST)** Payout only from an **approved + posted** document, released by a **Payout Releaser ≠ approver** (SoD).
- **FR-PO-3 (MUST)** **Idempotency key** mandatory on every create; **signed (HMAC) webhooks**, deduped by event id; status-poll fallback for missed webhooks.
- **FR-PO-4 (MUST)** Beneficiary is drawn from the **vendor master / employee record (FR-MAS-9)** and must have at least one **verified bank account** (KYC / penny-drop) before the first payout; **release is blocked without it**. Provider credentials stored as secrets, never in source.
- **FR-PO-5 (MUST)** On `processed`: store UTR + fees, reconcile, mark document paid, write to payout register; on `failed/reversed`: reverse and reopen for retry.
- **FR-PO-6 (SHOULD)** Optional TDS deduction (pay net); INR-only guard configurable.

### 4.6 Budget control (FR-BUD)
- **FR-BUD-1 (MUST)** Operational budgets per company/branch/type/category and period.
- **FR-BUD-2 (MUST)** **Reservation ledger**: reserve at final approval, consume at posting, release on reject/cancel; compute planned / reserved / utilized / available / utilization %.
- **FR-BUD-3 (MUST)** Enforcement modes off/warn/block, configurable per master ("if ticked"); checked at submit and re-checked at final approval with row-locking (race-safe).
- **FR-BUD-4 (MUST)** Over-budget badge + utilization bar shown to approvers.
- **FR-BUD-5 (SHOULD)** Budget transfer document (between lines/branches) with its own approval; period-close locks.

### 4.7 Movement ledger & accounting export (FR-LED)
- **FR-LED-1 (MUST)** Every posting writes a **movement ledger** row (signed amount, running balance, dimensions: company/branch/type/category/**CoA account**/analytic/date/document ref).
- **FR-LED-2 (MUST)** Float/document balances are computed from the ledger (single source of truth for registers and reconciliation).
- **FR-LED-3 (MUST)** **Journal/transaction export** carrying the **selected CoA account** per line (FR-MAS-8; defaulted from the category, FR-MAS-2, and confirmable at accounting), in formats per target (CSV + structured API).
- **FR-LED-4 (MUST)** Pluggable **export adapter** with at least one concrete target at go-live (e.g., CSV or the client's named system); reconciliation report (exported vs posted).
- **FR-LED-5 (SHOULD)** Export batching, idempotency, and re-export of corrections.
- **FR-LED-6 (MUST)** At accounting/posting, the user can **select/confirm the CoA account** per line from a dropdown (defaulted from the category); the chosen account is persisted on the ledger row and is **mandatory before export**.

### 4.8 Reporting & dashboards (FR-RPT)
- **FR-RPT-1 (MUST)** Operational report pack: Petty Cash Register, Disbursement Voucher print, Reconciliation Statement, Expense Claim print, Reimbursement Advice, Budget Utilization, Approval SLA/Cycle, Policy Exceptions, Vendor Payout Register, Advance Outstanding & Ageing. (PDF + XLSX/CSV.)
- **FR-RPT-2 (MUST)** **Management dashboard**: spend trend, budget vs actual (RAG), breakdown by company/branch/category, pending-approval ageing, top spenders, float health, exceptions.
- **FR-RPT-3 (MUST)** **My Wallet** dashboard: my requests by state (with "waiting on whom"), awaiting-my-action queue, my reimbursements/advances, my float (custodians), quick actions, my monthly spend vs policy.
- **FR-RPT-4 (SHOULD)** Dashboards update live via Supabase Realtime.
- **FR-RPT-5 (MAY)** Spend-analytics extract (flat cube) for external BI.

---

## 5. AI requirements (AI-) — "prompt mode" + assisted features

### 5.1 Capabilities
- **AI-1 (MUST)** **Conversational assistant ("prompt mode")** — natural-language Q&A and actions over the system via an agentic tool-calling loop (Claude Opus 4.8). Read tools (balances, my requests, pending approvals, budget, status, "why rejected") and **confirmation-gated** write tools (create voucher/expense, submit, approve/reject, request top-up, initiate payout).
- **AI-2 (MUST)** **Receipt/invoice OCR & extraction** — image → typed fields (vendor, date, amount, tax, currency, line items, suggested category) via vision + structured outputs; pre-fills capture; human confirms.
- **AI-3 (MUST)** **Auto-categorization** — description + receipt → type/category + **suggested CoA account** (from the CoA master) (Haiku 4.5 + rules).
- **AI-4 (SHOULD)** **Approver copilot** — summarize a claim; surface over-budget, missing receipt, abnormal amount, duplicate, requester history; recommend with rationale.
- **AI-5 (SHOULD)** **Duplicate / anomaly / fraud flags** — SQL pre-filter → LLM-as-judge; outlier detection.
- **AI-6 (SHOULD)** **Budget insight & forecasting** — burn-rate projection, plain-language Q&A over the data, auto-written management summaries.
- **AI-7 (MAY)** **Audit copilot** — natural-language interrogation of the amendment log.
- **AI-8 (MAY)** **Email/document ingestion** — forwarded invoice → draft payout/voucher for review.

### 5.2 AI guardrails (all MUST)
- **AI-G1** Tools execute **as the acting user**; reads are auto-scoped by Supabase RLS; the AI never has its own privileges and **never approves its own work**.
- **AI-G2** Every state-changing/irreversible action requires **explicit human confirmation** in the UI (maker–checker).
- **AI-G3** Every figure shown comes from a **tool result with a cited source record** — the model never computes balances from memory.
- **AI-G4** Only **minimized/redacted** context leaves the box to the Claude API; receipts/PII reduced to what the task needs; appropriate API data-retention settings.
- **AI-G5** Every prompt, tool call, and result is **logged and attributed** to the acting user and folded into the immutable audit trail.
- **AI-G6** Model usage: **Opus 4.8** (`claude-opus-4-8`) for the agent/reasoning; **Haiku 4.5** (`claude-haiku-4-5`) for OCR/classification; prompt caching for system prompt + tool defs + master data; streaming responses.

---

## 6. Non-functional requirements (NFR)

- **NFR-1 Security** — Supabase Auth + RLS; SoD in code; secrets in a secrets store; signed payout webhooks; least-privilege service roles.
- **NFR-2 Auditability** — append-only audit for state changes, amounts, approver actions, AI actions; no hard delete after submission (cancel-with-reason).
- **NFR-3 Data residency** — data plane on-prem (self-hosted Supabase recommended); only redacted AI payloads egress (per locked decision).
- **NFR-4 Performance** — list/dashboard queries < ~1s typical; matrix resolution and budget checks race-safe (row-locking); handle target concurrency (define in SOW sizing).
- **NFR-5 Availability & DR** — nightly DB backups + storage backups, documented restore drill; health checks.
- **NFR-6 Multi-company / multi-branch** — every transactional record carries company + branch; record rules on both.
- **NFR-7 Internationalization** — multi-currency display per company; date/number locale; (FX conversion out of scope unless specified).
- **NFR-8 Accessibility & mobile** — responsive UI; receipt capture is camera-first on mobile web.
- **NFR-9 Cost control (AI)** — model tiering + prompt caching + redaction to bound token spend.
- **NFR-10 Observability** — structured logs, request tracing, AI-action and webhook logs.

---

## 7. Integrations

| Integration | Purpose | Notes |
|---|---|---|
| **Supabase** | Auth, Postgres, RLS, Storage, Realtime | Self-hosted (recommended) or Cloud — **open decision (§10)**. |
| **Claude API (Anthropic)** | AI agent, OCR, classification, insight | Opus 4.8 + Haiku 4.5; redacted context. |
| **Payout provider** | Electronic vendor disbursement | RazorpayX first; Cashfree pluggable. Client owns onboarding/funding. |
| **External accounting system** | Journal/transaction export; **Chart of Accounts import** | Target named by client (Tally/QuickBooks/SAP/Zoho/CSV). CoA imported from here; export carries the selected account code. |
| **Email ingestion (optional)** | Invoice → draft document | AI-8, future. |

---

## 8. Success metrics (KPIs)

- ≥ 90% of petty-cash/expense transactions captured digitally within 3 months of go-live.
- Median approval cycle time reduced vs baseline (target set in UAT).
- Float reconciliation variance trend ↓; zero unexplained variances at period close.
- ≥ 60% of receipts auto-extracted with correct category (human-confirmed) within 2 months.
- 100% of state-changing AI actions confirmed by a human and present in the audit trail (control metric).
- Zero cross-company/branch data exposure incidents (RLS control metric).
- 100% of active payees (vendors/employees) hold a **verified bank account** before any payout/reimbursement (control metric).

---

## 9. Release milestones (maps to SOW phases)

| Milestone | Content |
|---|---|
| **M0 Foundation** | Supabase + FastAPI + Next.js skeleton; masters + RLS; movement-ledger primitive; AI chat with read-only tools (prompt-mode demo). |
| **M1 Approval engine** | Full dynamic matrix (FR-WF). |
| **M2 Petty cash** | Floats, vouchers, top-ups, reconciliation. |
| **M3 Expense & reimbursement** | Expenses, advances, reimbursement batches. |
| **M4 Budget control** | Budgets, reservation, enforcement. |
| **M5 Accounting export** | Journal export + adapter + reconciliation. |
| **M6 Payouts** | Provider, lifecycle, webhooks, KYC. |
| **M7 AI capture & write-actions** | OCR, auto-categorize, confirmation-gated write tools. |
| **M8 AI copilots & insight** | Approver copilot, anomaly/duplicate, forecasting, audit copilot. |
| **M9 Dashboards, reports, hardening, UAT** | Dashboards, report pack, perf/security pass, backup/DR, go-live. |

---

## 10. Assumptions & open decisions

- **OPEN — Supabase hosting:** self-hosted (recommended, keeps data on-prem) vs Supabase Cloud. **Needs client confirmation.**
- Client provides: payout-provider onboarding & funding; the accounting-system export spec/target; a Claude API account with appropriate data-retention settings; test data.
- Single Supabase Postgres database; multi-company handled by data partitioning + RLS, not separate databases.
- FX conversion, payroll, and statutory reporting are out of scope (see §1.2).

---

## 11. Risks (summary — full treatment in SOW)

| Risk | Mitigation |
|---|---|
| Approval engine complexity | Isolated module, table-driven tests, built before consuming documents. |
| AI bypassing controls | Acts as user; no self-approval; confirmation gates; SoD in code; RLS safety net. |
| Hallucinated finance figures | Numbers only from tool results, with citations. |
| Data egress / PII | Redaction layer; on-prem data plane; retention settings. |
| Payout double-payment | Idempotency keys + webhook dedupe + status re-query. |
| Export drift vs accounting | Per-target adapter with mapping config + reconciliation report. |

---

*End of PRD.*
