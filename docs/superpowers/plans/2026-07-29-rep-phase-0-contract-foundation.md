# REP Phase 0 Contract Foundation Implementation Plan

> [!CAUTION]
> **Superseded on 2026-07-31. Do not execute this plan.** It implements a
> mock-only boundary that is no longer approved. After review of
> [`REP Phase 0 — SharePoint On-Demand Summary Design`](../specs/2026-07-31-rep-phase-0-sharepoint-on-demand-summary-design.md),
> generate a new implementation plan.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the REP-owned contracts, policies, services, deterministic fixtures, mock adapters, and reusable tests that let REP-1 through REP-3 develop independently of production ADM/TKT/SLA/MDM/FRM integrations.

**Architecture:** Add a bounded `src/features/reporting/` feature that owns every report-facing type and port. Keep all mock implementations under `src/features/supportMock/`, inject authorization/read/Saved View/export ports into REP services, and enforce `user filter AND effective Data Scope` before producing any read model.

**Tech Stack:** SPFx 1.20, React 17 compatibility, TypeScript 4.7, Jest 29 with ts-jest, Node `>=18.17.1 <19.0.0`.

## Global Constraints

- Follow [`REP Phase 0 Contract Foundation Design Spec`](../specs/2026-07-29-rep-phase-0-contract-foundation-design.md).
- Follow [`REP Phased Delivery Roadmap`](../specs/2026-07-29-rep-phased-delivery-roadmap-design.md).
- Follow `Page/Component → ViewModel → Service → Repository`; Phase 0 creates no Page, Component, or ViewModel.
- Do not import implementation or model files from `supportAccess`, `tickets`, `supportSla`, `supportCatalog`, or `supportOrganization` into `reporting`.
- Do not modify `src/features/operationsDashboard/` or its tests in Phase 0.
- Do not create SharePoint adapters, OData queries, UI, routes, runtime composition, `.env` changes, or `TSS_ReportSummary` jobs.
- Do not add dependencies or modify `package-lock.json`.
- Do not create empty folders or empty index files.
- Review any file approaching 250 lines and split by responsibility when the file has more than one reason to change.
- Preserve all existing worktree changes, especially current `supportOrganization` edits; do not touch those files.
- Do not create a branch/worktree, stage, commit, push, merge, rebase, or create a PR unless the user explicitly requests that Git mutation in the current turn.
- The suggested commit messages in this plan are handoff text only. Do not execute them without explicit user authorization.
- GitNexus currently has no `ctin-tss` index. At execution start, call `mcp__gitnexus__list_repos`; if `ctin-tss` is still absent, record the limitation and continue with direct source inspection. Do not auto-run indexing.
- Use double quotes in new TypeScript files to match the surrounding reporting/dashboard code.
- Use exact, deterministic dates and injected clocks in tests; do not rely on the current clock.

## Preflight

Before Task 1:

```powershell
node --version
git status --short
git branch --show-current
```

Expected:

- Node is `>=18.17.1 <19.0.0`; if not, activate a supported Node 18
  runtime before installing, testing, linting, or building.
- The current branch is visible.
- Existing unrelated `supportOrganization` changes remain present and untouched.
- The two approved REP design specs may be untracked.

Read:

- `AGENTS.md`
- `.docs/knowledge/architecture/feature-code-architecture.md`
- `docs/superpowers/specs/2026-07-29-rep-phase-0-contract-foundation-design.md`
- `docs/superpowers/specs/2026-07-29-rep-phased-delivery-roadmap-design.md`

## Locked File Map

### REP feature

| File | Responsibility |
| --- | --- |
| `src/features/reporting/domain/models/ReportAccess.ts` | REP action codes and effective scope contract |
| `src/features/reporting/domain/models/ReportErrors.ts` | Safe domain error codes and error type |
| `src/features/reporting/domain/models/ReportFilter.ts` | Filter input, normalized filter, date range |
| `src/features/reporting/domain/models/ReportQuery.ts` | Filter-options query and immutable effective query |
| `src/features/reporting/domain/models/ReportReadModels.ts` | KPI, widget, drill-down, page, and filter-option DTOs |
| `src/features/reporting/domain/models/ReportFacts.ts` | REP-owned normalized facts used by policies and mocks |
| `src/features/reporting/domain/models/ReportSavedView.ts` | Saved View and export DTOs |
| `src/features/reporting/domain/models/index.ts` | Public domain model exports |
| `src/features/reporting/domain/policies/ReportFilterPolicy.ts` | Date/filter normalization and option sanitization |
| `src/features/reporting/domain/policies/ReportScopePolicy.ts` | Pure Data Scope matching |
| `src/features/reporting/domain/policies/ReportMetricPolicy.ts` | KPI and drill-down metric predicates |
| `src/features/reporting/domain/policies/ReportSavedViewPolicy.ts` | Saved View parsing, naming, ownership rules |
| `src/features/reporting/domain/policies/index.ts` | Policy exports |
| `src/features/reporting/repositories/interfaces/IReportReadRepository.ts` | Read port |
| `src/features/reporting/repositories/interfaces/ISavedViewRepository.ts` | Saved View persistence port |
| `src/features/reporting/repositories/interfaces/index.ts` | Repository port exports |
| `src/features/reporting/services/ports/IReportAuthorizationPort.ts` | Authorization port |
| `src/features/reporting/services/ports/IReportExportPort.ts` | Export port |
| `src/features/reporting/services/ports/index.ts` | Service port exports |
| `src/features/reporting/services/ReportQueryService.ts` | Authorization → filter options → normalized query |
| `src/features/reporting/services/ReportDashboardService.ts` | Independent widget orchestration |
| `src/features/reporting/services/ReportSavedViewService.ts` | Saved View use cases |
| `src/features/reporting/services/ReportExportService.ts` | Export authorization, count, and limit policy |
| `src/features/reporting/services/index.ts` | Service exports |
| `src/features/reporting/index.ts` | Deliberate public REP API |

### Mock adapters

| File | Responsibility |
| --- | --- |
| `src/features/supportMock/data/reporting/reportFacts.ts` | Deterministic Ticket/Activity/SLA event fixtures |
| `src/features/supportMock/MockReportAuthorizationAdapter.ts` | Configurable action-to-scope authorization |
| `src/features/supportMock/MockReportProjection.ts` | Query filtering and mock report projections |
| `src/features/supportMock/MockReportReadRepository.ts` | `IReportReadRepository` mock adapter |
| `src/features/supportMock/MockSavedViewRepository.ts` | In-memory Saved View adapter |
| `src/features/supportMock/MockReportExportAdapter.ts` | In-memory export artifact adapter |
| `src/features/supportMock/index.ts` | Public mock exports |

### Tests

| File | Responsibility |
| --- | --- |
| `test/features/reporting/domain/reportContracts.test.ts` | Compile/runtime shape smoke tests |
| `test/features/reporting/domain/ReportFilterPolicy.test.ts` | Filter/date normalization |
| `test/features/reporting/domain/ReportScopePolicy.test.ts` | All keyed/dynamic scope semantics |
| `test/features/reporting/domain/ReportMetricPolicy.test.ts` | KPI and metric predicates |
| `test/features/reporting/contracts/reportReadRepositoryContract.ts` | Reusable read adapter contract suite |
| `test/features/reporting/contracts/MockReportReadRepository.contract.test.ts` | Contract suite registration for mock |
| `test/features/reporting/services/ReportQueryService.test.ts` | Authorization and query ordering |
| `test/features/reporting/services/ReportDashboardService.test.ts` | Widget isolation |
| `test/features/reporting/services/ReportSavedViewService.test.ts` | Ownership/share/restore |
| `test/features/reporting/services/ReportExportService.test.ts` | Export action, count, limit, same-query |
| `test/features/reporting/architecture/reportingBoundary.test.ts` | Forbidden cross-feature imports |

---

### Task 1: REP Domain Contracts And Public Model Surface

**Files:**

- Create: `src/features/reporting/domain/models/ReportAccess.ts`
- Create: `src/features/reporting/domain/models/ReportErrors.ts`
- Create: `src/features/reporting/domain/models/ReportFilter.ts`
- Create: `src/features/reporting/domain/models/ReportQuery.ts`
- Create: `src/features/reporting/domain/models/ReportReadModels.ts`
- Create: `src/features/reporting/domain/models/ReportFacts.ts`
- Create: `src/features/reporting/domain/models/ReportSavedView.ts`
- Create: `src/features/reporting/domain/models/index.ts`
- Create: `src/features/reporting/index.ts`
- Test: `test/features/reporting/domain/reportContracts.test.ts`

**Interfaces:**

- Consumes: None.
- Produces:
  - `REPORT_ACTION_CODES`
  - `ReportActionCode`
  - `IReportAccessContext`
  - `ReportScopeClause`
  - `IReportFilterInput`
  - `INormalizedReportFilter`
  - `IReportFilterOptionsQuery`
  - `IReportQuery`
  - Every read model from the approved spec
  - `IReportTicketFact`, `IReportActivityFact`, `IReportSlaEventFact`
  - Saved View/export DTOs
  - `ReportDomainError`

- [ ] **Step 1: Write the failing contract smoke test**

```typescript
import {
  REPORT_ACTION_CODES,
  ReportDomainError,
  type IReportAccessContext,
  type IReportFilterInput,
  type IReportKpis,
  type IReportQuery,
  type IReportSavedView,
} from "@features/reporting";

describe("REP domain contracts", () => {
  it("exposes stable action, scope, query, KPI, and Saved View contracts", () => {
    const access: IReportAccessContext = {
      principalEmail: "lead@ctin.vn",
      all: false,
      clauses: [{ kind: "Region", keys: ["MB"] }],
    };
    const input: IReportFilterInput = {
      projectCodes: ["PRJ-A"],
    };
    const query: IReportQuery = {
      access,
      filter: {
        dateRange: {
          fromInclusive: "2026-07-01T00:00:00.000Z",
          toExclusive: "2026-08-01T00:00:00.000Z",
          timeZone: "Asia/Ho_Chi_Minh",
        },
        regionKeys: ["MB"],
        customerCodes: [],
        projectCodes: input.projectCodes || [],
        teamKeys: [],
        assigneeEmails: [],
        ticketTypeKeys: [],
        severityKeys: [],
        statusKeys: [],
        slaStatusKeys: [],
      },
    };
    const kpis: IReportKpis = {
      newCount: 1,
      openCount: 2,
      inProgressCount: 1,
      waitingCount: 0,
      resolvedCount: 0,
      closedCount: 0,
      criticalCount: 1,
      unassignedCount: 0,
      atRiskCount: 1,
      breachedCount: 0,
    };
    const savedView: IReportSavedView = {
      id: "1",
      viewName: "Miền Bắc",
      ownerEmail: "lead@ctin.vn",
      reportType: "Dashboard",
      filter: { schemaVersion: 1, filter: input },
    };

    expect(REPORT_ACTION_CODES.DASHBOARD_VIEW).toBe("report.dashboard.view");
    expect(query.access).toBe(access);
    expect(kpis.openCount).toBe(2);
    expect(savedView.filter.schemaVersion).toBe(1);
    expect(new ReportDomainError("FORBIDDEN", "Denied").code).toBe("FORBIDDEN");
  });
});
```

- [ ] **Step 2: Run the test and verify the module is absent**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/domain/reportContracts.test.ts
```

Expected: FAIL because `@features/reporting` does not exist.

- [ ] **Step 3: Implement access and error contracts**

`ReportAccess.ts`:

```typescript
export const REPORT_ACTION_CODES = {
  DASHBOARD_VIEW: "report.dashboard.view",
  EXPORT: "report.export",
  VIEW_SAVE: "report.view.save",
  VIEW_SHARE: "report.view.share",
} as const;

export type ReportActionCode =
  (typeof REPORT_ACTION_CODES)[keyof typeof REPORT_ACTION_CODES];

export type ReportKeyedScopeKind =
  | "Region"
  | "Team"
  | "Project"
  | "Customer";

export type ReportDynamicScopeKind =
  | "Own"
  | "Assigned"
  | "Participating";

export type ReportScopeClause =
  | {
      readonly kind: ReportKeyedScopeKind;
      readonly keys: readonly string[];
    }
  | {
      readonly kind: ReportDynamicScopeKind;
      readonly principalEmail: string;
    };

export interface IReportAccessContext {
  readonly principalEmail: string;
  readonly all: boolean;
  readonly clauses: readonly ReportScopeClause[];
}
```

`ReportErrors.ts`:

```typescript
export type ReportErrorCode =
  | "FORBIDDEN"
  | "INVALID_FILTER"
  | "INVALID_SAVED_VIEW"
  | "QUERY_FAILED"
  | "EXPORT_LIMIT_EXCEEDED";

export class ReportDomainError extends Error {
  public constructor(
    public readonly code: ReportErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ReportDomainError";
    Object.setPrototypeOf(this, ReportDomainError.prototype);
  }
}
```

- [ ] **Step 4: Implement filter and query contracts**

`ReportFilter.ts`:

```typescript
export interface IReportDateRange {
  readonly fromInclusive: string;
  readonly toExclusive: string;
  readonly timeZone: string;
}

