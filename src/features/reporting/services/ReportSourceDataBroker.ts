import type { IResolvedReportFilter } from "../domain/models/ReportFilterOptions";
import type { IReportDataScopeQuery } from "../domain/policies/ReportDataScopeQueryPolicy";
import ReportWorkBudget from "../domain/policies/ReportWorkBudget";
import type {
  ILoadReportSourceRequest,
  IReportRepository,
  IReportSourceData,
} from "../repositories/interfaces/IReportRepository";

type ISourceLoader = Pick<IReportRepository, "loadSourceData">;
const SOURCE_SNAPSHOT_TTL_MS = 15_000;

const sorted = (values: readonly (string | number)[]): readonly (string | number)[] =>
  [...values].sort((left, right) => String(left).localeCompare(String(right)));

const scopeKey = (scope: IReportDataScopeQuery): unknown => ({
  all: scope.all,
  customerIds: sorted(scope.customerIds),
  projectIds: sorted(scope.projectIds),
  teamIds: sorted(scope.teamIds),
  createdByEmail: scope.createdByEmail?.trim().toLowerCase(),
  assignedEmail: scope.assignedEmail?.trim().toLowerCase(),
  participantTicketIds: sorted(scope.participantTicketIds),
  constraints: scope.constraints?.map(scopeKey),
});

const filterKey = (filter: IResolvedReportFilter): unknown => ({
  customerIds: sorted(filter.customerIds),
  projectIds: sorted(filter.projectIds),
  teamIds: sorted(filter.teamIds),
  assigneeIds: sorted(filter.assigneeIds),
  ticketTypes: sorted(filter.ticketTypes),
  severityIds: sorted(filter.severityIds),
  statuses: sorted(filter.statuses),
  slaStatuses: sorted(filter.slaStatuses),
});

export class ReportSourceDataBroker {
  private readonly inFlight = new Map<string, Promise<IReportSourceData>>();
  private completed?: { readonly key: string; readonly source: IReportSourceData; readonly expiresAt: number };

  public constructor(
    private readonly sourceLoader: ISourceLoader,
    private readonly now: () => number = () => Date.now(),
  ) {}

  public loadSourceData(request: ILoadReportSourceRequest): Promise<IReportSourceData> {
    const key = JSON.stringify({
      fromInclusiveUtc: request.fromInclusiveUtc,
      toExclusiveUtc: request.toExclusiveUtc,
      filter: filterKey(request.filter),
      dataScope: scopeKey(request.dataScope),
    });
    if (this.completed?.key === key && this.completed.expiresAt > this.now()) {
      this.log("completed-hit");
      return this.withBudget(Promise.resolve(this.completed.source), request);
    }
    const current = this.inFlight.get(key);
    if (current) {
      this.log("in-flight-hit");
      return this.withBudget(current, request);
    }

    // One consumer's abort must not cancel a source read shared by another.
    const shared = this.sourceLoader.loadSourceData({
      ...request,
      budget: new ReportWorkBudget(),
      signal: undefined,
    });
    this.log("miss");
    this.inFlight.set(key, shared);
    void shared.then(
      (source) => {
        if (this.inFlight.get(key) === shared) this.inFlight.delete(key);
        this.completed = { key, source, expiresAt: this.now() + SOURCE_SNAPSHOT_TTL_MS };
      },
      () => { if (this.inFlight.get(key) === shared) this.inFlight.delete(key); },
    );
    return this.withBudget(shared, request);
  }

  private async withBudget(
    source: Promise<IReportSourceData>,
    request: ILoadReportSourceRequest,
  ): Promise<IReportSourceData> {
    const result = await source;
    request.budget.assertActive();
    return result;
  }

  private log(event: "miss" | "in-flight-hit" | "completed-hit"): void {
    // eslint-disable-next-line no-console
    console.info("[TSS_REP_SOURCE_BROKER]", JSON.stringify({
      timestamp: new Date().toISOString(),
      event,
    }));
  }
}

export default ReportSourceDataBroker;
