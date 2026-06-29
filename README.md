# Petty Cash · Expense · Payouts Platform

Solution design and planning documents for a multi-company / multi-branch platform managing **petty cash (imprest floats), employee expenses & reimbursements, and electronic vendor payouts**, governed by a **dynamic approval-matrix engine**, with a built-in **AI assistant ("prompt mode")** and AI-assisted capture, review, and insight.

The platform keeps a lightweight **internal movement ledger** and **exports journals to an existing accounting system**. A **Chart of Accounts master** (selectable per transaction and attached to the export) and a **Vendor master with bank-account details** support payment coding and disbursement — it does not implement a full general ledger.

## Documents

| File | Purpose |
|---|---|
| [`ai-integration-recommendations.md`](ai-integration-recommendations.md) | Scoped solution architecture + AI integration plan |
| [`prd.md`](prd.md) | Product Requirements Document |
| [`sow.md`](sow.md) | Statement of Work |
| [`workflow-diagram.md`](workflow-diagram.md) | Architecture & workflow diagrams (Mermaid) |
| [`odoo19-petty-cash-expense-solution-report.md`](odoo19-petty-cash-expense-solution-report.md) | Original full-Odoo design (reference / superseded) |

## Stack (planned)

- **Supabase** — Auth, Postgres, Row Level Security, Storage, Realtime
- **FastAPI** (Python) — domain services, approval engine, payouts, journal export
- **Next.js / React** (TypeScript) — operational UI, chat UI, admin & dashboards
- **Anthropic Claude** — Opus 4.8 (agent/reasoning) + Haiku 4.5 (OCR/classification), with redacted context

> Status: design & planning. Implementation follows the 9-milestone roadmap in the SOW.