export interface IReportFilterInput {
  readonly dateRange?: IReportDateRange;
  readonly regionKeys?: readonly string[];
  readonly customerCodes?: readonly string[];
  readonly projectCodes?: readonly string[];
  readonly teamKeys?: readonly string[];
  readonly assigneeEmails?: readonly string[];
  readonly ticketTypeKeys?: readonly string[];
  readonly severityKeys?: readonly string[];
  readonly statusKeys?: readonly string[];
  readonly slaStatusKeys?: readonly string[];
}

export interface INormalizedReportFilter {
  readonly dateRange: IReportDateRange;
  readonly regionKeys: readonly string[];
  readonly customerCodes: readonly string[];
  readonly projectCodes: readonly string[];
  readonly teamKeys: readonly string[];
  readonly assigneeEmails: readonly string[];
  readonly ticketTypeKeys: readonly string[];
  readonly severityKeys: readonly string[];
  readonly statusKeys: readonly string[];
  readonly slaStatusKeys: readonly string[];
}
```

`ReportQuery.ts`:

```typescript
import type { IReportAccessContext } from "./ReportAccess";
import type {
  INormalizedReportFilter,
  IReportDateRange,
} from "./ReportFilter";

export interface IReportFilterOptionsQuery {
  readonly dateRange: IReportDateRange;
  readonly access: IReportAccessContext;
}

export interface IReportQuery {
  readonly filter: INormalizedReportFilter;
  readonly access: IReportAccessContext;
}
```

- [ ] **Step 5: Implement read-model contracts**

Create the exact interfaces below in `ReportReadModels.ts`:

```typescript
export type ReportSlaStatusKey =
  | "OnTrack"
  | "AtRisk"
  | "Breached"
  | "Met"
  | "NotConfigured";

export type ReportMetricKey =
  | "New"
  | "Open"
  | "InProgress"
  | "Waiting"
  | "Resolved"
  | "Closed"
  | "Critical"
  | "Unassigned"
  | "AtRisk"
  | "Breached";

export interface IReportKpis {
  readonly newCount: number;
  readonly openCount: number;
  readonly inProgressCount: number;
  readonly waitingCount: number;
  readonly resolvedCount: number;
  readonly closedCount: number;
  readonly criticalCount: number;
  readonly unassignedCount: number;
  readonly atRiskCount: number;
  readonly breachedCount: number;
}

export interface IReportDimensionOption {
  readonly key: string;
  readonly label: string;
}

export interface IReportFilterOptions {
  readonly regions: readonly IReportDimensionOption[];
  readonly customers: readonly IReportDimensionOption[];
  readonly projects: readonly IReportDimensionOption[];
  readonly teams: readonly IReportDimensionOption[];
  readonly assignees: readonly IReportDimensionOption[];
  readonly ticketTypes: readonly IReportDimensionOption[];
  readonly severities: readonly IReportDimensionOption[];
  readonly statuses: readonly IReportDimensionOption[];
  readonly slaStatuses: readonly IReportDimensionOption[];
}

export interface IReportSlaRiskRow {
  readonly ticketId: string;
  readonly ticketCode: string;
  readonly summary: string;
  readonly severityKey: string;
  readonly projectCode: string;
  readonly slaStatus: ReportSlaStatusKey;
  readonly remainingMinutes?: number;
  readonly deadlineAt?: string;
}

export interface IReportWorkloadRow {
  readonly groupKind: "Team" | "Assignee";
  readonly groupKey: string;
  readonly groupLabel: string;
  readonly assignedCount: number;
  readonly inProgressCount: number;
  readonly waitingCount: number;
  readonly overdueCount: number;
  readonly closedCount: number;
  readonly worklogDurationMinutes?: number;
}

export interface IReportDimensionCount {
  readonly key: string;
  readonly label: string;
  readonly count: number;
}

export interface IReportCustomerProjectMetrics {
  readonly customerCode: string;
  readonly projectCode: string;
  readonly ticketVolume: number;
  readonly slaMetCount: number;
  readonly slaBreachedCount: number;
  readonly averageResponseMinutes?: number;
  readonly averageResolutionMinutes?: number;
  readonly topTicketTypes: readonly IReportDimensionCount[];
  readonly topRootCauses: readonly IReportDimensionCount[];
}

export interface IReportSlaTimelineMetrics {
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
  readonly ticketCount: number;
  readonly warningCount: number;
  readonly breachCount: number;
  readonly pauseCount: number;
  readonly resumeCount: number;
  readonly escalationCount: number;
  readonly warningRatio: number;
  readonly breachRatio: number;
}

export interface IReportDrilldownRow {
  readonly ticketId: string;
  readonly ticketCode: string;
  readonly summary: string;
  readonly statusKey: string;
  readonly severityKey: string;
  readonly slaStatus: ReportSlaStatusKey;
  readonly customerCode: string;
  readonly projectCode: string;
  readonly teamKey?: string;
  readonly assigneeEmail?: string;
  readonly createdAt: string;
  readonly closedAt?: string;
}

export interface IReportPageRequest {
  readonly pageSize: number;
  readonly continuationToken?: string;
}

export interface IReportPage<T> {
  readonly items: readonly T[];
  readonly continuationToken?: string;
  readonly totalCount?: number;
}
```

- [ ] **Step 6: Implement normalized fact contracts**

`ReportFacts.ts`:

```typescript
import type { ReportSlaStatusKey } from "./ReportReadModels";

export interface IReportTicketFact {
  readonly ticketId: string;
  readonly ticketCode: string;
  readonly summary: string;
  readonly createdAt: string;
  readonly closedAt?: string;
  readonly isSoftDeleted: boolean;
  readonly regionKey: string;
  readonly customerCode: string;
  readonly projectCode: string;
  readonly teamKey?: string;
  readonly ownerEmail: string;
  readonly assigneeEmail?: string;
  readonly participantEmails: readonly string[];
  readonly ticketTypeKey: string;
  readonly severityKey: string;
  readonly statusKey: string;
  readonly slaStatus: ReportSlaStatusKey;
  readonly slaDefinitionKey?: string;
  readonly remainingMinutes?: number;
  readonly deadlineAt?: string;
  readonly responseMinutesActual?: number;
  readonly resolutionMinutesActual?: number;
  readonly rootCauseKey?: string;
}

export interface IReportActivityFact {
  readonly activityId: string;
  readonly ticketId: string;
  readonly activityType: "Worklog" | "Escalation";
  readonly actorEmail: string;
  readonly occurredAt: string;
  readonly durationMinutes?: number;
}

export interface IReportSlaEventFact {
  readonly eventId: string;
  readonly ticketId: string;
  readonly eventType:
    | "Warning"
    | "Breach"
    | "Pause"
    | "Resume"
    | "Escalation";
  readonly occurredAt: string;
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
}
```

- [ ] **Step 7: Implement Saved View/export contracts**

`ReportSavedView.ts`:

```typescript
import type { IReportFilterInput } from "./ReportFilter";
import type { IReportQuery } from "./ReportQuery";

export type ReportType =
  | "Dashboard"
  | "Workload"
  | "Customer"
  | "SLA";

export interface ISavedReportFilterV1 {
  readonly schemaVersion: 1;
  readonly filter: IReportFilterInput;
}

export interface IReportSavedView {
  readonly id: string;
  readonly viewName: string;
  readonly ownerEmail: string;
  readonly reportType: ReportType;
  readonly filter: ISavedReportFilterV1;
  readonly sharedScope?: string;
}

export interface IReportSavedViewDraft {
  readonly viewName: string;
  readonly reportType: ReportType;
  readonly filter: ISavedReportFilterV1;
  readonly sharedScope?: string;
}

export type ReportExportFormat = "CSV" | "Excel";

export interface IReportExportRequest {
  readonly reportType: ReportType;
  readonly format: ReportExportFormat;
}

export interface IReportExportArtifact {
  readonly fileName: string;
  readonly mimeType: string;
  readonly content: Uint8Array;
}

export type ReportExportResult =
  | {
      readonly kind: "ready";
      readonly rowCount: number;
      readonly artifact: IReportExportArtifact;
    }
  | {
      readonly kind: "limit-exceeded";
      readonly rowCount: number;
      readonly maximumSynchronousRows: number;
      readonly query: IReportQuery;
    };
```

- [ ] **Step 8: Export the model surface**

`domain/models/index.ts`:

```typescript
export * from "./ReportAccess";
export * from "./ReportErrors";
export * from "./ReportFacts";
export * from "./ReportFilter";
export * from "./ReportQuery";
export * from "./ReportReadModels";
export * from "./ReportSavedView";
```

Initial `src/features/reporting/index.ts`:

```typescript
export * from "./domain/models";
```

- [ ] **Step 9: Run the contract smoke test**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/domain/reportContracts.test.ts
```

Expected: PASS, 1 test.

- [ ] **Step 10: Review checkpoint and suggested commit**

Run:

```powershell
git diff --check
git status --short
```

Expected: only Task 1 reporting files plus pre-existing unrelated changes.

Suggested commit message only: `feat(rep): define reporting domain contracts`

---

### Task 2: Filter Policy, Ports, And Authorized Query Service

**Files:**

- Create: `src/features/reporting/domain/policies/ReportFilterPolicy.ts`
- Create: `src/features/reporting/domain/policies/index.ts`
- Create: `src/features/reporting/repositories/interfaces/IReportReadRepository.ts`
- Create: `src/features/reporting/repositories/interfaces/index.ts`
- Create: `src/features/reporting/services/ports/IReportAuthorizationPort.ts`
- Create: `src/features/reporting/services/ports/index.ts`
- Create: `src/features/reporting/services/ReportQueryService.ts`
- Create: `src/features/reporting/services/index.ts`
- Modify: `src/features/reporting/index.ts`
- Test: `test/features/reporting/domain/ReportFilterPolicy.test.ts`
- Test: `test/features/reporting/services/ReportQueryService.test.ts`

**Interfaces:**

- Consumes:
  - `IReportFilterInput`
  - `INormalizedReportFilter`
  - `IReportFilterOptions`
  - `IReportFilterOptionsQuery`
  - `IReportQuery`
  - `ReportActionCode`
- Produces:
  - `ReportFilterPolicy.normalizeDateRange(input?)`
  - `ReportFilterPolicy.normalize(input, options, dateRange)`
  - `IReportAuthorizationPort.resolve(actionCode)`
  - `IReportReadRepository`
  - `ReportQueryService.build(input, actionCode)`

- [ ] **Step 1: Write failing filter-policy tests**

```typescript
import {
  ReportDomainError,
  ReportFilterPolicy,
  type IReportFilterOptions,
} from "@features/reporting";

const options: IReportFilterOptions = {
  regions: [{ key: "MB", label: "Miền Bắc" }],
  customers: [{ key: "CUST-A", label: "Khách hàng A" }],
  projects: [{ key: "PRJ-A", label: "Dự án A" }],
  teams: [{ key: "TEAM-A", label: "Team A" }],
  assignees: [{ key: "alice@ctin.vn", label: "Alice" }],
  ticketTypes: [{ key: "Incident", label: "Incident" }],
  severities: [{ key: "Critical", label: "Critical" }],
  statuses: [{ key: "InProgress", label: "In Progress" }],
  slaStatuses: [{ key: "AtRisk", label: "At Risk" }],
};

describe("ReportFilterPolicy", () => {
  const policy = new ReportFilterPolicy({
    clock: () => new Date("2026-07-29T00:00:00.000Z"),
    defaultTimeZone: "Asia/Ho_Chi_Minh",
    defaultDays: 30,
  });

  it("creates a deterministic default 30-day half-open range", () => {
    expect(policy.normalizeDateRange()).toEqual({
      fromInclusive: "2026-06-29T00:00:00.000Z",
      toExclusive: "2026-07-29T00:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh",
    });
  });

  it("canonicalizes scoped values and removes invalid values", () => {
    const dateRange = policy.normalizeDateRange();
    expect(policy.normalize({
      regionKeys: [" mb ", "OUTSIDE"],
      assigneeEmails: [" ALICE@CTIN.VN "],
      projectCodes: ["prj-a", "PRJ-A"],
    }, options, dateRange)).toMatchObject({
      regionKeys: ["MB"],
      assigneeEmails: ["alice@ctin.vn"],
      projectCodes: ["PRJ-A"],
    });
  });

  it("rejects an inverted date range", () => {
    expect(() => policy.normalizeDateRange({
      fromInclusive: "2026-08-01T00:00:00.000Z",
      toExclusive: "2026-07-01T00:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh",
    })).toThrow(ReportDomainError);
  });
});
```

- [ ] **Step 2: Run filter tests and verify failure**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/domain/ReportFilterPolicy.test.ts
```

Expected: FAIL because `ReportFilterPolicy` is not exported.

- [ ] **Step 3: Implement `ReportFilterPolicy`**

```typescript
import {
  ReportDomainError,
  type INormalizedReportFilter,
  type IReportDateRange,
  type IReportDimensionOption,
  type IReportFilterInput,
  type IReportFilterOptions,
} from "../models";

