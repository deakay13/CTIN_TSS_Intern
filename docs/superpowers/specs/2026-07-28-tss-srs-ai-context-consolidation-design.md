# TSS SRS v2.0 AI Context Consolidation Design

**Date:** 2026-07-28  
**Status:** Approved for implementation planning  
**Target artifact:** `.docs/documents/tss-srs-v2-ai-context.md`

## 1. Purpose

Create one canonical, AI-readable Markdown document from the eight TSS/TMS SRS v2.0 source documents. The document will be optimized for AI-assisted development and code review while remaining readable and auditable by developers, business analysts, and testers.

The consolidated document will describe the target TSS/TMS requirements. It will not mix in the current repository implementation, reverse-engineered legacy documentation, or inferred implementation status.

## 2. Source of Truth

The only normative inputs are:

1. `0.20260728-SL_SRS-TSS-v2.0.md` — System-level SRS
2. `1.20260728-FL_SRS-ADM-v2.0.md` — Administration and RBAC
3. `2.20260728-FL_SRS-MDM-v2.0.md` — Customer, Project, and Device
4. `3.20260728-FL_SRS-SLA-v2.0.md` — SLA Management
5. `4.20260728-FL_SRS-TKT-v2.0.md` — Ticket Lifecycle
6. `5.20260728-FL_SRS-INT-v2.0.md` — Email and Chat Intake
7. `6.20260728-FL_SRS-FRM-v2.0.md` — Dynamic Forms and Templates
8. `7.20260728-FL_SRS-REP-v2.0.md` — Dashboard and Reports

The source directory is:

`C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS`

Excel conversion metadata, merged-cell descriptions, cell coordinates, empty rows, and other conversion artifacts are non-normative and will be excluded.

## 3. Selected Approach

Use a top-down hybrid structure:

- Begin with a compact system context so an AI can quickly understand the project.
- Present global architecture, actors, access control, terminology, and the end-to-end lifecycle before module details.
- Organize detailed requirements by module and preserve stable requirement identifiers.
- Use structured records inside each module so an AI can retrieve individual requirements accurately.
- End with a unified data model, cross-cutting requirements, and traceability indexes.

This approach combines narrative context with machine-friendly requirement records. It avoids both a noisy verbatim merge and a flat catalog that loses business flow.

## 4. Document Architecture

The target document will use the following top-level structure:

### 4.1. AI Reading Guide

- Document purpose and scope
- Normative sources
- Interpretation rules for `MUST`, `SHOULD`, and `MAY`
- Requirement ID conventions
- Guidance for lookup by requirement, rule, flow, entity, and screen
- Authority and conflict-handling rules

### 4.2. Business Overview

- Current problem
- TSS/TMS solution
- Objectives and business value
- Success criteria
- In-scope and out-of-scope boundaries
- Stakeholders
- Core glossary

### 4.3. System Architecture and Boundaries

- SPFx React/TypeScript application
- SharePoint Lists and Document Libraries
- SharePoint and Teams application surfaces
- HRM read-only integration
- Exchange/Graph and Shared Mailbox integration
- Power Automate and optional Azure Function background processing
- Data ownership and system interface boundaries
- MVP constraints and non-goals

### 4.4. Actors, RBAC, and Data Scope

- Human and system actors
- Actor responsibilities
- Permission Action → Permission Set → Assignment → Data Scope
- Data scopes: All, Region, Support Team, Project, Customer, Own, Assigned, and Participating
- Role-permission matrix
- Deny-by-default and SharePoint site-access prerequisites

### 4.5. End-to-End Business Lifecycle

Describe the full lifecycle:

Intake → confirmation → Ticket creation → triage → assignment → processing and Worklog → SLA tracking → resolution → approval → close, reopen, cancel, or escalation.

The lifecycle will identify where snapshots, audit events, notifications, SLA events, dynamic forms, and permissions apply.

### 4.6. Module Requirements

Modules will appear in dependency-oriented order:

1. ADM — Administration and RBAC
2. MDM — Customer, Project, and Device
3. SLA — SLA Management
4. FRM — Dynamic Forms and Templates
5. TKT — Ticket Lifecycle
6. INT — Email and Chat Intake
7. REP — Dashboard and Reports

Each module will contain:

- Purpose and scope
- Dependencies and consumers
- Actors
- Functional requirements
- Business rules
- Business flows
- Data contract
- Screen contracts derived from wireframes
- Acceptance conditions
- Source references

### 4.7. Unified Data Model

- Entity catalog and relationships
- SharePoint lists and document libraries
- Required, unique, and indexed fields
- Snapshot fields and historical data
- Append-only event/log data
- Soft-delete and deactivation rules
- Cross-module data ownership

### 4.8. Cross-Cutting Requirements

- Performance
- Security
- Data integrity and consistency
- Usability and Teams behavior
- Reliability and availability
- Integration behavior
- Logging, monitoring, and audit
- Maintainability and extensibility

### 4.9. Traceability and Source Map

