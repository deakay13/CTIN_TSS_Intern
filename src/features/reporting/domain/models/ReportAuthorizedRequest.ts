import type { ReportPermissionActionCode } from "../../constants";
import type { IReportEffectiveDataScope } from "./ReportAuthorization";
import type { IReportQuery } from "./ReportQuery";

/** Internal service-to-repository request. It is never persisted in Saved Views. */
export interface IReportAuthorizedRequest {
  readonly action: ReportPermissionActionCode;
  readonly query: IReportQuery;
  readonly scope: IReportEffectiveDataScope;
}