export interface IReportFilterPolicyOptions {
  readonly clock: () => Date;
  readonly defaultTimeZone: string;
  readonly defaultDays: number;
}

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

const canonicalize = (
  values: readonly string[] | undefined,
  options: readonly IReportDimensionOption[],
): readonly string[] => {
  const optionMap = options.reduce<Record<string, string>>((result, option) => {
    result[option.key.trim().toLowerCase()] = option.key;
    return result;
  }, {});
  const selected = (values || [])
    .map((value) => optionMap[value.trim().toLowerCase()])
    .filter((value): value is string => Boolean(value));
  return Object.freeze(Array.from(new Set(selected)).sort());
};

export class ReportFilterPolicy {
  public constructor(private readonly options: IReportFilterPolicyOptions) {}

  public normalizeDateRange(input?: IReportDateRange): IReportDateRange {
    const to = input ? new Date(input.toExclusive) : this.options.clock();
    const from = input
      ? new Date(input.fromInclusive)
      : new Date(to.getTime() - this.options.defaultDays * DAY_MILLISECONDS);
    const timeZone = (input?.timeZone || this.options.defaultTimeZone).trim();
    if (
      Number.isNaN(from.getTime()) ||
      Number.isNaN(to.getTime()) ||
      from.getTime() >= to.getTime() ||
      !timeZone
    ) {
      throw new ReportDomainError(
        "INVALID_FILTER",
        "Khoảng thời gian báo cáo không hợp lệ.",
      );
    }
    return Object.freeze({
      fromInclusive: from.toISOString(),
      toExclusive: to.toISOString(),
      timeZone,
    });
  }

  public normalize(
    input: IReportFilterInput,
    options: IReportFilterOptions,
    dateRange: IReportDateRange,
  ): INormalizedReportFilter {
    return Object.freeze({
      dateRange,
      regionKeys: canonicalize(input.regionKeys, options.regions),
      customerCodes: canonicalize(input.customerCodes, options.customers),
      projectCodes: canonicalize(input.projectCodes, options.projects),
      teamKeys: canonicalize(input.teamKeys, options.teams),
      assigneeEmails: canonicalize(
        input.assigneeEmails?.map((email) => email.trim().toLowerCase()),
        options.assignees,
      ),
      ticketTypeKeys: canonicalize(input.ticketTypeKeys, options.ticketTypes),
      severityKeys: canonicalize(input.severityKeys, options.severities),
      statusKeys: canonicalize(input.statusKeys, options.statuses),
      slaStatusKeys: canonicalize(input.slaStatusKeys, options.slaStatuses),
    });
  }
}
```

- [ ] **Step 4: Create authorization and read ports**

`IReportAuthorizationPort.ts`:

```typescript
import type {
  IReportAccessContext,
  ReportActionCode,
} from "../../domain/models";

export interface IReportAuthorizationPort {
  resolve(actionCode: ReportActionCode): Promise<IReportAccessContext>;
}
```

`IReportReadRepository.ts`:

```typescript
import type {
  IReportCustomerProjectMetrics,
  IReportDrilldownRow,
  IReportFilterOptions,
  IReportFilterOptionsQuery,
  IReportKpis,
  IReportPage,
  IReportPageRequest,
  IReportQuery,
  IReportSlaRiskRow,
  IReportSlaTimelineMetrics,
  IReportWorkloadRow,
  ReportMetricKey,
} from "../../domain/models";

export interface IReportReadRepository {
  loadFilterOptions(
    query: IReportFilterOptionsQuery,
  ): Promise<IReportFilterOptions>;
  loadKpis(query: IReportQuery): Promise<IReportKpis>;
  loadSlaRisk(
    query: IReportQuery,
    limit: number,
  ): Promise<readonly IReportSlaRiskRow[]>;
  loadWorkload(query: IReportQuery): Promise<readonly IReportWorkloadRow[]>;
  loadCustomerProject(
    query: IReportQuery,
  ): Promise<readonly IReportCustomerProjectMetrics[]>;
  loadSlaTimeline(
    query: IReportQuery,
  ): Promise<readonly IReportSlaTimelineMetrics[]>;
  loadDrilldown(
    query: IReportQuery,
    metric: ReportMetricKey,
    page: IReportPageRequest,
  ): Promise<IReportPage<IReportDrilldownRow>>;
}
```

- [ ] **Step 5: Write failing query-service tests**

```typescript
import {
  REPORT_ACTION_CODES,
  ReportDomainError,
  ReportFilterPolicy,
  ReportQueryService,
  type IReportAuthorizationPort,
  type IReportReadRepository,
} from "@features/reporting";

const events: string[] = [];
const authorization: IReportAuthorizationPort = {
  resolve: async () => {
    events.push("authorize");
    return {
      principalEmail: "lead@ctin.vn",
      all: false,
      clauses: [{ kind: "Region", keys: ["MB"] }],
    };
  },
};
const loadFilterOptions = jest.fn(async () => {
  events.push("options");
  return {
    regions: [{ key: "MB", label: "Miền Bắc" }],
    customers: [],
    projects: [],
    teams: [],
    assignees: [],
    ticketTypes: [],
    severities: [],
    statuses: [],
    slaStatuses: [],
  };
});
const repository = {
  loadFilterOptions,
} as unknown as IReportReadRepository;

describe("ReportQueryService", () => {
  beforeEach(() => {
    events.length = 0;
    loadFilterOptions.mockClear();
  });

  it("authorizes before loading scoped options", async () => {
    const service = new ReportQueryService(
      authorization,
      repository,
      new ReportFilterPolicy({
        clock: () => new Date("2026-07-29T00:00:00.000Z"),
        defaultTimeZone: "Asia/Ho_Chi_Minh",
        defaultDays: 30,
      }),
    );
    const query = await service.build(
      { regionKeys: ["mb"] },
      REPORT_ACTION_CODES.DASHBOARD_VIEW,
    );
    expect(events).toEqual(["authorize", "options"]);
    expect(query.filter.regionKeys).toEqual(["MB"]);
  });

  it("does not call the repository when authorization denies", async () => {
    const denied: IReportAuthorizationPort = {
      resolve: async () => {
        throw new ReportDomainError("FORBIDDEN", "Denied");
      },
    };
    const service = new ReportQueryService(
      denied,
      repository,
      new ReportFilterPolicy({
        clock: () => new Date("2026-07-29T00:00:00.000Z"),
        defaultTimeZone: "Asia/Ho_Chi_Minh",
        defaultDays: 30,
      }),
    );
    await expect(service.build(
      {},
      REPORT_ACTION_CODES.DASHBOARD_VIEW,
    )).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(loadFilterOptions).not.toHaveBeenCalled();
  });

  it("maps a raw adapter exception to a safe domain error", async () => {
    loadFilterOptions.mockRejectedValueOnce(
      new Error("raw SharePoint payload"),
    );
    const service = new ReportQueryService(
      authorization,
      repository,
      new ReportFilterPolicy({
        clock: () => new Date("2026-07-29T00:00:00.000Z"),
        defaultTimeZone: "Asia/Ho_Chi_Minh",
        defaultDays: 30,
      }),
    );
    await expect(service.build(
      {},
      REPORT_ACTION_CODES.DASHBOARD_VIEW,
    )).rejects.toMatchObject({
      code: "QUERY_FAILED",
      message: "Không thể chuẩn bị truy vấn báo cáo.",
    });
  });
});
```

- [ ] **Step 6: Run query-service tests and verify failure**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportQueryService.test.ts
```

Expected: FAIL because `ReportQueryService` does not exist.

- [ ] **Step 7: Implement `ReportQueryService`**

```typescript
import {
  ReportDomainError,
  type IReportAccessContext,
  type IReportFilterInput,
  type IReportFilterOptions,
  type IReportQuery,
  type ReportActionCode,
} from "../domain/models";
import { ReportFilterPolicy } from "../domain/policies/ReportFilterPolicy";
import type { IReportReadRepository } from "../repositories/interfaces/IReportReadRepository";
import type { IReportAuthorizationPort } from "./ports/IReportAuthorizationPort";

export class ReportQueryService {
  public constructor(
    private readonly authorization: IReportAuthorizationPort,
    private readonly repository: IReportReadRepository,
    private readonly filterPolicy: ReportFilterPolicy,
  ) {}

  public async build(
    input: IReportFilterInput,
    actionCode: ReportActionCode,
  ): Promise<IReportQuery> {
    let access: IReportAccessContext;
    try {
      access = await this.authorization.resolve(actionCode);
    } catch (error) {
      throw this.toSafeError(error);
    }
    if (!access.all && access.clauses.length === 0) {
      throw new ReportDomainError(
        "FORBIDDEN",
        "Bạn không có phạm vi dữ liệu cho báo cáo này.",
      );
    }
    const dateRange = this.filterPolicy.normalizeDateRange(input.dateRange);
    let filterOptions: IReportFilterOptions;
    try {
      filterOptions = await this.repository.loadFilterOptions({
        access,
        dateRange,
      });
    } catch (error) {
      throw this.toSafeError(error);
    }
    return Object.freeze({
      access,
      filter: this.filterPolicy.normalize(input, filterOptions, dateRange),
    });
  }

  private toSafeError(error: unknown): ReportDomainError {
    return error instanceof ReportDomainError
      ? error
      : new ReportDomainError(
          "QUERY_FAILED",
          "Không thể chuẩn bị truy vấn báo cáo.",
        );
  }
}
```

- [ ] **Step 8: Add focused exports**

```typescript
// domain/policies/index.ts
export * from "./ReportFilterPolicy";

// repositories/interfaces/index.ts
export * from "./IReportReadRepository";

// services/ports/index.ts
export * from "./IReportAuthorizationPort";

// services/index.ts
export * from "./ports";
export * from "./ReportQueryService";

// reporting/index.ts additions
export * from "./domain/policies";
export * from "./repositories/interfaces";
export * from "./services";
```

- [ ] **Step 9: Run Task 2 tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand `
  test/features/reporting/domain/ReportFilterPolicy.test.ts `
  test/features/reporting/services/ReportQueryService.test.ts
```

Expected: PASS, 6 tests.

- [ ] **Step 10: Review checkpoint and suggested commit**

Run:

```powershell
git diff --check
git status --short
```

Suggested commit message only: `feat(rep): authorize and normalize report queries`

---

### Task 3: Data Scope And KPI Policies With Deterministic Facts

**Files:**

- Create: `src/features/reporting/domain/policies/ReportScopePolicy.ts`
- Create: `src/features/reporting/domain/policies/ReportMetricPolicy.ts`
- Modify: `src/features/reporting/domain/policies/index.ts`
- Create: `src/features/supportMock/data/reporting/reportFacts.ts`
- Test: `test/features/reporting/domain/ReportScopePolicy.test.ts`
- Test: `test/features/reporting/domain/ReportMetricPolicy.test.ts`

**Interfaces:**

- Consumes:
  - `IReportAccessContext`
  - `IReportTicketFact`
  - `ReportMetricKey`
- Produces:
  - `ReportScopePolicy.canRead(ticket, access)`
  - `ReportMetricPolicy.buildKpis(tickets)`
  - `ReportMetricPolicy.matches(ticket, metric)`
  - `MOCK_REPORT_TICKETS`, `MOCK_REPORT_ACTIVITIES`, `MOCK_REPORT_SLA_EVENTS`

- [ ] **Step 1: Create deterministic fixture facts**

Create ten Ticket facts with these exact identities and semantics. Tickets 9
and 10 are boundary sentinels: the half-open July query must include 9 and
exclude 10 without changing the tracked KPI counts.

```typescript
import type {
  IReportActivityFact,
  IReportSlaEventFact,
  IReportTicketFact,
} from "@features/reporting";