- FR → BR → Flow → Entity → Screen → Task Type
- Cross-module dependency map
- Source-document map
- Source conflicts
- Unresolved references
- Derived acceptance conditions

## 5. Content Normalization Rules

### 5.1. Requirement Record

Each functional requirement will follow this shape:

```md
#### TKT-FR-08 — Resolve and Close Ticket

- Requirement: ...
- Actors: ...
- Preconditions: ...
- Business rules: ...
- Related flows: ...
- Data entities: ...
- UI behavior: ...
- Validation and failure cases: ...
- Acceptance conditions: ...
- Source: ...
```

Fields without source evidence will be omitted rather than guessed.

### 5.2. Language and Terminology

- Use clear Vietnamese for explanatory text.
- Preserve established English terms such as Ticket, SLA, Intake, Worklog, Data Scope, Permission Set, and Dynamic Form.
- Preserve all identifiers, list names, field names, status values, and integration names exactly when they are normative.
- Define each core term once in the glossary and use it consistently afterward.

### 5.3. Deduplication

- A normative statement will have one canonical location.
- Repeated content will use internal references instead of copied paragraphs.
- Global rules belong in the cross-cutting or architecture section.
- Module-specific refinements remain in the relevant module.

### 5.4. Source Authority and Conflicts

- The system-level SRS governs global scope, architecture, interfaces, actors, and non-functional constraints.
- A feature-level SRS governs detailed behavior inside its module.
- A feature-level requirement may refine a system-level statement but may not silently contradict it.
- A real contradiction will be recorded under `Source Conflict` with both sources.
- Missing or invalid cross-references will be recorded under `Unresolved Reference`.

### 5.5. Derived Content

- No new business requirement may be invented.
- Acceptance conditions assembled from an existing requirement, rule, or flow will be labeled `Derived`.
- Explanatory summaries may rephrase source material but must not change its meaning.

## 6. Wireframe-to-Screen Contract Conversion

Raw wireframe tables will not be copied. Each usable wireframe will become a structured Screen Contract:

- Screen name and purpose
- Route or menu location when specified
- Authorized actors and permissions
- Input and display fields
- Primary and secondary actions
- Validation rules
- Loading, empty, success, and failure states supported by the sources
- Navigation and resulting business state
- Related requirements, rules, flows, and entities
- Source reference

If a wireframe lacks evidence for a field or behavior, that item will be omitted. No visual or interaction behavior will be invented.

## 7. Consolidation Data Flow

1. Inventory every source document by module.
2. Extract FR, BR, Flow, actor, entity/field, NFR, and wireframe identifiers.
3. Remove Excel-to-Markdown conversion artifacts.
4. Normalize terminology and requirement record shapes.
5. Build cross-module relationships:
   - ADM supplies authorization and routing.
   - MDM supplies Customer, Project, Device, and Serial Number data.
   - SLA supplies policies, calendars, deadlines, and events.
   - FRM supplies versioned forms and notification templates.
   - TKT owns the central Ticket lifecycle.
   - INT creates and converts Intake records into Tickets.
   - REP consumes Ticket, SLA, Worklog, and scope-controlled reporting data.
6. Render a compact Quick Context followed by the complete specification.
7. Build internal links and traceability indexes.
8. Run coverage and consistency checks.

## 8. Error and Ambiguity Handling

- Duplicate identifier with different content: record as `Source Conflict`.
- Reference to a missing identifier: record as `Unresolved Reference`.
- Insufficient wireframe evidence: include only supported Screen Contract fields.
- Derived acceptance condition: mark as `Derived`.
- Content outside the SRS v2.0 source set: exclude it.
- Ambiguous source wording: preserve the narrowest supported interpretation and call out the ambiguity.
- No placeholders such as `TODO` or `TBD` are allowed in the completed artifact.

## 9. Quality Assurance

Before delivery, verify:

1. The number of FR, BR, and Flow identifiers per module matches the source inventory.
2. Every preserved identifier has a stable heading or anchor.
3. Every requirement record includes a source reference.
4. Internal links and cross-references resolve.
5. No identifier has conflicting duplicate definitions without a `Source Conflict` entry.
6. No missing references are hidden; they appear under `Unresolved Reference`.
7. All Screen Contracts are traceable to source wireframes or requirements.
8. No Excel conversion metadata remains in normative sections.
9. No current-code or legacy reverse-engineered behavior has entered the target SRS.
10. The document works in two reading modes:
    - Sequential reading from Quick Context to detailed requirements
    - Direct lookup by requirement, rule, flow, entity, or screen

## 10. Deliverable and Repository Safety

The implementation will create:

`C:\Users\ASUS\Documents\company-project\ctin-tss\.docs\documents\tss-srs-v2-ai-context.md`

The consolidation work must not alter unrelated repository files or incorporate the existing uncommitted changes in:

- `.gitignore`
- `config/package-solution.json`
- `src/webparts/tss/TssWebPart.manifest.json`

The final artifact will be validated as a standalone Markdown context document suitable for AI-assisted implementation and review.
