# TSS HTKT Product Rewrite Design

## Context and decision

CTIN-TSS will become the operational system for the three-region technical-support organization described in `DINH_HUONG_TO_CHUC_HTKT_3_MIEN_V4.docx`. This is a product rewrite from the current project/worklog application, not an additive ticket module and not a long-term legacy coexistence programme.

The existing repository remains valuable as a platform seed: SPFx deployment, React/Fluent UI shell, responsive components, SharePoint REST abstraction, attachment handling, HRM employee/directory integration, Power Automate transport, and Excel import/export utilities. The existing business domain (`projects`, `plans`, `reports`, `categories`, worklog dashboard, project-code sync) will be removed from active navigation and replaced by the HTKT domain once the replacement slices are accepted.

## Goals

- Record every HTKT request from portal, email, hotline, phone, Teams, Zalo, or chat as one traceable ticket.
- Operate Ticket assignment and escalation across Bắc, Trung, Nam with Primary/Backup on-call coverage and L1/L2/L3 responsibility.
- Calculate and monitor project/customer/vendor SLA from authoritative support-project, asset and SLA-policy data.
- Track assets, serial numbers, warranty/vendor service, replacement and RMA activity against the incident that caused it.
- Provide role-scoped operational dashboards and notification/reporting automation.
- Establish reliable operational data for later Knowledge Base, AI assistance, incentive analysis and external integrations.

## Non-goals for the initial product rewrite

- Automatic payroll, OT payment, allowance or reward calculation.
- Replacing HRM, ERP, vendor TAC, telephony, Teams, Zalo, or email systems.
- AI being required for intake, classification, reconciliation, RCA, or ticket closure.
- Implicit migration of legacy project/worklog records into new HTKT data without separately approved mapping and reconciliation.

## Chosen approach

Use a clean HTKT schema in the future TSS SharePoint site and create a vertical-slice application around it. Feature flags protect deployment sequencing, but are transitional; they are not a permanent legacy UI strategy. Existing project/worklog pages are made inactive once their TSS replacements satisfy cutover gates.

### Alternatives rejected

1. **Add Ticket beside existing project/worklog modules:** rejected because it preserves incompatible ownership, data and dashboard models, creating duplicate operational truth.
2. **Rename current modules in place:** rejected because SharePoint internal fields and current services encode project/worklog assumptions; renaming would conceal a schema mismatch and make rollbacks unsafe.
3. **Full rewrite with a new frontend/repository:** rejected because it discards working SPFx, responsive UI, SharePoint and integration infrastructure without advancing HTKT behavior.

## Product architecture

```text
TSS SPFx shell
├── supportAccess       explicit HTKT staff profile, role, region and skill access
├── supportCatalog      customers, support projects, service windows, SLA policies, assets
├── tickets             intake, triage, assignment, lifecycle, communications, audit events
├── onCall              primary/backup rotation and dispatch coverage
├── operationsDashboard scoped queues, SLA risk, workload, critical incidents and quality
├── supportImport       staged import, validation, reconciliation and batch audit
└── core platform       ListRepository, attachments, HRM directory, UI, Power Automate transport
```

### Source of truth

| Concern | Source of truth | Notes |
| --- | --- | --- |
| CTIN identity and department data | Existing HRM SharePoint lists | TSS reads by email; it does not copy or own employee master records. |
| HTKT authorization | `SupportStaffProfiles` and skill/region bindings | Explicit profiles supersede the current three-role `TSSRole` model. |
| Customer/project service obligation | `SupportProjects` | Holds customer and vendor service windows independently. |
| SLA | `SlaPolicies` selected by project + severity + technology | Calendar and policy version are recorded on the ticket. |
| Operational work | `Tickets` plus append-only `TicketEvents`, communications and escalations | Ticket row is the current projection; events are the audit history. |
| Asset/RMA | `Assets` and `AssetRmaCases` | Asset serial lineage is immutable and linked to tickets. |
| Dashboard/reporting | Read models built from the preceding lists | UI and Power Automate use the same metric definitions. |

