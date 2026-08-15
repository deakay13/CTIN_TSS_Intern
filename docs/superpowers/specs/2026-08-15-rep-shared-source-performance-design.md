# REP Shared Source Performance Design

## Goal

Reduce REP initial loading time for `Nguy cơ vi phạm SLA` and `Khối lượng công việc` without deferring either section or changing KPI cache semantics.

## Design

`ReportSourceDataBroker` lives at the Phase 2 composition boundary and wraps the existing source repository. It deduplicates concurrent and near-sequential `loadSourceData` calls by normalized date range, resolved filter, and authorized data-scope fingerprint. A successful snapshot is retained for 15 seconds, which covers the stagger between the two initial sections without becoming a long-lived report cache. The shared request does not use one consumer's abort signal; each consumer still checks its own budget, generation, and mounted state before publishing results.

The source SLA fact gains the already-existing SharePoint `ResolutionDueAt` field. `ReportDetailReadService.loadSlaRisk` builds risk rows from source tickets and source SLA facts, so it no longer hydrates `TSS_Tickets` and `TSS_TicketSLA` again in 17 sequential chunks. Workload and SLA Risk receive the same broker instance from `createReportPhase2Services`.

KPI remains backed by `TSS_ReportSummary` and its existing rebuild/lease flow. Sharing that flow with Phase 2 is intentionally excluded because rebuild uses its own `buildStartedAtUtc` and cache lease semantics.

## Error and authorization behavior

- A source failure is propagated to all active subscribers.
- An aborted consumer stops waiting/publishing but does not cancel a shared request needed by another consumer.
- The broker key includes the resolved authorized scope, preventing cross-scope data reuse.
- No UI or permission behavior changes.

## Verification

- Broker tests prove concurrent equivalent requests invoke the repository once and distinct scope/query requests do not deduplicate.
- SLA Risk tests prove no detail repository hydration is called and `ResolutionDueAt` is preserved.
- Existing focused workload, detail, mapper, and Phase 2 service tests remain green.
- Manual browser verification confirms one source load for Workload + SLA Risk and no repeated 17-chunk detail trace.
