import type {
  IReportFilterOptionRepository,
  IReportFilterOptionSettledLoad,
  IReportFilterOptionSnapshot,
  IResolvedReportFilter,
  ReportFilterOptionLoadGroup,
} from "../domain/models/ReportFilterOptions";
import type { IReportFilter } from "../domain/models/ReportQuery";
import ReportFilterOptionPolicy from "../domain/policies/ReportFilterOptionPolicy";

export class ReportFilterOptionService {
  private readonly policy = new ReportFilterOptionPolicy();

  public constructor(private readonly repository: IReportFilterOptionRepository) {}

  public load(signal?: AbortSignal): Promise<IReportFilterOptionSnapshot> {
    return this.repository.load(signal);
  }

  public async loadSettled(
    groups: readonly ReportFilterOptionLoadGroup[],
    signal?: AbortSignal,
  ): Promise<IReportFilterOptionSettledLoad> {
    const settled = await Promise.all(groups.map(async (group) => {
      try {
        return { group, options: await this.repository.loadGroup(group, signal) } as const;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") throw error;
        return { group, error: "REPORT_FILTER_OPTION_SOURCE_INVALID" } as const;
      }
    }));
    const options: Partial<IReportFilterOptionSnapshot> = {};
    const errors: Partial<Record<ReportFilterOptionLoadGroup, string>> = {};
    settled.forEach((result) => {
      if ("options" in result) Object.assign(options, result.options);
      else errors[result.group] = result.error;
    });
    return { options, errors };
  }

  public resolve(
    filter: IReportFilter,
    snapshot: IReportFilterOptionSnapshot,
  ): IResolvedReportFilter {
    return this.policy.resolve(filter, snapshot);
  }
}

export default ReportFilterOptionService;