export const MOCK_REPORT_TICKETS: readonly IReportTicketFact[] = [
  {
    ticketId: "1", ticketCode: "TSS-0001", summary: "Critical new",
    createdAt: "2026-07-01T01:00:00.000Z", isSoftDeleted: false,
    regionKey: "MB", customerCode: "CUST-A", projectCode: "PRJ-A",
    teamKey: "TEAM-A", ownerEmail: "req1@ctin.vn",
    assigneeEmail: "alice@ctin.vn", participantEmails: ["bob@ctin.vn"],
    ticketTypeKey: "Incident", severityKey: "Critical", statusKey: "New",
    slaStatus: "AtRisk", slaDefinitionKey: "SLA-A",
    remainingMinutes: 60, deadlineAt: "2026-07-01T02:00:00.000Z",
    responseMinutesActual: 10, rootCauseKey: "Network",
  },
  {
    ticketId: "2", ticketCode: "TSS-0002", summary: "Breached unassigned",
    createdAt: "2026-07-02T01:00:00.000Z", isSoftDeleted: false,
    regionKey: "MB", customerCode: "CUST-A", projectCode: "PRJ-A",
    teamKey: "TEAM-A", ownerEmail: "req2@ctin.vn",
    participantEmails: [], ticketTypeKey: "Incident",
    severityKey: "High", statusKey: "InProgress",
    slaStatus: "Breached", slaDefinitionKey: "SLA-A",
    remainingMinutes: -30, deadlineAt: "2026-07-02T00:30:00.000Z",
    responseMinutesActual: 20, rootCauseKey: "Hardware",
  },
  {
    ticketId: "3", ticketCode: "TSS-0003", summary: "Resolved south",
    createdAt: "2026-07-03T01:00:00.000Z", isSoftDeleted: false,
    regionKey: "MN", customerCode: "CUST-B", projectCode: "PRJ-B",
    teamKey: "TEAM-B", ownerEmail: "req3@ctin.vn",
    assigneeEmail: "bob@ctin.vn", participantEmails: [],
    ticketTypeKey: "Request", severityKey: "Medium", statusKey: "Resolved",
    slaStatus: "Met", slaDefinitionKey: "SLA-B",
    responseMinutesActual: 15, resolutionMinutesActual: 120,
    rootCauseKey: "Configuration",
  },
  {
    ticketId: "4", ticketCode: "TSS-0004", summary: "Waiting customer",
    createdAt: "2026-07-04T01:00:00.000Z", isSoftDeleted: false,
    regionKey: "MB", customerCode: "CUST-A", projectCode: "PRJ-A",
    teamKey: "TEAM-A", ownerEmail: "req4@ctin.vn",
    assigneeEmail: "alice@ctin.vn", participantEmails: [],
    ticketTypeKey: "Incident", severityKey: "Medium",
    statusKey: "PendingCustomer", slaStatus: "OnTrack",
    slaDefinitionKey: "SLA-A", remainingMinutes: 240,
  },
  {
    ticketId: "5", ticketCode: "TSS-0005", summary: "Closed critical",
    createdAt: "2026-07-05T01:00:00.000Z",
    closedAt: "2026-07-08T01:00:00.000Z", isSoftDeleted: false,
    regionKey: "MB", customerCode: "CUST-A", projectCode: "PRJ-A",
    teamKey: "TEAM-A", ownerEmail: "req5@ctin.vn",
    assigneeEmail: "alice@ctin.vn", participantEmails: [],
    ticketTypeKey: "Incident", severityKey: "Critical", statusKey: "Closed",
    slaStatus: "Met", slaDefinitionKey: "SLA-A",
    responseMinutesActual: 5, resolutionMinutesActual: 180,
    rootCauseKey: "Network",
  },
  {
    ticketId: "6", ticketCode: "TSS-0006", summary: "Cancelled central",
    createdAt: "2026-07-06T01:00:00.000Z", isSoftDeleted: false,
    regionKey: "MT", customerCode: "CUST-C", projectCode: "PRJ-C",
    teamKey: "TEAM-C", ownerEmail: "req6@ctin.vn",
    assigneeEmail: "charlie@ctin.vn", participantEmails: [],
    ticketTypeKey: "Request", severityKey: "Low", statusKey: "Cancelled",
    slaStatus: "NotConfigured",
  },
  {
    ticketId: "7", ticketCode: "TSS-0007", summary: "South at risk",
    createdAt: "2026-07-07T01:00:00.000Z", isSoftDeleted: false,
    regionKey: "MN", customerCode: "CUST-B", projectCode: "PRJ-B",
    teamKey: "TEAM-B", ownerEmail: "req7@ctin.vn",
    assigneeEmail: "bob@ctin.vn", participantEmails: [],
    ticketTypeKey: "Incident", severityKey: "Critical",
    statusKey: "InProgress", slaStatus: "AtRisk",
    slaDefinitionKey: "SLA-B", remainingMinutes: 90,
  },
  {
    ticketId: "8", ticketCode: "TSS-0008", summary: "Soft deleted",
    createdAt: "2026-07-08T01:00:00.000Z", isSoftDeleted: true,
    regionKey: "MB", customerCode: "CUST-A", projectCode: "PRJ-A",
    teamKey: "TEAM-A", ownerEmail: "req8@ctin.vn",
    assigneeEmail: "alice@ctin.vn", participantEmails: [],
    ticketTypeKey: "Incident", severityKey: "Critical",
    statusKey: "InProgress", slaStatus: "Breached",
    slaDefinitionKey: "SLA-A",
  },
  {
    ticketId: "9", ticketCode: "TSS-0009", summary: "Inclusive boundary",
    createdAt: "2026-07-01T00:00:00.000Z", isSoftDeleted: false,
    regionKey: "MZ", customerCode: "CUST-Z", projectCode: "PRJ-Z",
    teamKey: "TEAM-Z", ownerEmail: "req9@ctin.vn",
    assigneeEmail: "boundary@ctin.vn", participantEmails: [],
    ticketTypeKey: "Request", severityKey: "Low",
    statusKey: "Cancelled", slaStatus: "NotConfigured",
  },
  {
    ticketId: "10", ticketCode: "TSS-0010", summary: "Exclusive boundary",
    createdAt: "2026-08-01T00:00:00.000Z", isSoftDeleted: false,
    regionKey: "MZ", customerCode: "CUST-Z", projectCode: "PRJ-Z",
    teamKey: "TEAM-Z", ownerEmail: "req10@ctin.vn",
    assigneeEmail: "boundary@ctin.vn", participantEmails: [],
    ticketTypeKey: "Request", severityKey: "Low",
    statusKey: "Cancelled", slaStatus: "NotConfigured",
  },
];

export const MOCK_REPORT_ACTIVITIES: readonly IReportActivityFact[] = [
  { activityId: "A1", ticketId: "1", activityType: "Worklog", actorEmail: "bob@ctin.vn", occurredAt: "2026-07-01T01:10:00.000Z", durationMinutes: 30 },
  { activityId: "A2", ticketId: "1", activityType: "Worklog", actorEmail: "alice@ctin.vn", occurredAt: "2026-07-01T01:20:00.000Z", durationMinutes: 15 },
  { activityId: "A3", ticketId: "2", activityType: "Worklog", actorEmail: "alice@ctin.vn", occurredAt: "2026-07-02T01:10:00.000Z" },
  { activityId: "A4", ticketId: "3", activityType: "Worklog", actorEmail: "bob@ctin.vn", occurredAt: "2026-07-03T01:10:00.000Z", durationMinutes: 60 },
  { activityId: "A5", ticketId: "4", activityType: "Worklog", actorEmail: "alice@ctin.vn", occurredAt: "2026-07-04T01:10:00.000Z", durationMinutes: 20 },
  { activityId: "A6", ticketId: "7", activityType: "Worklog", actorEmail: "bob@ctin.vn", occurredAt: "2026-07-07T01:10:00.000Z", durationMinutes: 45 },
];

export const MOCK_REPORT_SLA_EVENTS: readonly IReportSlaEventFact[] = [
  { eventId: "E1", ticketId: "1", eventType: "Warning", occurredAt: "2026-07-01T01:30:00.000Z", severityKey: "Critical", slaDefinitionKey: "SLA-A" },
  { eventId: "E2", ticketId: "2", eventType: "Breach", occurredAt: "2026-07-02T02:00:00.000Z", severityKey: "High", slaDefinitionKey: "SLA-A" },
  { eventId: "E3", ticketId: "4", eventType: "Pause", occurredAt: "2026-07-04T02:00:00.000Z", severityKey: "Medium", slaDefinitionKey: "SLA-A" },
  { eventId: "E4", ticketId: "4", eventType: "Resume", occurredAt: "2026-07-04T03:00:00.000Z", severityKey: "Medium", slaDefinitionKey: "SLA-A" },
  { eventId: "E5", ticketId: "7", eventType: "Escalation", occurredAt: "2026-07-07T02:00:00.000Z", severityKey: "Critical", slaDefinitionKey: "SLA-B" },
];
```

- [ ] **Step 2: Write failing scope-policy tests**

```typescript
import {
  ReportScopePolicy,
  type IReportAccessContext,
} from "@features/reporting";
import { MOCK_REPORT_TICKETS } from "../../../../src/features/supportMock/data/reporting/reportFacts";

describe("ReportScopePolicy", () => {
  const policy = new ReportScopePolicy();
  const ticket = MOCK_REPORT_TICKETS[0];
  const access = (
    clauses: IReportAccessContext["clauses"],
  ): IReportAccessContext => ({
    principalEmail: "bob@ctin.vn",
    all: false,
    clauses,
  });

  it("denies an empty scope and allows All", () => {
    expect(policy.canRead(ticket, access([]))).toBe(false);
    expect(policy.canRead(ticket, { ...access([]), all: true })).toBe(true);
  });

  it.each([
    [{ kind: "Region", keys: ["MB"] } as const, true],
    [{ kind: "Team", keys: ["TEAM-X"] } as const, false],
    [{ kind: "Project", keys: ["PRJ-A"] } as const, true],
    [{ kind: "Customer", keys: ["CUST-X"] } as const, false],
    [{ kind: "Own", principalEmail: "req1@ctin.vn" } as const, true],
    [{ kind: "Assigned", principalEmail: "alice@ctin.vn" } as const, true],
    [{ kind: "Participating", principalEmail: "bob@ctin.vn" } as const, true],
  ])("evaluates scope clause %#", (clause, expected) => {
    expect(policy.canRead(ticket, access([clause]))).toBe(expected);
  });

  it("ORs scope clauses", () => {
    expect(policy.canRead(ticket, access([
      { kind: "Region", keys: ["MN"] },
      { kind: "Team", keys: ["TEAM-A"] },
    ]))).toBe(true);
  });
});
```

- [ ] **Step 3: Write failing metric-policy tests**

```typescript
import { ReportMetricPolicy } from "@features/reporting";
import { MOCK_REPORT_TICKETS } from "../../../../src/features/supportMock/data/reporting/reportFacts";

describe("ReportMetricPolicy", () => {
  const policy = new ReportMetricPolicy();
  const visible = MOCK_REPORT_TICKETS.filter((ticket) => !ticket.isSoftDeleted);

  it("uses REP-BR-03 for Open and excludes soft-deleted facts", () => {
    expect(policy.buildKpis(visible)).toEqual({
      newCount: 1,
      openCount: 5,
      inProgressCount: 2,
      waitingCount: 1,
      resolvedCount: 1,
      closedCount: 1,
      criticalCount: 2,
      unassignedCount: 1,
      atRiskCount: 2,
      breachedCount: 1,
    });
  });

  it("uses the same predicate for KPI and drill-down", () => {
    expect(visible.filter((ticket) => policy.matches(ticket, "Open"))).toHaveLength(5);
    expect(visible.filter((ticket) => policy.matches(ticket, "Critical"))).toHaveLength(2);
  });
});
```

- [ ] **Step 4: Run policy tests and verify failure**

Run:

```powershell
npx jest --config jest.config.js --runInBand `
  test/features/reporting/domain/ReportScopePolicy.test.ts `
  test/features/reporting/domain/ReportMetricPolicy.test.ts
```

Expected: FAIL because the policies do not exist.

- [ ] **Step 5: Implement `ReportScopePolicy`**

```typescript
import type {
  IReportAccessContext,
  IReportTicketFact,
  ReportScopeClause,
} from "../models";

const normalize = (value: string): string => value.trim().toLowerCase();

export class ReportScopePolicy {
  public canRead(
    ticket: IReportTicketFact,
    access: IReportAccessContext,
  ): boolean {
    if (ticket.isSoftDeleted) return false;
    if (access.all) return true;
    return access.clauses.some((clause) => this.matches(ticket, clause));
  }

  private matches(
    ticket: IReportTicketFact,
    clause: ReportScopeClause,
  ): boolean {
    if ("keys" in clause) {
      const candidate = {
        Region: ticket.regionKey,
        Team: ticket.teamKey,
        Project: ticket.projectCode,
        Customer: ticket.customerCode,
      }[clause.kind];
      return Boolean(candidate) &&
        clause.keys.map(normalize).indexOf(normalize(candidate || "")) >= 0;
    }
    const principal = normalize(clause.principalEmail);
    if (clause.kind === "Own") {
      return normalize(ticket.ownerEmail) === principal;
    }
    if (clause.kind === "Assigned") {
      return normalize(ticket.assigneeEmail || "") === principal;
    }
    return (
      normalize(ticket.assigneeEmail || "") === principal ||
      ticket.participantEmails.map(normalize).indexOf(principal) >= 0
    );
  }
}
```

- [ ] **Step 6: Implement `ReportMetricPolicy`**

Critical, Unassigned, At Risk, and Breached are operational KPI subsets of Open. This keeps the existing operational intent while correcting Open to the SRS definition.

```typescript
import type {
  IReportKpis,
  IReportTicketFact,
  ReportMetricKey,
} from "../models";

const WAITING_STATUS_KEYS = [
  "PendingCustomer",
  "PendingVendor",
  "PendingChange",
  "Waiting",
] as const;

export class ReportMetricPolicy {
  public isOpen(ticket: IReportTicketFact): boolean {
    return (
      !ticket.isSoftDeleted &&
      ticket.statusKey !== "Closed" &&
      ticket.statusKey !== "Cancelled"
    );
  }

