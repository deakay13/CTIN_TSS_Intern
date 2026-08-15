# REP Initial Load Performance Design

## Goal

Reduce the time to first useful REP screen without changing report results or
authorization behavior. On initial entry, users receive KPI data, workload,
and SLA-risk data. Customer/project analysis and SLA timeline data load only
when the user explicitly requests them.

## Evidence

The phase-2 panel mounts all four reporting regions at once. Their view models
start independent reads for the same normalized query and access scope.

The captured Customer/Project drilldown loaded 513 candidate tickets, then
hydrated all 513 detail rows in 26 sequential SharePoint requests to return
only 3 matching rows. The recorded source load was 8.010 seconds, hydration
was 5.354 seconds, and the whole drilldown took 13.509 seconds.

## Scope

Included:

- Keep KPI, workload, and SLA-risk loading on initial REP entry.
- Defer Customer/Project and SLA Timeline reads until the user requests the
  respective report.
- Carry customer and project codes in the report source ticket fact so a
  Customer/Project drilldown filters candidate IDs before requesting detail
  rows.
- Preserve loading, empty, error, retry, RBAC, abort, data-quality, and
  existing pagination behavior.
- Add focused tests for deferred loading and page-only Customer/Project
  hydration.

Excluded:

- Changing SharePoint lists, indexes, limits, or field names.
- Unbounded parallel SharePoint reads or increasing OData page sizes.
- Cross-request caching/shared source snapshots. This remains a separate
  follow-up after measuring the smaller request volume.

## User Experience

Customer/Project and SLA Timeline retain their current report locations but
begin in an idle state. Each section clearly explains that its data has not
yet been loaded and offers a Vietnamese primary action to load it.

After an explicit request, each section uses its existing loading, empty,
error-with-retry, and ready states. Changing the report query/filter resets a
previously loaded deferred section to idle so it cannot display stale data.

The immediate sections keep their current behavior: KPI remains controlled by
the dashboard, while workload and SLA risk load after authorization permits
their regions.

## Architecture And Data Flow

1. `ReportPhase2Panel` passes an explicit `enabled`/load-intent contract to
   Customer/Project and SLA Timeline view models.
2. The deferred view models do not call their services while idle. Their
   action changes the intent and invokes the existing service once.
3. A query/filter change cancels any in-flight request and resets intent to
   idle; retry applies only after an explicit load attempt.
4. `SharePointReportRepository` selects and maps the Customer and Project
   codes needed by `IReportTicketFact`, respecting existing OData
   select/expand rules for lookup fields.
5. `ReportDetailReadService.loadDrilldown` resolves a Customer/Project
   population from these source facts before hydration, computes the requested
   page IDs, and calls `loadTicketRows` only for that page. It no longer
   fetches every candidate solely to compare codes in memory.
6. The continuation token, total count, data-quality exclusions, and sort
   order remain based on the full pre-filtered population.

## Error Handling And Correctness

- Existing `AbortController` generation checks remain authoritative; a late
  deferred response must not replace newer query state.
- RBAC checks stay in `createReportPhase2Services`; UI only controls whether
  an allowed service is invoked.
- The Customer/Project source projection never treats an absent lookup code as
  a match; therefore a code-filtered drilldown cannot hydrate an unrelated
  ticket.
- No UI component creates a repository or reads SharePoint internal field
  names.

## Verification

- Component/view-model tests prove Customer/Project and Timeline make no
  request on mount, make one request after the user action, and reset after a
  query change.
- Repository mapper/query tests prove source ticket fields include correctly
  selected and expanded customer/project codes.
- Service tests prove a Customer/Project drilldown with many candidates
  requests detail rows only for the current page while preserving total and
  next-page behavior.
- Manually capture the existing trace markers with a large data range and
  confirm that initial REP entry has no Customer/Project/Timeline source reads
  and that a 3-row Customer/Project result does not hydrate all candidates.

## Success Criteria

- Initial REP entry no longer starts Customer/Project or SLA Timeline reads.
- A Customer/Project drilldown whose matching result fits on one page issues
  detail reads only for that page, not all source candidates.
- Existing immediate reports and report correctness remain unchanged.
