# Workflow & Architecture Diagrams
## Petty Cash · Expense · Payouts platform with dynamic approval engine + AI assistant

**Companion to:** `../business/prd.md`, `../business/sow.md`, `ai-integration-recommendations.md`
**Date:** June 2026 · **Status:** reflects locked scope (greenfield, Supabase + FastAPI + Next.js + Claude)

> Diagrams are [Mermaid](https://mermaid.js.org/). They render in GitHub, VS Code (Mermaid preview), and most Markdown viewers.

---

## 1. System architecture (components)

```mermaid
graph TB
  subgraph Client["Client — browser / mobile web (Next.js)"]
    UI["Operational UI"]
    CHAT["Chat UI — 'prompt mode'"]
    ADMIN["Admin & dashboards"]
  end

  subgraph SB["Supabase (self-hosted, on-prem)"]
    AUTH["Auth — JWT + claims<br/>(role, company, branches)"]
    DB[("Postgres + RLS<br/>domain + CoA/vendor masters + movement ledger")]
    STORE["Storage — receipts/attachments"]
    RT["Realtime — queues / status"]
  end

  subgraph APP["FastAPI domain service"]
    API["Domain API"]
    WF["Approval engine (§7)"]
    BUD["Budget reservation"]
    PO["Payout orchestration"]
    EXP["Journal export adapter"]
    WORK["Worker — SLA / replenish / poll crons"]
  end

  subgraph AIS["AI service"]
    AGENT["Agent loop — Claude Opus 4.8"]
    OCR["OCR / extract — Haiku 4.5 + vision"]
    REDACT["Redaction / minimization layer"]
    MCP["MCP tool server"]
  end

  subgraph EXT["External"]
    CLAUDE["Claude API"]
    PAYP["Payout provider<br/>(RazorpayX / Cashfree)"]
    ACCT["Company accounting system<br/>(Tally / QuickBooks / SAP)"]
  end

  UI --> AUTH
  UI -->|RLS reads · uploads · realtime| DB
  ADMIN -->|RLS reads| DB
  CHAT --> AGENT
  UI -->|business actions| API

  AGENT --> MCP --> API
  AGENT -->|read tools w/ user JWT| DB
  OCR --> STORE
  AGENT --> REDACT --> CLAUDE
  OCR --> REDACT

  API --> DB
  WF --> DB
  BUD --> DB
  PO --> PAYP
  PO --> DB
  EXP --> ACCT
  WORK --> DB
  PAYP -->|signed webhook| API
```

**Read it as:** the browser talks to **Supabase directly** for auth, RLS-scoped reads, file uploads, and realtime; and to **FastAPI** for business actions and the AI chat. The **AI agent** reaches data through guarded tools (writes) or the user's token (reads, auto-scoped by RLS), and only **redacted/minimized** context ever leaves the box to the Claude API.

---

## 2. End-to-end document process flow

```mermaid
flowchart TD
  subgraph CFG["1 — Configure (Admin)"]
    A1["Branches"]
    A2["Types & Categories<br/>(+ budget flags, default CoA account)"]
    A3["Policies"]
    A4["Approval matrices"]
    A5["Budgets"]
    A6["Chart of Accounts<br/>(imported from ERP)"]
    A7["Vendors + bank accounts"]
  end

  subgraph CAP["2 — Capture"]
    B1["Petty cash voucher"]
    B2["Expense / expense report"]
    B3["Cash advance"]
    B4["Float top-up"]
    B5["Reconciliation"]
  end

  AI1{{"AI: receipt OCR + auto-categorize<br/>(pre-fill, human confirms)"}}

  CFG --> CAP
  AI1 -.assists.-> CAP
  CAP --> C{"3 — Submit"}
  C --> D["Policy checks +<br/>duplicate detection (AI-assisted)"]
  D --> E{"Budget check<br/>required?"}
  E -- "off / within / warn" --> F["Resolve approval matrix"]
  E -- "block & over budget" --> X1["Blocked: fix or cancel"]
  F --> G["Build ordered approver chain<br/>(roles → users, apply delegations)"]
  G --> H[["Dynamic approval<br/>(RFI · delegation · SLA · add/remove)"]]

  AI2{{"AI: approver copilot<br/>(risk flags + recommendation)"}} -.assists.-> H

  H -- "approved" --> I["Reserve budget"]
  I --> J["Account & post — select CoA account<br/>(default from category) → movement ledger"]
  J --> K{"Payment mode"}
  K -- "petty cash" --> K1["Reduce float balance"]
  K -- "reimburse" --> K2["Reimbursement batch"]
  K -- "electronic payout" --> K3[["Vendor payout (see §5)"]]
  K1 --> L["Consume reservation<br/>update utilization"]
  K2 --> L
  K3 --> L
  H -- "rejected" --> X2["Rejected + reason + notify"]
  L --> M[("Dashboards & reports")]
  L --> N["Journal export → external accounting<br/>(carries CoA account code)"]
```

---

## 3. Document & approval lifecycle (state machine)

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> submitted: submit
    submitted --> under_approval: matrix resolved
    under_approval --> under_approval: tier approved (activate next)
    under_approval --> info_requested: request info (SLA paused)
    info_requested --> under_approval: answer received
    under_approval --> approved: last tier approved
    approved --> posted: post to movement ledger
    posted --> paid: pay / payout settled
    paid --> [*]

    submitted --> rejected: reject (reason)
    under_approval --> rejected: reject (reason)
    draft --> cancelled: cancel
    submitted --> cancelled: cancel
    rejected --> draft: resubmit (restart/resume)
    rejected --> [*]
    cancelled --> [*]
```

State is changed only by guarded server actions (FastAPI), never edited directly. Every transition is logged to the immutable audit trail; no hard delete after submission.

---

## 4. AI "prompt mode" — agent loop with confirmation gate & SoD

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Chat UI
    participant AG as AI Agent
    participant RD as Redaction layer
    participant CL as Claude API
    participant MCP as MCP Tools / FastAPI
    participant DB as Supabase RLS

    U->>UI: "Create a voucher: 4,500 taxi to airport"
    UI->>AG: prompt + user JWT
    AG->>RD: assemble minimized context
    RD->>CL: messages + tool defs (redacted)
    CL-->>AG: tool_use - create_voucher(...)
    AG->>MCP: create_voucher (acting as user)
    MCP->>DB: insert DRAFT (RLS-scoped)
    DB-->>MCP: PCV-123 (draft)
    MCP-->>AG: result
    AG-->>UI: "Draft PCV-123 ready. Submit it?" (confirmation gate)
    U->>UI: Confirm
    UI->>AG: confirm
    AG->>MCP: submit_document(PCV-123)
    MCP->>DB: policy + budget checks, resolve matrix
    Note over MCP,DB: SoD enforced, requester != approver
    MCP-->>AG: submitted, pending tier L1
    AG-->>UI: "Submitted. Awaiting Branch Manager (L1)."
```

**Guardrails visible above:** the agent acts under the user's identity (RLS scopes reads), proposes write actions but **stops for explicit confirmation**, and SoD is enforced on the write path. Figures shown to the user always come from a tool result, never the model's memory.

---

## 5. Vendor payout lifecycle (electronic disbursement)

```mermaid
flowchart TD
    A["Approved & posted document"] --> REL{"Release payout<br/>(SoD: releaser ≠ approver)"}
    REL -- "release" --> KYC{"Verified bank account?<br/>(vendor/employee master, penny-drop)"}
    KYC -- "no" --> BLK["Blocked: verify first"]
    KYC -- "yes" --> PO["Create payout<br/>(idempotency key)"]
    PO --> PROC["queued / processing"]
    PROC --> WH[["Signed webhook:<br/>verify + dedupe on event id"]]
    WH -- "processed" --> OK["Store UTR + fees,<br/>reconcile, mark document paid"]
    WH -- "failed / reversed" --> FAIL["Reverse entry,<br/>notify + reopen for retry"]
    PROC -. "no webhook in SLA" .-> POLL["Status-poll fallback"]
    POLL --> WH
    FAIL --> REL
    OK --> EXP["Export to accounting +<br/>payout register"]
```

---

## 6. Imprest (float) cycle

```mermaid
flowchart TD
    F["Float created<br/>(limit + threshold + custodian)"] --> V["Disbursement vouchers<br/>(reduce balance)"]
    V --> BC{"Balance &lt; threshold?"}
    BC -- "no" --> V
    BC -- "yes" --> TU["Top-up request<br/>(auto-suggested by cron)"]
    TU --> AP["Approval matrix"]
    AP --> PR["Replenish to limit<br/>(ledger movement)"]
    PR --> F

    REC["Periodic reconciliation<br/>(cash count vs book)"] --> VAR{"Variance?"}
    VAR -- "yes" --> VP["Post over/short<br/>(stricter approval)"]
    VAR -- "no" --> OKR["Confirmed"]
```

---

*These diagrams are the visual companion to the PRD (`../business/prd.md`) and SOW (`../business/sow.md`).*