  public matches(
    ticket: IReportTicketFact,
    metric: ReportMetricKey,
  ): boolean {
    const open = this.isOpen(ticket);
    switch (metric) {
      case "New": return ticket.statusKey === "New";
      case "Open": return open;
      case "InProgress": return ticket.statusKey === "InProgress";
      case "Waiting":
        return WAITING_STATUS_KEYS.indexOf(
          ticket.statusKey as (typeof WAITING_STATUS_KEYS)[number],
        ) >= 0;
      case "Resolved": return ticket.statusKey === "Resolved";
      case "Closed": return ticket.statusKey === "Closed";
      case "Critical": return open && ticket.severityKey === "Critical";
      case "Unassigned": return open && !ticket.assigneeEmail;
      case "AtRisk": return open && ticket.slaStatus === "AtRisk";
      case "Breached": return open && ticket.slaStatus === "Breached";
    }
  }

  public buildKpis(tickets: readonly IReportTicketFact[]): IReportKpis {
    const count = (metric: ReportMetricKey): number =>
      tickets.filter((ticket) => this.matches(ticket, metric)).length;
    return {
      newCount: count("New"),
      openCount: count("Open"),
      inProgressCount: count("InProgress"),
      waitingCount: count("Waiting"),
      resolvedCount: count("Resolved"),
      closedCount: count("Closed"),
      criticalCount: count("Critical"),
      unassignedCount: count("Unassigned"),
      atRiskCount: count("AtRisk"),
      breachedCount: count("Breached"),
    };
  }
}
```

- [ ] **Step 7: Export policies and run tests**

Add:

```typescript
export * from "./ReportFilterPolicy";
export * from "./ReportMetricPolicy";
export * from "./ReportScopePolicy";
```

Run:

```powershell
npx jest --config jest.config.js --runInBand `
  test/features/reporting/domain/ReportScopePolicy.test.ts `
  test/features/reporting/domain/ReportMetricPolicy.test.ts
```

Expected: PASS, 11 tests including parameterized cases.

- [ ] **Step 8: Review checkpoint and suggested commit**

Run:

```powershell
git diff --check
git status --short
```

Suggested commit message only: `feat(rep): add scope and KPI policies`

---

### Task 4: Mock Read Adapter And Reusable Repository Contract

**Files:**

- Create: `src/features/supportMock/MockReportAuthorizationAdapter.ts`
- Create: `src/features/supportMock/MockReportProjection.ts`
- Create: `src/features/supportMock/MockReportReadRepository.ts`
- Modify: `src/features/supportMock/index.ts`
- Create: `test/features/reporting/contracts/reportReadRepositoryContract.ts`
- Create: `test/features/reporting/contracts/MockReportReadRepository.contract.test.ts`

**Interfaces:**

- Consumes:
  - `IReportAuthorizationPort`
  - `IReportReadRepository`
  - `ReportScopePolicy`
  - `ReportMetricPolicy`
  - deterministic fixture facts
- Produces:
  - `MockReportAuthorizationAdapter`
  - `MockReportReadRepository`
  - `runReportReadRepositoryContract(factory)`
  - mock-specific `loadExportRows(query, reportType)`

- [ ] **Step 1: Write the reusable failing contract suite**

```typescript
import {
  type IReportAccessContext,
  type IReportQuery,
  type IReportReadRepository,
} from "@features/reporting";

export const allAccess: IReportAccessContext = {
  principalEmail: "admin@ctin.vn",
  all: true,
  clauses: [],
};
const northAccess: IReportAccessContext = {
  principalEmail: "north@ctin.vn",
  all: false,
  clauses: [{ kind: "Region", keys: ["MB"] }],
};
export const filter = {
  dateRange: {
    fromInclusive: "2026-07-01T00:00:00.000Z",
    toExclusive: "2026-08-01T00:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh",
  },
  regionKeys: [],
  customerCodes: [],
  projectCodes: [],
  teamKeys: [],
  assigneeEmails: [],
  ticketTypeKeys: [],
  severityKeys: [],
  statusKeys: [],
  slaStatusKeys: [],
} as const;

export const runReportReadRepositoryContract = (
  factory: () => IReportReadRepository,
): void => {
  describe("IReportReadRepository contract", () => {
    it("enforces scope before KPI aggregation", async () => {
      const repository = factory();
      const query: IReportQuery = { filter, access: northAccess };
      await expect(repository.loadKpis(query)).resolves.toMatchObject({
        newCount: 1,
        openCount: 3,
        criticalCount: 1,
        breachedCount: 1,
      });
    });

    it("ANDs the user filter with effective scope", async () => {
      const repository = factory();
      const query: IReportQuery = {
        access: northAccess,
        filter: { ...filter, projectCodes: ["PRJ-B"] },
      };
      await expect(repository.loadKpis(query)).resolves.toMatchObject({
        openCount: 0,
        criticalCount: 0,
      });
    });

    it("keeps KPI and drill-down counts consistent", async () => {
      const repository = factory();
      const query: IReportQuery = { filter, access: allAccess };
      const kpis = await repository.loadKpis(query);
      const page = await repository.loadDrilldown(
        query,
        "Open",
        { pageSize: 20 },
      );
      expect(page.totalCount).toBe(kpis.openCount);
      expect(page.items).toHaveLength(kpis.openCount);
    });

    it("returns an opaque continuation token", async () => {
      const repository = factory();
      const query: IReportQuery = { filter, access: allAccess };
      const first = await repository.loadDrilldown(
        query,
        "Open",
        { pageSize: 2 },
      );
      const second = await repository.loadDrilldown(
        query,
        "Open",
        { pageSize: 2, continuationToken: first.continuationToken },
      );
      expect(first.continuationToken).toBe("2");
      expect(second.items[0].ticketId).not.toBe(first.items[0].ticketId);
    });

    it("projects every report family", async () => {
      const repository = factory();
      const query: IReportQuery = { filter, access: allAccess };
      expect((await repository.loadSlaRisk(query, 10)).length).toBeGreaterThan(0);
      expect((await repository.loadWorkload(query)).length).toBeGreaterThan(0);
      expect((await repository.loadCustomerProject(query)).length).toBeGreaterThan(0);
      expect((await repository.loadSlaTimeline(query)).length).toBeGreaterThan(0);
    });
  });
};
```

Register it:

```typescript
import type { IReportAccessContext } from "@features/reporting";
import { MockReportReadRepository } from "@features/supportMock";
import {
  allAccess,
  filter,
  runReportReadRepositoryContract,
} from "./reportReadRepositoryContract";

runReportReadRepositoryContract(() => new MockReportReadRepository());
```

- [ ] **Step 2: Run the contract suite and verify failure**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/contracts/MockReportReadRepository.contract.test.ts
```

Expected: FAIL because the mock repository is missing.

- [ ] **Step 3: Implement configurable mock authorization**

```typescript
import {
  ReportDomainError,
  type IReportAccessContext,
  type IReportAuthorizationPort,
  type ReportActionCode,
} from "@features/reporting";

export class MockReportAuthorizationAdapter
  implements IReportAuthorizationPort {
  public constructor(
    private readonly grants: Readonly<
      Partial<Record<ReportActionCode, IReportAccessContext>>
    >,
  ) {}

  public async resolve(
    actionCode: ReportActionCode,
  ): Promise<IReportAccessContext> {
    const access = this.grants[actionCode];
    if (!access) {
      throw new ReportDomainError("FORBIDDEN", "Denied");
    }
    return access;
  }
}
```

- [ ] **Step 4: Implement mock query selection in `MockReportProjection.ts`**

The selector must:

1. Reject soft-deleted facts through `ReportScopePolicy`.
2. Apply `createdAt >= fromInclusive && createdAt < toExclusive`.
3. Apply every non-empty normalized dimension array.
4. Compare assignee emails lowercase.
5. Return a new array sorted by `ticketCode`.

Core implementation:

```typescript
import {
  ReportMetricPolicy,
  ReportScopePolicy,
  type IReportActivityFact,
  type IReportQuery,
  type IReportSlaEventFact,
  type IReportTicketFact,
} from "@features/reporting";

const includes = (
  selected: readonly string[],
  value: string | undefined,
): boolean =>
  selected.length === 0 ||
  Boolean(value && selected.indexOf(value) >= 0);

export class MockReportProjection {
  private readonly scope = new ReportScopePolicy();
  public readonly metrics = new ReportMetricPolicy();

  public constructor(
    private readonly tickets: readonly IReportTicketFact[],
    public readonly activities: readonly IReportActivityFact[],
    public readonly slaEvents: readonly IReportSlaEventFact[],
  ) {}

  public selectTickets(query: IReportQuery): readonly IReportTicketFact[] {
    const from = new Date(query.filter.dateRange.fromInclusive).getTime();
    const to = new Date(query.filter.dateRange.toExclusive).getTime();
    return this.tickets
      .filter((ticket) => this.scope.canRead(ticket, query.access))
      .filter((ticket) => {
        const created = new Date(ticket.createdAt).getTime();
        return created >= from && created < to;
      })
      .filter((ticket) => includes(query.filter.regionKeys, ticket.regionKey))
      .filter((ticket) => includes(query.filter.customerCodes, ticket.customerCode))
      .filter((ticket) => includes(query.filter.projectCodes, ticket.projectCode))
      .filter((ticket) => includes(query.filter.teamKeys, ticket.teamKey))
      .filter((ticket) => includes(
        query.filter.assigneeEmails,
        ticket.assigneeEmail?.toLowerCase(),
      ))
      .filter((ticket) => includes(query.filter.ticketTypeKeys, ticket.ticketTypeKey))
      .filter((ticket) => includes(query.filter.severityKeys, ticket.severityKey))
      .filter((ticket) => includes(query.filter.statusKeys, ticket.statusKey))
      .filter((ticket) => includes(query.filter.slaStatusKeys, ticket.slaStatus))
      .slice()
      .sort((left, right) => left.ticketCode.localeCompare(right.ticketCode));
  }
}
```

- [ ] **Step 5: Implement `MockReportReadRepository`**

Constructor:

```typescript
export class MockReportReadRepository implements IReportReadRepository {
  private readonly projection: MockReportProjection;

  public constructor(
    tickets = MOCK_REPORT_TICKETS,
    activities = MOCK_REPORT_ACTIVITIES,
    slaEvents = MOCK_REPORT_SLA_EVENTS,
  ) {
    this.projection = new MockReportProjection(tickets, activities, slaEvents);
  }
}
```

Implement each method with these exact rules:

- `loadFilterOptions`: build options from facts visible to `query.access` and within `query.dateRange`; key and label may be the same for Phase 0; sort by key.
- `loadKpis`: `projection.metrics.buildKpis(projection.selectTickets(query))`.
- `loadSlaRisk`: keep `AtRisk`/`Breached`, sort Breached first, then `remainingMinutes`, then `ticketCode`, and slice `limit`.
- `loadWorkload`: group by Team and Assignee; count status groups; `overdueCount` is Breached Open; set `worklogDurationMinutes` to `undefined` when any selected Worklog in the group lacks duration, otherwise sum durations.
- `loadCustomerProject`: group by `customerCode + projectCode`; calculate volume, Met/Breached, numeric averages, top TicketType, and top RootCause.
- `loadSlaTimeline`: include only events whose Ticket survives `selectTickets(query)`; group by `severityKey + slaDefinitionKey`; calculate counts and ratios in `[0, 1]`.
- `loadDrilldown`: select facts using `projection.metrics.matches`, decode numeric continuation token as offset, return total count, current slice, and next offset string only when more rows remain.
- `loadExportRows`: mock-specific method returning plain records from `selectTickets(query)`; do not add it to `IReportReadRepository`.

Use this exact drill-down mapping:

```typescript
private toDrilldownRow(ticket: IReportTicketFact): IReportDrilldownRow {
  return {
    ticketId: ticket.ticketId,
    ticketCode: ticket.ticketCode,
    summary: ticket.summary,
    statusKey: ticket.statusKey,
    severityKey: ticket.severityKey,
    slaStatus: ticket.slaStatus,
    customerCode: ticket.customerCode,
    projectCode: ticket.projectCode,
    teamKey: ticket.teamKey,
    assigneeEmail: ticket.assigneeEmail,
    createdAt: ticket.createdAt,
    closedAt: ticket.closedAt,
  };
}
```

Reject invalid `pageSize`, negative/non-numeric continuation tokens, and non-positive SLA Risk limits with:

```typescript
throw new ReportDomainError("INVALID_FILTER", "Yêu cầu phân trang báo cáo không hợp lệ.");
```

- [ ] **Step 6: Export mocks and run the contract suite**

Add to `src/features/supportMock/index.ts`:

```typescript
export { MockReportReadRepository } from "./MockReportReadRepository";
export { MockReportAuthorizationAdapter } from "./MockReportAuthorizationAdapter";
```

