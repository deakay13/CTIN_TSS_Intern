# REP Drilldown JSON Diagnostic Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add safe JSON diagnostics that show how much REP data is fetched and how long it takes when users open drilldown from `Xem phiếu`.

**Architecture:** Keep logging inside the REP feature boundary. `SharePointReportRepository` will emit aggregate source-list traces, `SharePointReportDetailRepository` will emit aggregate detail-list traces, and `ReportDetailReadService` will emit one end-to-end drilldown summary event using only metadata counts and durations.

**Tech Stack:** SPFx 1.20, TypeScript 4.7, Jest, SharePoint list repositories

---

### Task 1: Source Repository Trace

**Files:**
- Modify: `src/features/reporting/repositories/SharePointReportRepository.ts`
- Test: `test/features/reporting/repositories/SharePointReportRepository.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
it("emits JSON source fetch diagnostics without raw payload data", async () => {
  const repository = new SharePointReportRepository({} as never);
  const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
  jest.spyOn(repository, "getItems").mockImplementation(async (listTitle: string) => {
    if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
    if (listTitle === "TSS_TicketSLA") return { items: [ticketSlaRow(1)] };
    if (listTitle === "TSS_TicketSLAEvents") return { items: [slaEventRow(1)] };
    return { items: [activityRow(1)] };
  });

  await repository.loadSourceData(sourceRequest());

  const sourceCalls = info.mock.calls.filter(([tag]) => tag === "[TSS_REP_SOURCE_FETCH_TRACE]");
  expect(sourceCalls.length).toBeGreaterThan(0);
  const payload = JSON.parse(String(sourceCalls[0][1]));
  expect(payload).toEqual(expect.objectContaining({
    listTitle: expect.any(String),
    kind: expect.stringMatching(/tickets|related/),
    pageCount: expect.any(Number),
    rawRowCount: expect.any(Number),
    mappedRowCount: expect.any(Number),
    durationMs: expect.any(Number),
  }));
  expect(String(sourceCalls[0][1])).not.toContain("owner@example.com");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\node_modules\.bin\jest --config jest.config.js --runInBand test/features/reporting/repositories/SharePointReportRepository.test.ts -t "emits JSON source fetch diagnostics without raw payload data"`
Expected: FAIL because no `TSS_REP_SOURCE_FETCH_TRACE` console event exists yet.

- [ ] **Step 3: Write minimal implementation**

```ts
private logFetchTrace(tag: string, payload: Record<string, unknown>): void {
  console.info(tag, JSON.stringify({
    timestamp: new Date().toISOString(),
    ...payload,
  }));
}

private async readPages<T>(...): Promise<T[]> {
  const startedAt = Date.now();
  let pageCount = 0;
  let rawRowCount = 0;
  const mapped: T[] = [];
  ...
  while (true) {
    pageCount += 1;
    rawRowCount += page.items.length;
    ...
  }
  this.logFetchTrace("[TSS_REP_SOURCE_FETCH_TRACE]", {
    listTitle,
    kind: budgetKind,
    pageCount,
    rawRowCount,
    mappedRowCount: mapped.length,
    top: REPORT_PAGE_SIZE,
    durationMs: Date.now() - startedAt,
  });
  return mapped;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `.\node_modules\.bin\jest --config jest.config.js --runInBand test/features/reporting/repositories/SharePointReportRepository.test.ts -t "emits JSON source fetch diagnostics without raw payload data"`
Expected: PASS

- [ ] **Step 5: Verify task**

Verify that source traces are emitted from REP only, contain counts/durations only, and do not log raw SharePoint rows or emails.

### Task 2: Detail Repository Trace

**Files:**
- Modify: `src/features/reporting/repositories/SharePointReportDetailRepository.ts`
- Test: `test/features/reporting/repositories/SharePointReportDetailRepository.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
it("emits JSON detail fetch diagnostics for hydrated ticket rows", async () => {
  const repository = new SharePointReportDetailRepository({} as never);
  const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
  jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1), ticketRow(2)] });

  const result = await repository.loadTicketRows([1, 2], new ReportWorkBudget());

  expect(result.value).toHaveLength(2);
  const calls = info.mock.calls.filter(([tag]) => tag === "[TSS_REP_DETAIL_FETCH_TRACE]");
  expect(calls.length).toBeGreaterThan(0);
  const payload = JSON.parse(String(calls[0][1]));
  expect(payload).toEqual(expect.objectContaining({
    listTitle: "TSS_Tickets",
    kind: "tickets",
    rawRowCount: 2,
    mappedRowCount: 2,
    pageCount: 1,
  }));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\node_modules\.bin\jest --config jest.config.js --runInBand test/features/reporting/repositories/SharePointReportDetailRepository.test.ts -t "emits JSON detail fetch diagnostics for hydrated ticket rows"`
Expected: FAIL because no `TSS_REP_DETAIL_FETCH_TRACE` console event exists yet.

- [ ] **Step 3: Write minimal implementation**

```ts
interface IReadTrace {
  rows: readonly Record<string, unknown>[];
  pageCount: number;
  rawRowCount: number;
}