## Schema and lifecycle rules

### Ticket lifecycle

```text
New → Triaged → Assigned → InProgress
                         ├→ PendingCustomer → InProgress
                         ├→ PendingVendor   → InProgress
                         ├→ PendingChange   → InProgress
                         └→ Resolved → Closed

New | Triaged | Assigned | InProgress | Pending* → Cancelled
```

- `New` requires source, requester/contact information and summary.
- `Triaged` requires severity, support project and a selected SLA policy; asset is required for hardware/RMA cases.
- `Assigned` requires an active assignee eligible for the ticket's region/technology/resolver level.
- `Resolved` requires a technical resolution summary and customer-facing update intent.
- `Closed` requires closure evidence or an explicit closure reason. No ticket is deleted.
- Every lifecycle change, assignment, severity/SLA change, escalation, customer update, vendor/RMA update and attachment operation creates an immutable event with actor, UTC timestamp, old/new values and visibility.

### SLA behavior

- SLA policy identifies response, onsite, workaround, resolution and progress-update targets for a severity.
- A policy identifies either a 24x7 calendar or a named business-hours/holiday calendar.
- The ticket records the policy version and clock anchors selected at triage, preventing later policy changes from rewriting historical performance.
- Customer/vendor pending states pause only the targets approved by that policy; the event timeline records every pause/resume reason.
- Warnings occur at 50% and 80%; breach behavior occurs at 100%. Major/Critical updates follow the policy cadence and do not depend on a browser remaining open.

### Authorization model

`SupportRole` values are `Dispatcher`, `L1`, `L2`, `L3`, `RegionalLead`, `OperationsManager`, and `ExecutiveReader`.

- Support staff can only view/mutate tickets in their permitted region/customer/project scope.
- Dispatchers create and triage; resolver levels handle work permitted to their level and skills.
- Regional leads coordinate regional and approved cross-region activity; OperationsManager has global operational access; ExecutiveReader receives read-only aggregate/detail views defined by policy.
- SharePoint list permissions are the enforcement boundary; React action hiding is usability only.

## Product navigation

The active navigation becomes:

1. Operations dashboard
2. Ticket queue
3. On-call
4. Support projects
5. Assets and RMA
6. SLA policies
7. Support staff and skills
8. Import and reconciliation

Existing `/projects`, `/plans`, `/reports`, `/categories`, and worklog dashboard routes become inactive at cutover. They are not renamed to HTKT concepts because their models are incompatible.

## Delivery and cutover

1. Establish schema, access and deployment configuration in staging.
2. Deliver master data and the ticket lifecycle with test coverage.
3. Enable SLA clocks/automation and the ticket/on-call UI for a pilot customer/project.
4. Reconcile every pilot ticket, SLA deadline, asset serial, RMA event and notification with source records.
5. Enable dashboard/reporting and expand one support-project wave at a time.
6. Retire active legacy navigation only after two stable reporting cycles, a documented export, retention review and explicit business sign-off.

Rollback disables the HTKT feature flag and routes new work to the approved fallback queue. It never deletes ticket/event data; reconciliation identifies work accepted during a failed wave.

## Verification strategy

- Unit tests are written before production code for access, schema mapping, ticket transitions, SLA calculations, escalation, import validation and metrics.
- Staging verification includes list indexes, lookup integrity, permission-denied paths, pagination, concurrent ticket number generation, attachment upload and Power Automate callback behavior.
- Operational UAT covers email/hotline intake, cross-region dispatch, L1→L2→L3 escalation, Major/Critical communication, SLA pause/resume, vendor replacement and closure.
- Full SPFx production build/package runs with Node 18 before each deployable cut.

## Required inputs before connecting production data

- Future TSS site URL and list titles.
- Final list schemas and immutable SharePoint internal field names.
- Business-hours/holiday calendar, severity taxonomy, pause rules and escalation recipients.
- Staff/region/skill source and authorization owners.
- Customer/project/vendor service records, asset serial source, data classification/retention requirements.
- Power Automate production flow contracts and mailbox ownership.
