import type { IReportFilterOptionSnapshot } from "../models/ReportFilterOptions";
import type { IReportFilter } from "../models/ReportQuery";

const sameStrings = (left: readonly string[], right: readonly string[]): boolean =>
  left.length === right.length && left.every((value, index) => value === right[index]);

export class ReportDraftFilterPolicy {
  public prune(
    previous: IReportFilter,
    next: IReportFilter,
    snapshot: IReportFilterOptionSnapshot | undefined,
  ): IReportFilter {
    if (!snapshot) return next;

    return {
      ...next,
      projectCodes: this.pruneProjects(previous, next, snapshot),
      assigneeEmails: this.pruneAssignees(previous, next, snapshot),
    };
  }

  private pruneProjects(
    previous: IReportFilter,
    next: IReportFilter,
    snapshot: IReportFilterOptionSnapshot,
  ): readonly string[] {
    if (sameStrings(previous.customerCodes, next.customerCodes) || next.customerCodes.length === 0) {
      return next.projectCodes;
    }

    const selectedCustomerIds = new Set(snapshot.customers
      .filter((customer) => next.customerCodes.indexOf(customer.key) >= 0)
      .map((customer) => customer.id));
    return next.projectCodes.filter((projectCode) => {
      const project = snapshot.projects.find((candidate) => candidate.key === projectCode);
      return !!project && selectedCustomerIds.has(project.customerId);
    });
  }

  private pruneAssignees(
    previous: IReportFilter,
    next: IReportFilter,
    snapshot: IReportFilterOptionSnapshot,
  ): readonly string[] {
    if (sameStrings(previous.teamKeys, next.teamKeys) || next.teamKeys.length === 0) {
      return next.assigneeEmails;
    }

    const selectedTeamIds = new Set(snapshot.teams
      .filter((team) => next.teamKeys.indexOf(team.key) >= 0)
      .map((team) => team.id));
    return next.assigneeEmails.filter((email) => {
      const assignee = snapshot.assignees.find((candidate) =>
        candidate.key.toLowerCase() === email.trim().toLowerCase());
      return !!assignee && assignee.teamIds.some((teamId) => selectedTeamIds.has(teamId));
    });
  }
}

export default ReportDraftFilterPolicy;