Keep `MockReportReadRepository` as a named export in the implementation, registration test, and index.

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/contracts/MockReportReadRepository.contract.test.ts
```

Expected: PASS, 5 tests.

- [ ] **Step 7: Add direct security cases to the contract registration**

Add assertions using access contexts for `Team`, `Project`, `Customer`, `Own`, `Assigned`, `Participating`, and deny. Exact expected visible Ticket IDs:

| Scope | Expected IDs |
| --- | --- |
| Team `TEAM-A` | `1,2,4,5` |
| Project `PRJ-B` | `3,7` |
| Customer `CUST-C` | `6` |
| Own `req2@ctin.vn` | `2` |
| Assigned `alice@ctin.vn` | `1,4,5` |
| Participating `bob@ctin.vn` | `1,3,7` |
| Empty deny | none |

Use the concrete mock-only `loadExportRows(query, "Dashboard")` method for these direct security cases so Closed and Cancelled records remain observable. Assert the exact sorted IDs from the returned records:

```typescript
const repository = new MockReportReadRepository();
const visibleIds = async (
  access: IReportAccessContext,
): Promise<readonly string[]> => {
  const rows = await repository.loadExportRows(
    { filter, access },
    "Dashboard",
  );
  return rows.map((row) => String(row.ticketId));
};

await expect(visibleIds({
  principalEmail: "lead@ctin.vn",
  all: false,
  clauses: [{ kind: "Team", keys: ["TEAM-A"] }],
})).resolves.toEqual(["1", "2", "4", "5"]);
```

Add the remaining six access contexts with `it.each`, using the exact table above. Keep this mock-specific test outside `runReportReadRepositoryContract`, because `loadExportRows` intentionally is not part of `IReportReadRepository`.

Add a second mock-specific test for the half-open date boundary:

```typescript
it("includes fromInclusive and excludes toExclusive", async () => {
  await expect(visibleIds(allAccess)).resolves.toEqual(
    expect.arrayContaining(["9"]),
  );
  await expect(visibleIds(allAccess)).resolves.not.toEqual(
    expect.arrayContaining(["10"]),
  );
});
```

- [ ] **Step 8: Run all Task 4 tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/contracts
```

Expected: PASS with contract and scope cases.

- [ ] **Step 9: Review checkpoint and suggested commit**

Run:

```powershell
git diff --check
git status --short
```

Suggested commit message only: `feat(rep): add mock report read adapter`

---

### Task 5: Independent Dashboard Widget Orchestration

**Files:**

- Create: `src/features/reporting/services/ReportDashboardService.ts`
- Modify: `src/features/reporting/services/index.ts`
- Test: `test/features/reporting/services/ReportDashboardService.test.ts`

**Interfaces:**

- Consumes:
  - `ReportQueryService.build(input, REPORT_ACTION_CODES.DASHBOARD_VIEW)`
  - `IReportReadRepository`
- Produces:
  - `ReportWidgetResult<T>`
  - `IReportDashboardSnapshot`
  - `ReportDashboardService.load(input)`

- [ ] **Step 1: Write the failing widget-isolation test**

```typescript
import {
  ReportDashboardService,
  ReportQueryService,
  type IReportReadRepository,
  type IReportQuery,
} from "@features/reporting";

describe("ReportDashboardService", () => {
  it("keeps successful widgets when one widget fails", async () => {
    const query = {} as IReportQuery;
    const queryService = { build: jest.fn().mockResolvedValue(query) };
    const repository = {
      loadKpis: jest.fn().mockResolvedValue({
        newCount: 0, openCount: 0, inProgressCount: 0, waitingCount: 0,
        resolvedCount: 0, closedCount: 0, criticalCount: 0,
        unassignedCount: 0, atRiskCount: 0, breachedCount: 0,
      }),
      loadSlaRisk: jest.fn().mockRejectedValue(new Error("SLA failed")),
      loadWorkload: jest.fn().mockResolvedValue([]),
      loadCustomerProject: jest.fn().mockResolvedValue([]),
      loadSlaTimeline: jest.fn().mockResolvedValue([]),
    } as unknown as IReportReadRepository;
    const service = new ReportDashboardService(
      queryService as unknown as ReportQueryService,
      repository,
      10,
    );

    const result = await service.load({});

    expect(result.kpis.kind).toBe("ready");
    expect(result.slaRisk).toMatchObject({
      kind: "error",
      code: "QUERY_FAILED",
    });
    expect(result.workload.kind).toBe("empty");
  });
});
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportDashboardService.test.ts
```

Expected: FAIL because `ReportDashboardService` does not exist.

- [ ] **Step 3: Implement settled widget results**

```typescript
import {
  REPORT_ACTION_CODES,
  type IReportCustomerProjectMetrics,
  type IReportFilterInput,
  type IReportKpis,
  type IReportQuery,
  type IReportSlaRiskRow,
  type IReportSlaTimelineMetrics,
  type IReportWorkloadRow,
  type ReportErrorCode,
} from "../domain/models";
import type { IReportReadRepository } from "../repositories/interfaces";
import { ReportQueryService } from "./ReportQueryService";

export type ReportWidgetResult<T> =
  | { readonly kind: "ready"; readonly data: T }
  | { readonly kind: "empty"; readonly data: T }
  | {
      readonly kind: "error";
      readonly code: ReportErrorCode;
      readonly message: string;
    };

export interface IReportDashboardSnapshot {
  readonly query: IReportQuery;
  readonly kpis: ReportWidgetResult<IReportKpis>;
  readonly slaRisk: ReportWidgetResult<readonly IReportSlaRiskRow[]>;
  readonly workload: ReportWidgetResult<readonly IReportWorkloadRow[]>;
  readonly customerProject: ReportWidgetResult<
    readonly IReportCustomerProjectMetrics[]
  >;
  readonly slaTimeline: ReportWidgetResult<
    readonly IReportSlaTimelineMetrics[]
  >;
}

const settle = async <T>(
  operation: () => Promise<T>,
  isEmpty: (value: T) => boolean,
): Promise<ReportWidgetResult<T>> => {
  try {
    const data = await operation();
    return { kind: isEmpty(data) ? "empty" : "ready", data };
  } catch {
    return {
      kind: "error",
      code: "QUERY_FAILED",
      message: "Không thể tải widget báo cáo.",
    };
  }
};

export class ReportDashboardService {
  public constructor(
    private readonly queryService: ReportQueryService,
    private readonly repository: IReportReadRepository,
    private readonly slaRiskLimit: number,
  ) {}

  public async load(
    input: IReportFilterInput,
  ): Promise<IReportDashboardSnapshot> {
    const query = await this.queryService.build(
      input,
      REPORT_ACTION_CODES.DASHBOARD_VIEW,
    );
    const [kpis, slaRisk, workload, customerProject, slaTimeline] =
      await Promise.all([
        settle(() => this.repository.loadKpis(query), () => false),
        settle(
          () => this.repository.loadSlaRisk(query, this.slaRiskLimit),
          (value) => value.length === 0,
        ),
        settle(
          () => this.repository.loadWorkload(query),
          (value) => value.length === 0,
        ),
        settle(
          () => this.repository.loadCustomerProject(query),
          (value) => value.length === 0,
        ),
        settle(
          () => this.repository.loadSlaTimeline(query),
          (value) => value.length === 0,
        ),
      ]);
    return { query, kpis, slaRisk, workload, customerProject, slaTimeline };
  }
}
```

- [ ] **Step 4: Export and run tests**

Add:

```typescript
export * from "./ReportDashboardService";
```

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportDashboardService.test.ts
```

Expected: PASS.

- [ ] **Step 5: Review checkpoint and suggested commit**

Run:

```powershell
git diff --check
git status --short
```

Suggested commit message only: `feat(rep): isolate dashboard widget failures`

---

### Task 6: Saved View Policy, Service, And Mock Repository

**Files:**

- Create: `src/features/reporting/domain/policies/ReportSavedViewPolicy.ts`
- Modify: `src/features/reporting/domain/policies/index.ts`
- Create: `src/features/reporting/repositories/interfaces/ISavedViewRepository.ts`
- Modify: `src/features/reporting/repositories/interfaces/index.ts`
- Create: `src/features/reporting/services/ReportSavedViewService.ts`
- Modify: `src/features/reporting/services/index.ts`
- Create: `src/features/supportMock/MockSavedViewRepository.ts`
- Modify: `src/features/supportMock/index.ts`
- Test: `test/features/reporting/services/ReportSavedViewService.test.ts`

**Interfaces:**

- Consumes:
  - `IReportSavedView`, `IReportSavedViewDraft`
  - `IReportAuthorizationPort`
  - `ReportQueryService`
- Produces:
  - `ISavedViewRepository`
  - `ReportSavedViewPolicy`
  - `ReportSavedViewService`
  - `MockSavedViewRepository`

- [ ] **Step 1: Write failing Saved View service tests**

```typescript
import {
  REPORT_ACTION_CODES,
  ReportSavedViewPolicy,
  ReportSavedViewService,
  type IReportAccessContext,
  type IReportAuthorizationPort,
  type IReportQuery,
  type IReportSavedView,
  type IReportSavedViewDraft,
  type ISavedViewRepository,
  type ReportQueryService,
} from "@features/reporting";

const access: IReportAccessContext = {
  principalEmail: "Lead@ctin.vn",
  all: true,
  clauses: [],
};
const draft: IReportSavedViewDraft = {
  viewName: "Daily",
  reportType: "Dashboard",
  filter: { schemaVersion: 1, filter: { regionKeys: ["MB"] } },
};
const savedView: IReportSavedView = {
  id: "1",
  ownerEmail: "lead@ctin.vn",
  ...draft,
};
const query = {} as IReportQuery;

describe("ReportSavedViewService", () => {
  let resolve: jest.Mock;
  let listVisible: jest.Mock;
  let getById: jest.Mock;
  let createView: jest.Mock;
  let updateView: jest.Mock;
  let deleteView: jest.Mock;
  let buildQuery: jest.Mock;
  let authorization: IReportAuthorizationPort;
  let repository: ISavedViewRepository;

  beforeEach(() => {
    resolve = jest.fn().mockResolvedValue(access);
    listVisible = jest.fn().mockResolvedValue([]);
    getById = jest.fn().mockResolvedValue(savedView);
    createView = jest.fn(async (ownerEmail, value) => ({
      id: "2",
      ownerEmail,
      ...value,
    }));
    updateView = jest.fn(async (value) => value);
    deleteView = jest.fn().mockResolvedValue(undefined);
    buildQuery = jest.fn().mockResolvedValue(query);
    authorization = { resolve };
    repository = {
      listVisible,
      getById,
      create: createView,
      update: updateView,
      delete: deleteView,
    };
  });

  const createService = (): ReportSavedViewService =>
    new ReportSavedViewService(
      authorization,
      repository,
      new ReportSavedViewPolicy(),
      { build: buildQuery } as unknown as ReportQueryService,
    );

  it("normalizes owner and rejects a duplicate name for the same owner", async () => {
    const service = createService();
    const created = await service.create({
      ...draft,
      viewName: "  Daily  ",
      filter: {
        schemaVersion: 1,
        filter: {
          ...draft.filter.filter,
          access: { all: true },
        } as unknown as IReportSavedViewDraft["filter"]["filter"],
      },
    });
    expect(createView).toHaveBeenCalledWith(
      "lead@ctin.vn",
      expect.objectContaining({ viewName: "Daily" }),
    );
    expect(createView.mock.calls[0][1].filter.filter)
      .not.toHaveProperty("access");
    expect(created.ownerEmail).toBe("lead@ctin.vn");

    listVisible.mockResolvedValueOnce([savedView]);
    await expect(service.create({
      ...draft,
      viewName: "daily",
    })).rejects.toMatchObject({ code: "INVALID_SAVED_VIEW" });
  });

  it("requires report.view.share when sharedScope is present", async () => {
    await createService().create({ ...draft, sharedScope: "TEAM-A" });
    expect(resolve).toHaveBeenNthCalledWith(
      1,
      REPORT_ACTION_CODES.VIEW_SAVE,
    );
    expect(resolve).toHaveBeenNthCalledWith(
      2,
      REPORT_ACTION_CODES.VIEW_SHARE,
    );
  });

  it("preserves the existing owner during update", async () => {
    await createService().update("1", {
      ...draft,
      viewName: " Renamed ",
    });
    expect(updateView).toHaveBeenCalledWith(expect.objectContaining({
      id: "1",
      ownerEmail: "lead@ctin.vn",
      viewName: "Renamed",
    }));
  });

  it("rejects update and delete by a non-owner", async () => {
    resolve.mockResolvedValue({
      ...access,
      principalEmail: "attacker@ctin.vn",
    });
    const service = createService();
    await expect(service.update("1", draft))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(service.delete("1"))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(updateView).not.toHaveBeenCalled();
    expect(deleteView).not.toHaveBeenCalled();
  });

  it("restores only a visible view and rebuilds the current query", async () => {
    listVisible.mockResolvedValue([savedView]);
    await expect(createService().restore("1")).resolves.toBe(query);
    expect(buildQuery).toHaveBeenCalledWith(
      savedView.filter.filter,
      REPORT_ACTION_CODES.DASHBOARD_VIEW,
    );

    listVisible.mockResolvedValue([]);
    await expect(createService().restore("1"))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects unsupported schema versions before rebuilding the query", async () => {
    const unsupported = {
      ...savedView,
      filter: { schemaVersion: 2, filter: {} },
    } as unknown as IReportSavedView;
    listVisible.mockResolvedValue([unsupported]);
    await expect(createService().restore("1"))
      .rejects.toMatchObject({ code: "INVALID_SAVED_VIEW" });
    expect(buildQuery).not.toHaveBeenCalled();
  });

  it("maps raw adapter failures to a safe domain error", async () => {
    listVisible.mockRejectedValueOnce(
      new Error("raw SharePoint response"),
    );
    await expect(createService().create(draft)).rejects.toMatchObject({
      code: "QUERY_FAILED",
      message: "Không thể xử lý Saved View.",
    });
  });
});
```

- [ ] **Step 2: Run the Saved View tests and verify failure**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportSavedViewService.test.ts
```

