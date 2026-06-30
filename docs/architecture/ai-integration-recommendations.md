# Scoped Solution Architecture + AI Integration Plan
## Petty Cash · Expense · Payouts platform with a dynamic approval engine and an AI assistant

**Companion to:** `../reference/odoo19-petty-cash-expense-solution-report.md` (the original full-Odoo design)
**Status:** Scope locked (see §1) — architecture & phased plan
**Date:** June 2026

---

## 1. Locked decisions

| Decision | Choice | Consequence |
|---|---|---|
| **Functional scope** | Petty cash **+** employee expense/reimbursement **+** vendor payouts | Full operational domain (report §6.3–§6.5), built lean. |
| **Approval workflow** | **Full dynamic matrix engine** (report §7) | Auto-resolved chains by company/branch/type/amount, RFI, delegation, live add/remove, SLA escalation, immutable amendment log. The largest single component — and the product's differentiator. |
| **Accounting** | **No full accounting system.** Internal **movement ledger** + **export/integration** to the company's existing accounting system | Drop double-entry GL, statutory reports, `base_accounting_kit` / `dynamic_accounts_report` / `om_account_budget` / MIS Builder / OCA financial modules. Keep a **Chart of Accounts master as a coding reference** (account selected per transaction, attached to the export) + a simple movement ledger + journal export adapter — **not** a general ledger. |
| **AI hosting** | **Cloud LLM (Claude API), redacted context** | Best AI quality; minimized/PII-redacted payloads leave the box; data plane stays on-prem. |

**What "no accounting" actually removes vs. keeps:**

- **Removed:** double-entry journals, chart of accounts, Trial Balance / P&L / Balance Sheet / Cash Flow, the Cybrosys/OdooMates/OCA accounting & reporting stack.
- **Kept (as a lightweight ledger):** a per-float / per-document **movement ledger** — signed transaction rows with running balances — enough to drive registers, reconciliation, utilization, and a clean **journal export** to whatever the company already runs (Tally, QuickBooks, SAP, Zoho, CSV/API).

---

## 2. Why this flips off Odoo to a lean greenfield stack

The original report chose Odoo **because of accounting completeness** (the OCA + Cybrosys ecosystem). You've cut exactly that. What remains is:

- a focused operational domain (floats, vouchers, top-ups, reconciliation, expenses, reimbursements, payouts),
- a **custom** dynamic approval engine (the report already specified this as bespoke code),
- a **custom** payout integration (also bespoke), and
- a lightweight ledger + export.

None of that benefits from running the entire Odoo platform — it would be pure overhead. A purpose-built service is **less code, simpler ops, and a far cleaner home for the AI layer and a modern chat UI**. It also satisfies the original on-prem/containerized preference more easily (you build your own small images; no prebuilt cloud Odoo image to avoid).

---

## 3. Recommended stack

| Layer | Choice | Notes |
|---|---|---|
| **Identity / Auth** | **Supabase Auth** — JWT with custom claims (`role`, `company_id`, `branch_ids`) | Email/password, OAuth, magic links, MFA out of the box. The claims drive both RLS and app-side SoD. |
| **Database** | **Supabase Postgres** | Single managed Postgres: domain tables, approval state, and the movement ledger live here. `pgvector` available if semantic search/embeddings are added later. |
| **Record rules / multi-tenant security** | **Supabase Row Level Security (RLS)** | Company/branch scoping (report §12.2) enforced at the DB layer off JWT claims — applies to every query, including the AI agent's reads. A big win: security is in the data, not just the app. |
| **File storage** | **Supabase Storage** | Receipt/invoice images + attachments, with access policies + signed URLs. Feeds the OCR pipeline. |
| **Live updates** | **Supabase Realtime** | Live approval queues, My Wallet status, dashboard refresh — subscribe to row changes. |
| **Backend / domain** | **Python + FastAPI** | Owns logic Supabase can't: the approval engine, budget reservation (row-locking), payout orchestration, journal export, crons. Validates Supabase JWTs; uses the service-role key for privileged writes and **re-checks authorization + SoD in code** (service role bypasses RLS). |
| **Async / scheduled work** | task runner (Celery/RQ or APScheduler) | SLA-escalation cron (§7.4), auto-replenishment (§6.3), payout webhook status-poll fallback (§6.5). |
| **AI service** | FastAPI + **Anthropic SDK** + an **MCP tool server** | Agent loop + OCR + classification; tools wrap guarded domain ops. |
| **Frontend** | **Next.js / React (TS)** + **supabase-js** | `supabase-js` for auth, RLS-protected reads, uploads, and realtime; the FastAPI API for business actions + the AI chat (SSE). |
| **Payout webhooks** | FastAPI signed (HMAC), idempotent endpoint | Idempotency keys, signature verify, reconciled payment record (§6.5). (Supabase Edge Functions optional for lightweight webhooks.) |
| **Deployment** | Docker Compose; **self-hosted Supabase** (recommended) *or* Supabase Cloud | Self-host (Supabase is open-source, runs in Docker) keeps the **data plane on-prem** — consistent with the original mandate, since financial data/receipts/bank details are more sensitive than the already-redacted AI prompts. Cloud is faster to start; confirm which you want. |

