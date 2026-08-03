import type { IReportMetrics } from "../models/ReportMetrics";
import type { IReportSlaEventFact, IReportStatusActivityFact, IReportTicketFact } from "../models/ReportFacts";
import type { IReportCutoffState } from "./ReportStateReconstructor";
import ReportMetricPopulationPolicy from "./ReportMetricPopulationPolicy";

export interface IReportMetricCalculationInput {
  readonly tickets: readonly IReportTicketFact[];
  readonly statusActivities: readonly IReportStatusActivityFact[];
  readonly slaEvents: readonly IReportSlaEventFact[];
  readonly cutoffState: IReportCutoffState;
  readonly fromInclusive: string;
  readonly toExclusive: string;
  readonly buildStartedAt: string;
}

export class ReportMetricPolicy {
  public calculate(input: IReportMetricCalculationInput): IReportMetrics {
    const population = new ReportMetricPopulationPolicy();
    return {
      new: population.selectTicketIds("new", input).length,
      open: population.selectTicketIds("open", input).length,
      inProgress: population.selectTicketIds("inProgress", input).length,
      waiting: population.selectTicketIds("waiting", input).length,
      resolved: population.selectTicketIds("resolved", input).length,
      closed: population.selectTicketIds("closed", input).length,
      critical: population.selectTicketIds("critical", input).length,
      unassigned: population.selectTicketIds("unassigned", input).length,
      atRisk: population.selectTicketIds("atRisk", input).length,
      breached: population.selectTicketIds("breached", input).length,
    };
  }
}

export default ReportMetricPolicy;