private logDetailFetchTrace(payload: Record<string, unknown>): void {
  console.info("[TSS_REP_DETAIL_FETCH_TRACE]", JSON.stringify({
    timestamp: new Date().toISOString(),
    ...payload,
  }));
}

public async loadTicketRows(...): Promise<IReportDetailRepositoryResult<readonly IReportDrilldownRow[]>> {
  const startedAt = Date.now();
  const read = await this.readRowsByTicketIds(...);
  const result = this.mapResult(ids, read.rows, (row) => this.mapper.mapDrilldown(row));
  this.logDetailFetchTrace({
    listTitle: REPORT_DETAIL_LISTS.tickets,
    kind: "tickets",
    pageCount: read.pageCount,
    rawRowCount: read.rawRowCount,
    mappedRowCount: result.value.length,
    durationMs: Date.now() - startedAt,
  });
  return result;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `.\node_modules\.bin\jest --config jest.config.js --runInBand test/features/reporting/repositories/SharePointReportDetailRepository.test.ts -t "emits JSON detail fetch diagnostics for hydrated ticket rows"`
Expected: PASS

- [ ] **Step 5: Verify task**

Verify that one detail trace is emitted per detail read aggregate, with counts/pages only.

### Task 3: Drilldown Summary Trace

**Files:**
- Modify: `src/features/reporting/services/ReportDetailReadService.ts`
- Test: `test/features/reporting/services/ReportDetailReadService.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
it("emits a safe drilldown summary trace with counts and durations only", async () => {
  const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
  const loadTicketRows = jest.fn().mockResolvedValue({
    value: [
      { ticketId: 1, ticketCode: "TKT-1", status: "Assigned", severityCode: "Normal", customerCode: "CUS-A", projectCode: "PRJ-A" },
    ],
    quarantineEvidence: emptyQuarantineEvidence(),
  });
  const service = new ReportDetailReadService({
    loadTicketRows,
  } as never, { loadSourceData: jest.fn().mockResolvedValue({
    ...source,
    tickets: [{ ...source.tickets[0], primaryAssigneeEmail: "engineer@ctin.vn" }],
  }) });

  await service.loadDrilldown({
    query,
    resolvedFilter,
    population: { kind: "WorkloadEngineer", assigneeEmail: "engineer@ctin.vn" },
    page: { pageSize: 10 },
  });

  const calls = info.mock.calls.filter(([tag]) => tag === "[TSS_REP_DRILLDOWN_TRACE]");
  expect(calls.length).toBe(1);
  const payload = JSON.parse(String(calls[0][1]));
  expect(payload).toEqual(expect.objectContaining({
    populationKind: "WorkloadEngineer",
    pageSize: 10,
    requestedIdCount: 1,
    returnedRowCount: 1,
    sourceCounts: expect.objectContaining({ tickets: 1 }),
  }));
  expect(String(calls[0][1])).not.toContain("engineer@ctin.vn");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\node_modules\.bin\jest --config jest.config.js --runInBand test/features/reporting/services/ReportDetailReadService.test.ts -t "emits a safe drilldown summary trace with counts and durations only"`
Expected: FAIL because no `TSS_REP_DRILLDOWN_TRACE` console event exists yet.

- [ ] **Step 3: Write minimal implementation**

```ts
private logDrilldownTrace(payload: Record<string, unknown>): void {
  console.info("[TSS_REP_DRILLDOWN_TRACE]", JSON.stringify({
    timestamp: new Date().toISOString(),
    ...payload,
  }));
}

public async loadDrilldown(...): Promise<IReportCountedPage<IReportDrilldownRow>> {
  const startedAt = Date.now();
  const sourceStartedAt = Date.now();
  const source = await this.loadSource(...);
  const sourceDurationMs = Date.now() - sourceStartedAt;
  ...
  const hydrateStartedAt = Date.now();
  const hydration = await this.hydrateDrilldownRows(...);
  const hydrateDurationMs = Date.now() - hydrateStartedAt;
  ...
  this.logDrilldownTrace({
    populationKind: population.kind,
    pageSize: page.pageSize,
    requestedIdCount: requestedIds.length,
    returnedRowCount: result.length,
    totalItems: total,
    hasNextLink: nextOffset < ...,
    dataQualityStatus: quality.dataQuality.status,
    candidateTicketCount: quality.dataQuality.candidateTicketCount,
    excludedTicketCount: quality.dataQuality.excludedTicketCount,
    sourceCounts: {
      tickets: source.tickets.length,
      ticketSla: source.ticketSla.length,
      slaEvents: source.slaEvents.length,
      statusActivities: source.statusActivities.length,
    },
    durationMs: {
      sourceLoad: sourceDurationMs,
      hydrate: hydrateDurationMs,
      total: Date.now() - startedAt,
    },
  });
  return { ... };
}
```

- [ ] **Step 4: Run focused tests**

Run: `.\node_modules\.bin\jest --config jest.config.js --runInBand test/features/reporting/services/ReportDetailReadService.test.ts test/features/reporting/repositories/SharePointReportDetailRepository.test.ts test/features/reporting/repositories/SharePointReportRepository.test.ts`
Expected: PASS

- [ ] **Step 5: Verify task**

Verify that drilldown summary logging stays inside REP, does not affect UI state, and leaves worktree unstaged for manual review/commit.
