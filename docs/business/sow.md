# Statement of Work (SOW)
## Petty Cash · Expense · Payouts Platform with Dynamic Approval Engine and AI Assistant

| | |
|---|---|
| **Project** | Small Payments Management (SPM) platform — greenfield build |
| **Document** | Statement of Work |
| **Version** | 1.0 |
| **Date** | June 2026 |
| **Status** | For review / sign-off |
| **Companions** | `prd.md`, `../architecture/workflow-diagram.md`, `../architecture/ai-integration-recommendations.md` |
| **Indicative start** | Q3 2026 (timeline below is relative to kickoff) |

---

## 1. Background

The client requires a controlled, auditable system for **petty cash, employee expenses & reimbursements, and electronic vendor payouts**, governed by a **dynamic approval-matrix engine**, with an **AI assistant** for conversational operation and assisted capture/review/insight.

A prior design (`../reference/odoo19-petty-cash-expense-solution-report.md`) proposed an Odoo-based build with a full accounting stack. The client has since **de-scoped the accounting system**: the platform will keep an **internal movement ledger** and **export journals to the client's existing accounting system**, rather than implement a general ledger. With accounting removed, the build is delivered **greenfield** on Supabase + FastAPI + Next.js + Claude — leaner and a better fit for the AI layer.

---

## 2. Objectives

1. Digitize and control petty-cash, expense, reimbursement, and vendor-payout workflows.
2. Deliver a model-agnostic **dynamic approval engine** (matrix resolution, RFI, delegation, live amendment, SLA escalation, immutable audit).
3. Provide an **AI assistant ("prompt mode")** and AI-assisted capture/review/insight, with controls intact.
4. Maintain a movement ledger and **export mapped journals** to the client's accounting system.
5. Enforce multi-company/branch security via Supabase RLS and segregation of duties.

Requirements traceability: this SOW delivers the functional (FR-*), AI (AI-*), and non-functional (NFR-*) requirements defined in `prd.md`.

---

## 3. Scope of work

### 3.1 In scope
- Masters & security with RLS record rules, including **Chart of Accounts** and **Vendor masters with bank accounts** (FR-MAS).
- Dynamic approval engine (FR-WF).
- Petty cash: floats, vouchers, top-ups, reconciliation (FR-PC).
- Expense & reimbursement incl. advances (FR-EX).
- Vendor electronic payouts incl. provider integration, webhooks, KYC (FR-PO).
- Operational budget control with reservation ledger (FR-BUD).
- Internal movement ledger + accounting export adapter (FR-LED).
- Operational reports + management & My Wallet dashboards (FR-RPT).
- AI assistant + OCR + auto-categorization + copilots + insight (AI-*), with guardrails (AI-G*).
- Deployment (Docker Compose), backup/DR runbook, UAT support, go-live.

### 3.2 Out of scope (exclusions)
- Full double-entry GL, chart of accounts, statutory financial statements.
- Tax filing, payroll, fixed-asset accounting, main-account bank reconciliation.
- Building or licensing the external accounting system (we integrate with it).
- Payout-provider account onboarding and funding (client responsibility).
- Native mobile apps (responsive web only); FX conversion (display-only multi-currency).
- Data migration beyond an agreed opening-balance load (see Assumptions).

---

## 4. Approach & methodology

- **Iterative, milestone-based delivery** (M0–M9 per PRD §9), each with demoable output and acceptance criteria.
- **Security-first**: RLS policies and SoD constraints built alongside each module, not retrofitted.
- **AI introduced read-only first** (M0), write-actions only after the controls and audit are in place (M7).
- **Staging environment** mirrors production; addon/integration changes validated there first.
- Weekly demo + written status; issue log; change control per §10.

---

## 5. Work breakdown, deliverables & acceptance

> Effort is indicative (person-weeks, "pw") for a 3-person core team (see §7). Phases overlap where dependencies allow.

