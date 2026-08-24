# ADM Domain/Specialization/Technology — Gate 0 Plan

> **Execution status:** Documentation package completed on 2026-08-24. SharePoint provisioning and source-code changes are intentionally not part of this plan.

**Goal:** Establish a reviewable ADM change contract, technical design, traceability, and seed candidate that permit Phase 1A without allowing Phase 2 Ticket work.

**Architecture:** Preserve the two approved macro phases. Additive ADM master data uses Domain → Specialization → Technology; capability entries join Employee and Specialization with a stable unique key. Ticket data remains a future optional compatibility contract.

**Tech Stack:** Markdown and JSON documentation; SharePoint target schema; existing SPFx/React runtime is read as evidence only.

---

### Task 1: Establish source-controlled requirement overlay

**Files:**
- Create: .docs/documents/2026-08-24-adm-domain-specialization-srs-change-addendum.md
- Modify: .docs/documents/README.md

- [x] Preserve the workbook-derived tss-srs-v2-ai-context.md as the baseline source.
- [x] Record ADM-FR/BR/flow deltas, the exact Data Contract, traceability, and Phase 2 TKT deferral in a BA-approved addendum.
- [x] State explicitly that no Ticket field or runtime activation is authorized by the addendum.

### Task 2: Lock Technical Design

**Files:**
- Create: docs/superpowers/specs/2026-08-24-adm-domain-specialization-gate-0-design.md

- [x] Define list/field internal-name targets, lookup targets, choices, indexes, unique enforcement, capability compound-key encoding, migration ID, idempotency, schema inspection, and rollback boundaries.
- [x] Reconcile capability Region with ADM routing’s existing canonical values and defer runtime region changes to a later impact-gated phase.
- [x] Define Team Scope Specialization behavior while keeping Ticket routing production-disabled.

### Task 3: Prepare seed review input

**Files:**
- Create: .docs/analysis/2026-08-24-adm-domain-specialization-seed-candidate.json

- [x] Convert the raw client taxonomy into code-stable Domain, Specialization, and Technology candidates.
- [x] Retain aliases and explicit review flags for duplicate/context-sensitive terms.
- [x] Mark the dataset as candidate-only; Phase 1B imports it only after BA/owner sign-off.

### Task 4: Update derived contract discovery

**Files:**
- Modify: .docs/documents/tss-adm-sharepoint-lists-srs-v2.md
- Modify: .docs/documents/tss-sharepoint-lists-srs-v2-index.md
- Modify: .docs/analysis/2026-08-24-adm-domain-specialization-technology-analysis.md
- Modify: .docs/analysis/README.md

- [x] Add the four ADM lists and Specialization Team Scope to the derived contracts, naming the addendum as their source overlay.
- [x] Link the Gate 0 deliverables from the roadmap and analysis index.
- [x] Verify Markdown links, JSON syntax, field agreement across artifacts, and absence of Ticket provisioning authorization.