Expected: FAIL because the service and repository port are missing.

- [ ] **Step 3: Implement `ISavedViewRepository`**

```typescript
import type {
  IReportAccessContext,
  IReportSavedView,
  IReportSavedViewDraft,
} from "../../domain/models";

export interface ISavedViewRepository {
  listVisible(
    access: IReportAccessContext,
  ): Promise<readonly IReportSavedView[]>;
  getById(id: string): Promise<IReportSavedView | undefined>;
  create(
    ownerEmail: string,
    draft: IReportSavedViewDraft,
  ): Promise<IReportSavedView>;
  update(view: IReportSavedView): Promise<IReportSavedView>;
  delete(id: string): Promise<void>;
}
```

- [ ] **Step 4: Implement `ReportSavedViewPolicy`**

Rules and exact messages:

```typescript
import {
  ReportDomainError,
  type IReportFilterInput,
  type IReportSavedView,
  type ISavedReportFilterV1,
} from "../models";

export class ReportSavedViewPolicy {
  public normalizeName(name: string): string {
    const value = name.trim();
    if (!value) {
      throw new ReportDomainError(
        "INVALID_SAVED_VIEW",
        "Tên Saved View là bắt buộc.",
      );
    }
    return value;
  }

  public assertOwner(
    view: IReportSavedView,
    principalEmail: string,
  ): void {
    if (
      view.ownerEmail.trim().toLowerCase() !==
      principalEmail.trim().toLowerCase()
    ) {
      throw new ReportDomainError(
        "FORBIDDEN",
        "Chỉ chủ sở hữu được thay đổi Saved View này.",
      );
    }
  }

  public parseFilter(value: unknown): ISavedReportFilterV1 {
    const candidate = value as {
      readonly schemaVersion?: unknown;
      readonly filter?: unknown;
    };
    if (
      candidate.schemaVersion !== 1 ||
      !candidate.filter ||
      typeof candidate.filter !== "object" ||
      Array.isArray(candidate.filter)
    ) {
      throw new ReportDomainError(
        "INVALID_SAVED_VIEW",
        "Saved View không sử dụng schema được hỗ trợ.",
      );
    }
    const filter = candidate.filter as IReportFilterInput;
    return {
      schemaVersion: 1,
      filter: {
        dateRange: filter.dateRange,
        regionKeys: filter.regionKeys,
        customerCodes: filter.customerCodes,
        projectCodes: filter.projectCodes,
        teamKeys: filter.teamKeys,
        assigneeEmails: filter.assigneeEmails,
        ticketTypeKeys: filter.ticketTypeKeys,
        severityKeys: filter.severityKeys,
        statusKeys: filter.statusKeys,
        slaStatusKeys: filter.slaStatusKeys,
      },
    };
  }
}
```

- [ ] **Step 5: Implement `MockSavedViewRepository`**

```typescript
import {
  ReportDomainError,
  type IReportAccessContext,
  type IReportSavedView,
  type IReportSavedViewDraft,
  type ISavedViewRepository,
} from "@features/reporting";

export type MockSavedViewVisibility = (
  view: IReportSavedView,
  access: IReportAccessContext,
) => boolean;

const copyView = (view: IReportSavedView): IReportSavedView => ({
  ...view,
  filter: {
    schemaVersion: 1,
    filter: { ...view.filter.filter },
  },
});

export class MockSavedViewRepository implements ISavedViewRepository {
  private readonly views: IReportSavedView[];

  public constructor(
    seed: readonly IReportSavedView[] = [],
    private readonly canSeeShared: MockSavedViewVisibility = () => false,
  ) {
    this.views = seed.map(copyView);
  }

  public async listVisible(
    access: IReportAccessContext,
  ): Promise<readonly IReportSavedView[]> {
    const principal = access.principalEmail.trim().toLowerCase();
    return this.views
      .filter((view) =>
        view.ownerEmail.trim().toLowerCase() === principal ||
        this.canSeeShared(view, access),
      )
      .map(copyView);
  }

  public async getById(
    id: string,
  ): Promise<IReportSavedView | undefined> {
    const view = this.views.find((candidate) => candidate.id === id);
    return view ? copyView(view) : undefined;
  }

  public async create(
    ownerEmail: string,
    draft: IReportSavedViewDraft,
  ): Promise<IReportSavedView> {
    const numericIds = this.views
      .map((view) => Number.parseInt(view.id, 10))
      .filter((id) => Number.isFinite(id));
    const id = String(Math.max(0, ...numericIds) + 1);
    const created: IReportSavedView = {
      id,
      ownerEmail: ownerEmail.trim().toLowerCase(),
      ...draft,
    };
    this.views.push(copyView(created));
    return copyView(created);
  }

  public async update(
    view: IReportSavedView,
  ): Promise<IReportSavedView> {
    const index = this.views.findIndex(
      (candidate) => candidate.id === view.id,
    );
    if (index < 0) {
      throw new ReportDomainError(
        "INVALID_SAVED_VIEW",
        "Không tìm thấy Saved View.",
      );
    }
    this.views[index] = copyView(view);
    return copyView(view);
  }

  public async delete(id: string): Promise<void> {
    const index = this.views.findIndex((view) => view.id === id);
    if (index < 0) {
      throw new ReportDomainError(
        "INVALID_SAVED_VIEW",
        "Không tìm thấy Saved View.",
      );
    }
    this.views.splice(index, 1);
  }
}
```

- [ ] **Step 6: Implement `ReportSavedViewService`**

```typescript
import {
  REPORT_ACTION_CODES,
  ReportDomainError,
  type IReportAccessContext,
  type IReportQuery,
  type IReportSavedView,
  type IReportSavedViewDraft,
} from "../domain/models";
import { ReportSavedViewPolicy } from "../domain/policies/ReportSavedViewPolicy";
import type { ISavedViewRepository } from "../repositories/interfaces/ISavedViewRepository";
import type { IReportAuthorizationPort } from "./ports/IReportAuthorizationPort";
import { ReportQueryService } from "./ReportQueryService";

export class ReportSavedViewService {
  public constructor(
    private readonly authorization: IReportAuthorizationPort,
    private readonly repository: ISavedViewRepository,
    private readonly policy: ReportSavedViewPolicy,
    private readonly queryService: ReportQueryService,
  ) {}

  public async create(
    draft: IReportSavedViewDraft,
  ): Promise<IReportSavedView> {
    const access = await this.safe(() =>
      this.authorization.resolve(REPORT_ACTION_CODES.VIEW_SAVE),
    );
    const name = this.policy.normalizeName(draft.viewName);
    await this.assertUniqueName(access, name);
    if (draft.sharedScope) {
      await this.safe(() =>
        this.authorization.resolve(REPORT_ACTION_CODES.VIEW_SHARE),
      );
    }
    return this.safe(() =>
      this.repository.create(
        access.principalEmail.trim().toLowerCase(),
        {
          ...draft,
          viewName: name,
          filter: this.policy.parseFilter(draft.filter),
        },
      ),
    );
  }

  public async update(
    id: string,
    draft: IReportSavedViewDraft,
  ): Promise<IReportSavedView> {
    const access = await this.safe(() =>
      this.authorization.resolve(REPORT_ACTION_CODES.VIEW_SAVE),
    );
    const existing = await this.getRequired(id);
    this.policy.assertOwner(existing, access.principalEmail);
    const name = this.policy.normalizeName(draft.viewName);
    await this.assertUniqueName(access, name, id);
    if (draft.sharedScope) {
      await this.safe(() =>
        this.authorization.resolve(REPORT_ACTION_CODES.VIEW_SHARE),
      );
    }
    return this.safe(() =>
      this.repository.update({
        id: existing.id,
        ownerEmail: existing.ownerEmail,
        ...draft,
        viewName: name,
        filter: this.policy.parseFilter(draft.filter),
      }),
    );
  }

  public async delete(id: string): Promise<void> {
    const access = await this.safe(() =>
      this.authorization.resolve(REPORT_ACTION_CODES.VIEW_SAVE),
    );
    const existing = await this.getRequired(id);
    this.policy.assertOwner(existing, access.principalEmail);
    await this.safe(() => this.repository.delete(id));
  }

  public async restore(id: string): Promise<IReportQuery> {
    const access = await this.safe(() =>
      this.authorization.resolve(REPORT_ACTION_CODES.DASHBOARD_VIEW),
    );
    const view = (await this.safe(() =>
      this.repository.listVisible(access),
    ))
      .find((candidate) => candidate.id === id);
    if (!view) {
      throw new ReportDomainError(
        "FORBIDDEN",
        "Saved View không khả dụng với người dùng hiện tại.",
      );
    }
    const savedFilter = this.policy.parseFilter(view.filter);
    return this.queryService.build(
      savedFilter.filter,
      REPORT_ACTION_CODES.DASHBOARD_VIEW,
    );
  }

  private async getRequired(id: string): Promise<IReportSavedView> {
    const view = await this.safe(() => this.repository.getById(id));
    if (!view) {
      throw new ReportDomainError(
        "INVALID_SAVED_VIEW",
        "Không tìm thấy Saved View.",
      );
    }
    return view;
  }

  private async assertUniqueName(
    access: IReportAccessContext,
    name: string,
    excludedId?: string,
  ): Promise<void> {
    const principal = access.principalEmail.trim().toLowerCase();
    const duplicate = (await this.safe(() =>
      this.repository.listVisible(access),
    )).some(
      (view) =>
        view.id !== excludedId &&
        view.ownerEmail.trim().toLowerCase() === principal &&
        view.viewName.trim().toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      throw new ReportDomainError(
        "INVALID_SAVED_VIEW",
        "Tên Saved View đã tồn tại với người dùng hiện tại.",
      );
    }
  }

  private async safe<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof ReportDomainError) throw error;
      throw new ReportDomainError(
        "QUERY_FAILED",
        "Không thể xử lý Saved View.",
      );
    }
  }
}
```

- [ ] **Step 7: Export and run Saved View tests**

Export the policy, port, service, and mock adapter from their nearest index files and from `supportMock/index.ts`.

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportSavedViewService.test.ts
```

Expected: PASS, 7 tests.

- [ ] **Step 8: Review checkpoint and suggested commit**

Run:

```powershell
git diff --check
git status --short
```

Suggested commit message only: `feat(rep): add Saved View contracts and mock`

---

### Task 7: Export Port, Service, And Mock Artifact

**Files:**

- Create: `src/features/reporting/services/ports/IReportExportPort.ts`
- Modify: `src/features/reporting/services/ports/index.ts`
- Create: `src/features/reporting/services/ReportExportService.ts`
- Modify: `src/features/reporting/services/index.ts`
- Create: `src/features/supportMock/MockReportExportAdapter.ts`
- Modify: `src/features/supportMock/index.ts`
- Test: `test/features/reporting/services/ReportExportService.test.ts`

**Interfaces:**

- Consumes:
  - `ReportQueryService`
  - `REPORT_ACTION_CODES.EXPORT`
  - `IReportExportRequest`
- Produces:
  - `IReportExportPort`
  - `ReportExportService.export(input, request)`
  - `MockReportExportAdapter`

- [ ] **Step 1: Write failing export tests**

```typescript
import {
  REPORT_ACTION_CODES,
  ReportDomainError,
  ReportExportService,
  type IReportExportArtifact,
  type IReportExportPort,
  type IReportQuery,
  type ReportQueryService,
} from "@features/reporting";

const query = {} as IReportQuery;
const input = { regionKeys: ["MB"] } as const;
const request = { reportType: "Dashboard", format: "CSV" } as const;
const artifact: IReportExportArtifact = {
  fileName: "report-dashboard.csv",
  mimeType: "text/csv;charset=utf-8",
  content: new Uint8Array([91, 93]),
};