| Phase | Deliverables | Acceptance criteria | Effort |
|---|---|---|---|
| **M0 — Foundation** | Supabase (Auth/Postgres/RLS/Storage/Realtime) provisioned; FastAPI + Next.js skeleton; CI + Docker Compose; masters (companies/branches/types/categories/**chart of accounts incl. ERP import**/**vendors + bank accounts**/policies/users) with RLS; movement-ledger primitive; **AI service + chat UI with 2–3 read-only tools**. | A user signs in (Supabase), sees only their company/branch data (RLS verified by test), and asks the chat "what's my float balance / pending approvals" returning correct, RLS-scoped data; a CoA and a vendor-with-bank-account can be created/imported. | 2.5 pw |
| **M1 — Approval engine** | Matrix + lines; resolution algorithm; sequential tiers (single/all/quorum); RFI; standing + active-approver delegation; live add/remove; SLA escalation cron; immutable amendment log; unit + table-driven tests. | Given seeded matrices, a submitted test document resolves the correct chain; RFI pauses SLA; delegation and add/remove behave per FR-WF with full audit; unresolvable role raises a blocking error. | 3 pw |
| **M2 — Petty cash** | Float, disbursement voucher, top-up/replenishment, reconciliation; wired to approvals + ledger; receipt-threshold enforcement. | Voucher lifecycle draft→paid posts correct ledger movements and float balance; reconciliation variance routes to stricter matrix; register matches ledger. | 2 pw |
| **M3 — Expense & reimbursement** | Expense/report, cash advances + settlement ledger, reimbursement batches. | Expense report runs matrix; advance settles against later claim; reimbursement batch marks items paid and notifies. | 2 pw |
| **M4 — Budget control** | Budgets, reservation ledger, utilization compute, off/warn/block enforcement, approver badges. | Reservation created at approval, consumed at posting, released on cancel; block prevents over-budget submit; warn flags + shows bar; concurrent-approval race test passes. | 1.5 pw |
| **M5 — Accounting export** | Movement-ledger reporting; **CoA-account selection per line at accounting** (defaulted from category); **journal export + adapter** (≥1 concrete target) carrying the selected account code; reconciliation report. | Posted transactions export in the agreed format carrying the correct **CoA account code** (mandatory before export); account defaults from category and is user-confirmable; exported-vs-posted reconciliation balances; re-export of a correction works. | 2 pw |
| **M6 — Vendor payouts** | Provider abstraction (RazorpayX) + 1 rail set; **beneficiary from vendor/employee master with verified bank account**; payout lifecycle; signed webhooks + dedupe; idempotency; KYC/penny-drop; payout register; status-poll fallback. | In provider test mode: approved doc → released by a Releaser ≠ approver → payout to a **verified bank account** created with idempotency key → signed webhook reconciles and marks paid → register + export updated; duplicate webhook ignored; **release is blocked when the payee has no verified bank account**. | 2.5 pw |
| **M7 — AI capture & write-actions** | Receipt OCR + extraction (vision + structured outputs); auto-categorization; confirmation-gated write tools (create/submit/approve/payout) with SoD + AI-action audit. | Receipt photo pre-fills a voucher with correct fields/category (human confirms); chat creates+submits a voucher only after explicit confirmation; AI cannot approve its own doc; every AI action is in the audit log. | 2 pw |
| **M8 — AI copilots & insight** | Approver copilot; duplicate/anomaly flags; budget forecasting + narrative summaries; (optional) audit copilot. | Approver screen shows accurate risk flags + recommendation; duplicate detection catches a seeded near-duplicate; forecast + summary generated for the dashboard. | 2.5 pw |
| **M9 — Dashboards, reports, hardening, UAT** | Management + My Wallet dashboards (realtime); operational report pack (PDF/XLSX); performance + security pass; backup/restore drill; UAT support; go-live. | Dashboards/reports match ledger; performance targets (NFR-4) met; backup restored in a drill; UAT scripts per role signed off. | 2 pw |
| | | **Total core build** | **~22 pw** |

**Indicative calendar:** ~19–23 weeks with the 3-person team and reasonable phase overlap. A precise schedule is fixed at kickoff once the open decisions (§9) and provider/accounting targets are confirmed.

---

## 6. Technology stack (agreed)