**Division of labor (the "where possible" line):**
- **Supabase handles** identity/auth, the Postgres database, **RLS record rules**, file storage, and realtime — and the frontend talks to it directly for **auth, simple reads, uploads, and live updates**.
- **FastAPI handles** everything transactional or orchestrated: the approval engine, budget reservation with row-locking, payout lifecycle + webhooks, journal export, scheduled jobs, and the **AI agent loop** (long-running tool loops + streaming don't belong in Edge Functions).
- **AI read tools execute with the user's token** so RLS auto-scopes them; **AI write tools go through FastAPI** with explicit authorization + confirmation gates + SoD checks.

**Models** (all first-party Claude API features — built via the official Anthropic SDK):

- **Claude Opus 4.8** (`claude-opus-4-8`) — the agent brain, approver reasoning, audit Q&A. 1M context, adaptive thinking, structured outputs, high-res vision.
- **Claude Haiku 4.5** (`claude-haiku-4-5`) — high-volume receipt OCR, auto-categorization, duplicate pre-screening.

---

## 4. Domain modules (lean build, mirrors report §6–§8 minus accounting)

| Module | Contents | Report ref |
|---|---|---|
| **Masters & security** | Company, Branch (custodian/manager), Expense Type & Category (budget-check flags, limits, **default CoA account**), **Chart of Accounts master** (code/name/type/ERP ref — coding reference for export, *not* a GL), **Vendor master with bank accounts** (all payees require bank details), Policy rules, Users/roles, branch assignments, record rules, SoD constraints | §4, §6.1, §12 |
| **Approval engine** (full) | Approval matrix + lines; runtime request lines; **RFI**, **standing + active-approver delegation**, **live add/remove**, **SLA escalation cron**, **immutable amendment log** | §7 |
| **Petty cash** | Float (imprest) + balance, disbursement vouchers (lines, payee type), top-ups/replenishment, reconciliation (cash count vs book + variance) | §6.3 |
| **Expense & reimbursement** | Expense / expense report, cash advances + settlement ledger, reimbursement batches | §6.4 |
| **Vendor payouts** | Provider abstraction (RazorpayX/Cashfree), **beneficiary from vendor/employee master with verified bank account**, payout lifecycle, signed webhooks, idempotency, KYC/penny-drop, optional TDS | §6.5 |
| **Budget control** | Operational budget + reservation ledger + utilization; off/warn/block enforcement (pre-commitment) | §8 |
| **Movement ledger + export** | Signed transaction rows, running balances; **CoA account selected at accounting** (default from category) and attached to each row; **journal/transaction export + integration adapter** to external accounting (carries the account code) | *new (replaces the GL)* |
| **Reporting** | Petty cash register, voucher print, reconciliation statement, expense claim, reimbursement advice, budget utilization, approval SLA/cycle, policy exceptions, payout register, advance ageing | §11 (operational subset; statutory reports drop to the external system) |
| **Dashboards** | Management dashboard + My Wallet | §9 |

---

## 5. The AI layer (cloud LLM, redacted context)

### 5.1 "Prompt mode" = an agent with tool-calling
The chat assistant is an **agentic loop** (Claude Opus 4.8 + tool use), not a chatbot. It answers questions *and* performs actions by calling the **same permission-checked domain operations a human uses**, **under the acting user's identity and record rules**. The AI has no privileges of its own; it is a requester/assistant and **never approves its own work** — SoD (§12.1) holds.

Tool surface (read + **confirmation-gated** writes), e.g.: `get_my_requests`, `get_pending_my_approval`, `get_float_balance`, `get_budget_status`, `explain_rejection`, `search_transactions` (read); `create_voucher`, `create_expense`, `submit_document`, `approve`/`reject`, `request_topup`, `initiate_payout` (write — each requires explicit user confirmation in the UI). Expose these as an **MCP server** so the tool surface is reusable beyond the chat UI.

### 5.2 AI capabilities (value-ranked)
1. **Conversational assistant** (the chat UI) — balances, queues, budgets, status, and confirmation-gated actions.
2. **Receipt/invoice OCR** — vision + **structured outputs** → typed fields (vendor, date, amount, tax, currency, lines, suggested category) → pre-fills capture.
3. **Auto-categorization** — Haiku + rules → type/category + **suggested CoA account** (from the CoA master).
4. **Approver copilot** — summarizes a claim; flags over-budget, missing receipt, abnormal amount, duplicate, requester history; recommends with rationale.
5. **Duplicate / anomaly / fraud flags** — SQL pre-filter → LLM-as-judge; outlier detection.
6. **Budget forecasting + narrative** — burn-rate projections; plain-language Q&A over the data; auto-written management summaries.
7. **Audit copilot** — natural-language interrogation of the amendment log (§7.8).
8. **Email/document ingestion** — forward an invoice → draft payout/voucher.

### 5.3 Guardrails (mandatory)
- **SoD preserved** — tools run as the user; no self-approval; matrix tiers never skipped.
- **RLS as the safety net** — because company/branch scoping lives in Supabase RLS, the AI's read tools (run with the user's token) are auto-scoped at the DB; a prompt-injection or buggy tool still can't read another company's/branch's data. Relational SoD checks (requester ≠ approver, etc.) are enforced in FastAPI on the write path.
- **Confirmation gates** on every state-changing/irreversible action (create, submit, approve, release payout) — this is your maker–checker pattern (§6.5, §12.1) in the UI.
- **No invented numbers** — every figure comes from a tool result and cites its source record; the model never computes balances from memory.
- **Redacted egress** — only the minimal fields a task needs leave the box; receipts/PII minimized; appropriate data-retention settings on the API. (Use Opus 4.8 — no special retention floor.)
- **AI-action audit** — every prompt, tool call, and result logged and attributed to the acting user; folded into the existing immutable audit trail.
- **Cost control** — prompt-cache the system prompt + tool definitions + per-company master data; tier high-volume OCR/classification to Haiku; reserve Opus for the agent and approver reasoning; stream responses.

