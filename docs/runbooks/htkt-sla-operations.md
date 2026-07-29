# HTKT SLA Operations

## Mock mode

With `TSS_DATA_SOURCE=mock`, policy versions and alert idempotency records are seeded from JSON then persisted in browser local storage. Clear the site's local-storage keys beginning `ctin-tss:mock-sla-` to reset development data. Do not use this reset in a production SharePoint-backed environment.

## Operational behavior

- Publish a replacement rather than editing a live SLA policy. Existing tickets retain their pinned policy version and clocks.
- A ticket enters SLA tracking at triage. Pending customer/vendor/change pauses its target clocks; returning to InProgress resumes them.
- Monitoring is deterministic from an explicit timestamp. A scheduled Power Automate/SharePoint worker must call the same monitoring service and persist alert candidates using the ticket/target/state/policy-version key.
- Repeated monitoring runs are safe: an already-recorded alert key is ignored.

## SharePoint cutover

Provide `TSS_SLA_DEFINITIONS_LIST_TITLE`, `TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE`, the ticket SLA Lists and the business-calendar List contract. Replace only the mock catalog/calendar/alert repositories; do not move persistence decisions into page components or ticket workflow services.
