import type {
  IReportFilterOptionRepository,
  IReportFilterOptionSettledLoad,
  IReportFilterOptionSnapshot,
  IResolvedReportFilter,
  ReportFilterOptionLoadGroup,
} from "../domain/models/ReportFilterOptions";
import type { IReportFilter } from "../domain/models/ReportQuery";
import ReportFilterOptionPolicy from "../domain/policies/ReportFilterOptionPolicy";
import ReportDataScopeOptionPolicy from "../domain/policies/ReportDataScopeOptionPolicy";
import type { IReportRuntimeAccess } from "./ReportServiceBundle";

export class ReportFilterOptionService {
  private readonly policy = new ReportFilterOptionPolicy();
  private readonly scopePolicy = new ReportDataScopeOptionPolicy();

  public constructor(
    private readonly repository: IReportFilterOptionRepository,
    private readonly runtimeAccess?: Pick<IReportRuntimeAccess, "assertAllowed" | "snapshot">,
  ) {}

  public async load(signal?: AbortSignal): Promise<IReportFilterOptionSnapshot> {
    await this.runtimeAccess?.assertAllowed("report.view");
    const snapshot = await this.repository.load(signal);
    return this.runtimeAccess
      ? this.scopePolicy.restrict(snapshot, this.runtimeAccess.snapshot.decisions["report.view"].scope)
      : snapshot;
  }

  public async loadSettled(
    groups: readonly ReportFilterOptionLoadGroup[],
    signal?: AbortSignal,
  ): Promise<IReportFilterOptionSettledLoad> {
    await this.runtimeAccess?.assertAllowed("report.view");
    const settled = await Promise.all(groups.map(async (group) => {
      try {
        return { group, options: await this.repository.loadGroup(group, signal) } as const;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") throw error;
        console.error(`[loadSettled] error for group ${group}:`, error);
        return { group, error: "REPORT_FILTER_OPTION_SOURCE_INVALID" } as const;
      }
    }));
    const options: Partial<IReportFilterOptionSnapshot> = {};
    const errors: Partial<Record<ReportFilterOptionLoadGroup, string>> = {};
    settled.forEach((result) => {
      if ("options" in result) Object.assign(options, result.options);
      else errors[result.group] = result.error;
    });
    return {
      options: this.runtimeAccess
        ? this.scopePolicy.restrictPartial(options, this.runtimeAccess.snapshot.decisions["report.view"].scope)
        : options,
      errors,
    };
  }

  public resolve(
    filter: IReportFilter,
    snapshot: IReportFilterOptionSnapshot,
  ): IResolvedReportFilter {
    return this.policy.resolve(filter, snapshot);
  }
}

export default ReportFilterOptionService;