---

## 6. Phased roadmap

| Phase | Deliverable |
|---|---|
| **0 — Foundation** | Skeleton: **Supabase** (Auth + Postgres + RLS + Storage) + FastAPI + Docker; masters with RLS policies; movement-ledger primitive. **AI service skeleton + chat UI (Supabase auth) + 2–3 read-only tools** → a working "prompt mode" demo. |
| **1 — Approval engine** | Full §7: matrix + runtime, RFI, delegation, live add/remove, SLA cron, amendment log, tests. |
| **2 — Petty cash** | Floats, vouchers, top-ups, reconciliation, replenishment — wired to approvals + ledger. |
| **3 — Expense & reimbursement** | Expense/report, advances + settlement, reimbursement batches. |
| **4 — Budget control** | Operational budget, reservation ledger, utilization, enforcement modes. |
| **5 — Ledger export/integration** | Journal/transaction export + adapter to the external accounting system (CSV/API; pluggable per target). |
| **6 — Vendor payouts** | Provider abstraction, payout lifecycle, signed webhooks, idempotency, beneficiary KYC. |
| **7 — AI capture & write-actions** | Receipt OCR + auto-categorize; confirmation-gated write tools with SoD + AI-action audit. |
| **8 — AI copilots & insight** | Approver copilot, duplicate/anomaly, budget forecasting, audit copilot. |
| **9 — Dashboards, reports, hardening, UAT** | Management + My Wallet dashboards, operational report pack, perf pass, backup/DR, go-live. |

---

## 7. Key risks

| Risk | Mitigation |
|---|---|
| Approval engine is large/complex | It's an isolated module (Phase 1) with table-driven tests; build before the documents that consume it. |
| AI bypassing controls | Tools run as the user; no self-approval; write actions confirmation-gated; SoD enforced in code. |
| Hallucinated finance figures | Numbers only from tool results; cite source record. |
| Data egress / PII | Redact/minimize every payload; on-prem data plane; appropriate retention settings. |
| Payout double-payment | Mandatory idempotency keys + webhook dedupe; status re-query before retry (§6.5). |
| Export drift vs external accounting | Per-target adapter with mapping config (category → account code); reconciliation report. |

---

## 8. Next step

Scope is now firm. The natural next action is **Phase 0**: stand up Supabase (Auth + Postgres + RLS + Storage) and the FastAPI service, the masters + RLS policies + movement-ledger primitive, and the AI service + streaming chat UI (signed in via Supabase) with the first 2–3 read-only tools — a working "prompt mode" demo against seed data. Say the word and I'll start it (and initialize a git repo, since this directory isn't one yet).

---

*Supersedes the AI-options draft. The original full-Odoo design remains in `../reference/odoo19-petty-cash-expense-solution-report.md` for reference; this document reflects the locked, de-scoped direction.*