- **Supabase** — Auth (JWT + claims), Postgres, Row Level Security, Storage, Realtime.
- **FastAPI (Python)** — domain services, approval engine, budget reservation, payout orchestration, journal export, crons.
- **Next.js / React (TypeScript)** + `supabase-js` — operational UI, chat UI, admin & dashboards.
- **AI** — Anthropic Claude **Opus 4.8** (`claude-opus-4-8`, agent/reasoning) + **Haiku 4.5** (`claude-haiku-4-5`, OCR/classification) via the official SDK; **MCP** tool server; prompt caching; streaming; redaction layer.
- **Async** — Celery/RQ or APScheduler worker.
- **Deployment** — Docker Compose (web/api/worker/db; self-hosted Supabase or Cloud); optional nginx/TLS.

---

## 7. Team & responsibilities

| Role | Responsibilities | Allocation |
|---|---|---|
| **Tech Lead / Senior Backend** | Architecture, approval engine, payouts, ledger/export, security/RLS, code review | Full-time |
| **Full-stack Engineer** | Next.js UI (operational/chat/admin), Supabase integration, dashboards, reports | Full-time |
| **AI Engineer** | Agent + MCP tools, OCR/classification, copilots, redaction, prompt caching | Full-time during M0 & M7–M8; part-time otherwise |
| **Functional Consultant / QA** | Requirements, test scripts, UAT facilitation, data setup | Part-time across, full-time in M9 |

**Client responsibilities:** product owner for decisions/sign-off; payout-provider onboarding & funding; accounting-system export spec/access; Claude API account + retention configuration; UAT participants; production environment/hosting access.

---

## 8. Acceptance process

1. Each milestone is demoed against its acceptance criteria (§5).
2. Client reviews within an agreed window (default 5 business days); written acceptance or defect list.
3. Defects triaged (blocker/major/minor); blockers/majors fixed before milestone sign-off; minors logged for backlog.
4. Final acceptance = M9 UAT sign-off + successful backup/restore drill + go-live checklist complete.

**Go-live checklist:** companies/branches loaded · types/categories with budget flags & account-code mapping · approval matrices signed off by finance · budgets loaded · opening float balances posted · user roles/branch assignments set · payout provider in live mode (if applicable) · accounting export validated · backups verified · AI guardrails/audit verified.

---

## 9. Assumptions & dependencies

- **OPEN DECISION — Supabase hosting:** self-hosted (recommended; keeps the data plane on-prem) vs Supabase Cloud. Build proceeds on the recommended self-hosted assumption unless the client directs otherwise; choice affects DevOps effort in M0/M9.
- One accounting-export target is in scope at go-live; additional targets are change requests.
- Client provides the **Chart of Accounts** (account list/codes) from the accounting system for import, plus the category→account default-mapping rules.
- Payees' **bank-account details** are provided by the client (vendor list) or captured in-app; every payout/reimbursement requires a verified bank account per payee.
- One payout provider (RazorpayX) and one rail set at go-live; additional providers/rails are change requests.
- Opening-balance load is a one-time agreed data set (floats, advances); broader historical migration is out of scope.
- Cloud AI egress is permitted with redaction (per locked decision); a strictly air-gapped reversal would remove AI features and is a material change.
- Client provides timely decisions, test data, and environment access; delays shift the schedule.

---

## 10. Change control

- Any change to scope, deliverables, or the open decisions above is raised as a **Change Request** (description, impact on effort/timeline/cost).
- Work proceeds on the agreed baseline until a CR is approved in writing.
- Minor clarifications within a milestone's intent are handled in-flight without a CR.

---

## 11. Commercials (structure)

> Rates/amounts are placeholders to be completed with the client.

- **Engagement model:** milestone-based fixed-scope per phase (M0–M9), or time-and-materials at `[rate TBD]` per person-week. Recommended: fixed price per milestone against the §5 acceptance criteria.
- **Effort baseline:** ~21 person-weeks core build (§5), ~18–22 weeks calendar.
- **Payment schedule:** tied to milestone sign-offs (e.g., M0–M2, M3–M5, M6–M8, M9), `[%]` per group.
- **Pass-through costs (client-borne):** Claude API usage, Supabase Cloud (if chosen), payout-provider fees, hosting/infrastructure.
- **Post-go-live support:** optional `[hours/month]` support & maintenance retainer at `[rate TBD]`.

---

## 12. Sign-off

| Party | Name | Signature | Date |
|---|---|---|---|
| Client (Product Owner) | | | |
| Delivery (Tech Lead) | | | |

---

*End of SOW.*