describe("ReportExportService", () => {
  let buildQuery: jest.Mock;
  let countRows: jest.Mock;
  let createSynchronous: jest.Mock;
  let exportPort: IReportExportPort;

  beforeEach(() => {
    buildQuery = jest.fn().mockResolvedValue(query);
    countRows = jest.fn().mockResolvedValue(1);
    createSynchronous = jest.fn().mockResolvedValue(artifact);
    exportPort = { countRows, createSynchronous };
  });

  const createService = (limit = 2): ReportExportService =>
    new ReportExportService(
      { build: buildQuery } as unknown as ReportQueryService,
      exportPort,
      limit,
    );

  it("builds the query with report.export and returns a ready artifact below the limit", async () => {
    await expect(createService().export(input, request)).resolves.toEqual({
      kind: "ready",
      rowCount: 1,
      artifact,
    });
    expect(buildQuery).toHaveBeenCalledWith(
      input,
      REPORT_ACTION_CODES.EXPORT,
    );
  });

  it("does not create a file when row count exceeds the synchronous limit", async () => {
    countRows.mockResolvedValue(3);
    const result = await createService(2).export(input, request);
    expect(result).toEqual({
      kind: "limit-exceeded",
      rowCount: 3,
      maximumSynchronousRows: 2,
      query,
    });
    expect(createSynchronous).not.toHaveBeenCalled();
  });

  it("uses the same query object for count and artifact creation", async () => {
    await createService().export(input, request);
    expect(countRows).toHaveBeenCalledWith(query, "Dashboard");
    expect(createSynchronous).toHaveBeenCalledWith(query, request);
    expect(countRows.mock.calls[0][0]).toBe(
      createSynchronous.mock.calls[0][0],
    );
  });

  it("does not call the export port when authorization fails", async () => {
    buildQuery.mockRejectedValue(
      new ReportDomainError("FORBIDDEN", "Denied"),
    );
    await expect(createService().export(input, request))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(countRows).not.toHaveBeenCalled();
    expect(createSynchronous).not.toHaveBeenCalled();
  });

  it("maps a raw export adapter failure to a safe domain error", async () => {
    countRows.mockRejectedValue(new Error("raw OData response"));
    await expect(createService().export(input, request))
      .rejects.toMatchObject({
        code: "QUERY_FAILED",
        message: "Không thể tạo dữ liệu xuất báo cáo.",
      });
  });
});
```

- [ ] **Step 2: Run export tests and verify failure**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportExportService.test.ts
```

Expected: FAIL because the export port/service are missing.

- [ ] **Step 3: Implement `IReportExportPort`**

```typescript
import type {
  IReportExportArtifact,
  IReportExportRequest,
  IReportQuery,
  ReportType,
} from "../../domain/models";

export interface IReportExportPort {
  countRows(
    query: IReportQuery,
    reportType: ReportType,
  ): Promise<number>;
  createSynchronous(
    query: IReportQuery,
    request: IReportExportRequest,
  ): Promise<IReportExportArtifact>;
}
```

- [ ] **Step 4: Implement `ReportExportService`**

```typescript
import {
  REPORT_ACTION_CODES,
  ReportDomainError,
  type IReportExportRequest,
  type IReportFilterInput,
  type ReportExportResult,
} from "../domain/models";
import { ReportQueryService } from "./ReportQueryService";
import type { IReportExportPort } from "./ports/IReportExportPort";

export class ReportExportService {
  public constructor(
    private readonly queryService: ReportQueryService,
    private readonly exportPort: IReportExportPort,
    private readonly maximumSynchronousRows: number,
  ) {
    if (maximumSynchronousRows <= 0) {
      throw new Error("maximumSynchronousRows must be greater than zero.");
    }
  }

  public async export(
    input: IReportFilterInput,
    request: IReportExportRequest,
  ): Promise<ReportExportResult> {
    const query = await this.queryService.build(
      input,
      REPORT_ACTION_CODES.EXPORT,
    );
    const rowCount = await this.safe(() =>
      this.exportPort.countRows(query, request.reportType),
    );
    if (rowCount > this.maximumSynchronousRows) {
      return {
        kind: "limit-exceeded",
        rowCount,
        maximumSynchronousRows: this.maximumSynchronousRows,
        query,
      };
    }
    return {
      kind: "ready",
      rowCount,
      artifact: await this.safe(() =>
        this.exportPort.createSynchronous(query, request),
      ),
    };
  }

  private async safe<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof ReportDomainError) throw error;
      throw new ReportDomainError(
        "QUERY_FAILED",
        "Không thể tạo dữ liệu xuất báo cáo.",
      );
    }
  }
}
```

- [ ] **Step 5: Implement `MockReportExportAdapter`**

```typescript
import { Buffer } from "buffer";
import type {
  IReportExportArtifact,
  IReportExportPort,
  IReportExportRequest,
  IReportQuery,
  ReportType,
} from "@features/reporting";

export type MockReportExportRowsProvider = (
  query: IReportQuery,
  reportType: ReportType,
) => Promise<readonly Record<string, unknown>[]>;

export class MockReportExportAdapter implements IReportExportPort {
  public constructor(
    private readonly rowsProvider: MockReportExportRowsProvider,
  ) {}

  public async countRows(
    query: IReportQuery,
    reportType: ReportType,
  ): Promise<number> {
    return (await this.rowsProvider(query, reportType)).length;
  }

  public async createSynchronous(
    query: IReportQuery,
    request: IReportExportRequest,
  ): Promise<IReportExportArtifact> {
    const rows = await this.rowsProvider(query, request.reportType);
    const isCsv = request.format === "CSV";
    const extension = isCsv ? "csv" : "xlsx";
    const mimeType = isCsv
      ? "text/csv;charset=utf-8"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    return {
      fileName:
        `report-${request.reportType.toLowerCase()}.${extension}`,
      mimeType,
      content: new Uint8Array(
        Buffer.from(JSON.stringify(rows), "utf8"),
      ),
    };
  }
}
```

This adapter intentionally writes deterministic JSON bytes with the requested
file metadata; it is a mock artifact, not a production CSV/XLSX writer.

- [ ] **Step 6: Add mock integration coverage**

```typescript
import { Buffer } from "buffer";
import {
  MockReportExportAdapter,
  MockReportReadRepository,
} from "@features/supportMock";

it("exports only rows surviving the effective query scope", async () => {
const readRepository = new MockReportReadRepository();
const exportAdapter = new MockReportExportAdapter(
  async (query, reportType) =>
    readRepository.loadExportRows(query, reportType),
);
  const artifact = await exportAdapter.createSynchronous(
    {
      filter: {
        dateRange: {
          fromInclusive: "2026-07-01T00:00:00.000Z",
          toExclusive: "2026-08-01T00:00:00.000Z",
          timeZone: "Asia/Ho_Chi_Minh",
        },
        regionKeys: [],
        customerCodes: [],
        projectCodes: [],
        teamKeys: [],
        assigneeEmails: [],
        ticketTypeKeys: [],
        severityKeys: [],
        statusKeys: [],
        slaStatusKeys: [],
      },
      access: {
        principalEmail: "north@ctin.vn",
        all: false,
        clauses: [{ kind: "Region", keys: ["MB"] }],
      },
    },
    request,
  );
  const json = Buffer.from(artifact.content).toString("utf8");
  expect(json).toContain("TSS-0001");
  expect(json).not.toContain("TSS-0007");
});
```

- [ ] **Step 7: Export and run tests**

Export the port/service/mock through nearest index files.

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportExportService.test.ts
```

Expected: PASS, 5 service tests plus 1 mock integration test.

- [ ] **Step 8: Review checkpoint and suggested commit**

Run:

```powershell
git diff --check
git status --short
```

Suggested commit message only: `feat(rep): add scoped mock export flow`

---

### Task 8: Public API Boundary, Full Verification, And Handoff

**Files:**

- Modify: `src/features/reporting/index.ts`
- Modify: `src/features/supportMock/index.ts`
- Create: `test/features/reporting/architecture/reportingBoundary.test.ts`

**Interfaces:**

- Consumes: Every Phase 0 contract/service/mock.
- Produces: Stable `@features/reporting` and `@features/supportMock` exports with a tested dependency boundary.

- [ ] **Step 1: Write the failing architecture boundary test**

```typescript
import * as fs from "fs";
import * as path from "path";

const listTypeScriptFiles = (root: string): string[] =>
  fs.readdirSync(root, { withFileTypes: true }).reduce<string[]>(
    (result, entry) => {
      const target = path.join(root, entry.name);
      if (entry.isDirectory()) return result.concat(listTypeScriptFiles(target));
      if (/\.tsx?$/.test(entry.name)) result.push(target);
      return result;
    },
    [],
  );

describe("reporting feature boundary", () => {
  it("does not import source feature internals", () => {
    const root = path.resolve(process.cwd(), "src/features/reporting");
    const forbidden = [
      "@features/supportAccess",
      "@features/tickets",
      "@features/supportSla",
      "@features/supportCatalog",
      "@features/supportOrganization",
    ];
    const violations = listTypeScriptFiles(root).flatMap((file) => {
      const content = fs.readFileSync(file, "utf8");
      return forbidden
        .filter((value) => content.indexOf(value) >= 0)
        .map((value) => `${file}: ${value}`);
    });
    expect(violations).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the boundary test**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/architecture/reportingBoundary.test.ts
```

Expected: PASS if all previous tasks respected the dependency rule.

- [ ] **Step 3: Audit public exports**

`src/features/reporting/index.ts` must export:

```typescript
export * from "./domain/models";
export * from "./domain/policies";
export * from "./repositories/interfaces";
export * from "./services";
```

Do not export mock implementations, fixture facts, internal mock projections, or source-feature types.

`src/features/supportMock/index.ts` must export:

```typescript
export { MockReportAuthorizationAdapter } from "./MockReportAuthorizationAdapter";
export { MockReportReadRepository } from "./MockReportReadRepository";
export { MockSavedViewRepository } from "./MockSavedViewRepository";
export { MockReportExportAdapter } from "./MockReportExportAdapter";
```

Keep the existing unrelated exports unchanged.

- [ ] **Step 4: Run all REP tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting
```

Expected: every REP Phase 0 suite passes with zero failures.

- [ ] **Step 5: Run TypeScript verification**

Run:

```powershell
npx tsc --noEmit -p test/tsconfig.json
```

Expected: exit code `0`.

Do not replace this with a production Gulp build during Phase 0 verification because the repository pre-build tasks may regenerate environment/manifests. A production build can be run later only when its generated-file impact is explicitly accepted.

- [ ] **Step 6: Run the SPFx lint task**

Run under the supported Node 18 runtime:

```powershell
npx gulp lint --no-color
```

Expected: exit code `0` with no lint errors. This standalone task must not
change `.env`, `src/config/EnvConfig.ts`, the web part manifest, or
`config/package-solution.json`; if any of those paths change, stop and report
the unexpected pre-build side effect instead of overwriting it.

- [ ] **Step 7: Run the full test suite**

Run:

```powershell
npm test -- --runInBand
```

Expected: all existing and new tests pass with zero failures.

- [ ] **Step 8: Verify spec coverage**

Check each Phase 0 gate:

```powershell
rg -n -S "REPORT_ACTION_CODES|IReportQuery|IReportReadRepository|ISavedViewRepository|IReportExportPort" src/features/reporting
rg -n -S "All|Region|Team|Project|Customer|Own|Assigned|Participating" test/features/reporting
rg -n -S "@features/(supportAccess|tickets|supportSla|supportCatalog|supportOrganization)" src/features/reporting
```

Expected:

- Required contracts are found.
- Every standard Data Scope is present in tests.
- The forbidden-import command returns no matches; `rg` exit code `1` is the expected no-match result.

- [ ] **Step 9: Inspect file sizes and responsibilities**

Run:

```powershell
Get-ChildItem -LiteralPath '.\src\features\reporting' -Recurse -Filter *.ts |
  ForEach-Object {
    [pscustomobject]@{
      File = $_.FullName
      Lines = (Get-Content -LiteralPath $_.FullName).Count
    }
  } |
  Sort-Object Lines -Descending
```

Expected:

- No file near/over 250 lines mixes multiple responsibilities.
- If `MockReportReadRepository.ts` grows near/over 250 lines, move pure projection code into `MockReportProjection.ts`; do not split by generic `Part1`/`Part2` names.

- [ ] **Step 10: Run final worktree checks**

Run:

```powershell
git diff --check
git status --short
git diff --stat
```

Expected:

- No whitespace errors.
- Only REP plan/spec/source/test changes plus preserved pre-existing unrelated changes.
- No `.env`, lockfile, generated config, manifest, SharePoint adapter, UI, route, or `operationsDashboard` changes.

If GitNexus gains a `ctin-tss` index before a user-authorized commit, call `mcp__gitnexus__detect_changes` with the REP scope. If it remains absent, report that limitation and do not claim graph-based impact verification.

- [ ] **Step 11: Review checkpoint and suggested commit**

Suggested commit message only: `feat(rep): establish independent reporting contracts`

Do not stage or commit without a new explicit user instruction.

## Completion Evidence

The execution handoff must report:

- files created/modified;
- targeted REP Jest result;
- TypeScript result;
- SPFx lint result;
- full Jest result;
- boundary test result;
- Phase 0 gate checklist;
- unchanged unrelated worktree paths;
- GitNexus index limitation if still present;
- residual risks, especially production action catalog and real SharePoint mapping deferred to REP-4.
