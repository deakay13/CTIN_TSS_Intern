# HTKT SLA Module Design

## Decision

CTIN-TSS will provide a complete SLA module that runs without a SharePoint site by using versioned JSON seed data and browser-local mock repositories. Every UI and workflow service depends on a repository interface, so a SharePoint adapter can replace the mock adapter after the environment owner provides the target lists.

## Scope

The module owns four bounded areas:

1. **SLA policy catalog** — list, create a new immutable version, retire an active version, validate thresholds and target durations.
2. **Working calendars** — 24x7 or a named business-hours calendar with weekly working days, time ranges and date-only holidays.
3. **Ticket SLA projection** — on triage, pin the selected policy ID and version on the ticket, calculate response/resolution due dates, and retain independent clocks per target.
4. **SLA monitoring** — calculate OnTrack/Warning/AtRisk/Breached from persisted clocks, emit idempotent warning/breach records and expose the current state to ticket queue/detail and the operations dashboard.

## Storage and adapters

`supportSla` defines the domain interfaces and services. `supportMock` provides browser-local implementations which:

- seed empty local storage from typed JSON fixtures;
- use a stable storage namespace and schema version;
- clone records on all reads/writes so callers cannot mutate state out of band;
- expose a reset operation only for development/test use;
- append an SLA audit record for every policy change, pause, resume, warning and breach.

No mock-specific condition is permitted in a page or workflow service. Composition in a single `SupportDataSourceFactory` selects mock mode while `TSS_DATA_SOURCE=mock`; the future SharePoint factory will supply the same interfaces.

## Policy and calendar rules

- A policy is scoped to one support project and severity.
- A policy version is immutable after publication. Replacing it creates version `previous.version + 1`, retires the previous active version, and preserves it for existing tickets.
- `responseMinutes` is mandatory and positive. Optional onsite, workaround, resolution and update targets are positive when present.
- Warning and risk percentages must be `0 <= warning < risk < 100`.
- A policy references `AlwaysOn` or a named business calendar. Business calendars validate a nonempty work-week, `0 <= start < end <= 1440`, and holidays as ISO `YYYY-MM-DD` dates.

## Ticket workflow rules

Triage resolves the policy from the support catalog, pins `slaPolicyId` and `slaPolicyVersion`, creates response and optional resolution clocks, calculates deadlines, and appends one `SlaUpdated` ticket event. A ticket may not transition to `Triaged` without this SLA projection.

Entering `PendingCustomer`, `PendingVendor`, or `PendingChange` applies only the pause targets declared by the selected policy. Returning to `InProgress` resumes those same clocks. The pause reason and elapsed duration are immutable audit data. Resolve/close stop monitoring without deleting clocks.

## Monitoring and escalation

`SlaMonitoringService` is deterministic: it accepts a ticket projection, its clocks, its pinned policy and an `asOf` time and returns current target states plus notification candidates. It does not call a browser timer, network API or UI directly.

`SlaAlertRepository` records a key made from ticket ID, target, state and policy version. A duplicate key is ignored, making repeated job runs safe. A future Power Automate/SharePoint worker invokes the same service periodically; mock mode offers an explicit refresh action for development.

## UI

The SLA page contains:

- policy table with project, severity, version, calendar, targets and active/retired state;
- create-version panel that never edits a published policy in place;
- calendar panel for working days/hours and holidays;
- SLA status summary with warning/at-risk/breached counts from mock tickets.

UI components remain presentational. View models invoke focused catalog/monitoring services. They never read local storage or JSON directly.

## Error handling and access

Only `ManageCatalog` can publish/retire policies and update calendars. Ticket actions retain their existing role and ticket-scope checks. Invalid configuration, missing pinned policy, nonpositive target duration and unauthorized changes fail with a user-safe error; no partially mutated record is returned.

## Testing

Tests are written first for policy validation/version rollover, business calendar calculations, local mock persistence and cloning, triage projection, pending-state pause/resume, monitoring thresholds, alert idempotency and role denial. Existing ticket workflow, catalog and queue tests are expanded where their public contracts change.

## Explicit exclusions

- A browser tab is not an SLA scheduler; mock refresh is a development affordance only.
- Sending email/Teams notifications is deferred until the target Power Automate contract exists. This module persists idempotent alert candidates instead.
- SharePoint list creation is deferred until the site/list titles and field internal names are supplied.
