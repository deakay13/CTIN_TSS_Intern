import type { IReportWorkloadRow } from "../models/ReportDetailModels";
import type { ReportSlaStatus, ReportTicketStatus } from "../models/ReportFacts";

export interface IReportWorkloadTicket {
  readonly ticketId: number;
  readonly statusAtCutoff: ReportTicketStatus;
  readonly closedAt?: string;
  readonly teamKey?: string;
  readonly teamLabel?: string;
  readonly assigneeEmail?: string;
  readonly assigneeLabel?: string;
}

export interface IReportWorkloadTicketSla {
  readonly ticketId: number;
  readonly slaStatus: ReportSlaStatus;
}

export interface IReportWorklogDuration {
  readonly ticketId: number;
  readonly durationMinutes?: number;
}

export interface IReportWorkloadInput {
  readonly fromInclusiveUtc: string;
  readonly toExclusiveUtc: string;
  readonly tickets: readonly IReportWorkloadTicket[];
  readonly ticketSla: readonly IReportWorkloadTicketSla[];
  readonly worklogs: readonly IReportWorklogDuration[];
}

interface IWorkloadGroup {
  readonly groupKind: IReportWorkloadRow["groupKind"];
  readonly groupKey: string;
  readonly groupLabel: string;
  readonly ticketIds: Set<number>;
}

const normalizeKey = (value: string | undefined): string | undefined => {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
};

const normalizeEmail = (value: string | undefined): string | undefined => {
  const normalized = normalizeKey(value);
  return normalized?.toLowerCase();
};

const isTicketId = (value: number): boolean => Number.isInteger(value) && value > 0;
const OVERDUE_TERMINAL_STATUSES: readonly ReportTicketStatus[] = ["Closed", "Cancelled", "Soft Deleted"];

const isOverdueActive = (status: ReportTicketStatus): boolean =>
  OVERDUE_TERMINAL_STATUSES.indexOf(status) === -1;

const utcTimestamp = (value: string): number | undefined => {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
    ? timestamp
    : undefined;
};

export class ReportWorkloadPolicy {
  public calculate(input: IReportWorkloadInput): readonly IReportWorkloadRow[] {
    const fromInclusive = utcTimestamp(input.fromInclusiveUtc);
    const toExclusive = utcTimestamp(input.toExclusiveUtc);
    if (fromInclusive === undefined || toExclusive === undefined || fromInclusive >= toExclusive) {
      throw new Error("REPORT_WORKLOAD_INPUT_INVALID");
    }
    const groups = new Map<string, IWorkloadGroup>();
    const ticketsById = new Map<number, IReportWorkloadTicket>();

    input.tickets.forEach((ticket) => {
      if (!isTicketId(ticket.ticketId)) return;
      if (!ticketsById.has(ticket.ticketId)) ticketsById.set(ticket.ticketId, ticket);
      this.addGroup(groups, "SupportTeam", normalizeKey(ticket.teamKey), normalizeKey(ticket.teamLabel), ticket.ticketId);
      this.addGroup(groups, "Engineer", normalizeEmail(ticket.assigneeEmail), normalizeKey(ticket.assigneeLabel), ticket.ticketId);
    });

    const worklogsByTicketId = new Map<number, IReportWorklogDuration[]>();
    input.worklogs.forEach((worklog) => {
      if (!ticketsById.has(worklog.ticketId)) return;
      const values = worklogsByTicketId.get(worklog.ticketId) ?? [];
      values.push(worklog);
      worklogsByTicketId.set(worklog.ticketId, values);
    });
    const slaStatusByTicketId = new Map<number, ReportSlaStatus>();
    input.ticketSla.forEach((ticketSla) => {
      if (!ticketsById.has(ticketSla.ticketId) || slaStatusByTicketId.has(ticketSla.ticketId)) return;
      slaStatusByTicketId.set(ticketSla.ticketId, ticketSla.slaStatus);
    });

    return Array.from(groups.values())
      .map((group) => this.toRow(
        group,
        ticketsById,
        worklogsByTicketId,
        slaStatusByTicketId,
        fromInclusive,
        toExclusive,
      ))
      .sort((left, right) => left.groupKind === right.groupKind
        ? left.groupKey.localeCompare(right.groupKey)
        : left.groupKind === "SupportTeam" ? -1 : 1);
  }

  private addGroup(
    groups: Map<string, IWorkloadGroup>,
    groupKind: IReportWorkloadRow["groupKind"],
    groupKey: string | undefined,
    groupLabel: string | undefined,
    ticketId: number,
  ): void {
    if (!groupKey) return;
    const key = `${groupKind}:${groupKey}`;
    const group = groups.get(key) ?? {
      groupKind,
      groupKey,
      groupLabel: groupLabel ?? groupKey,
      ticketIds: new Set<number>(),
    };
    group.ticketIds.add(ticketId);
    groups.set(key, group);
  }

  private toRow(
    group: IWorkloadGroup,
    ticketsById: ReadonlyMap<number, IReportWorkloadTicket>,
    worklogsByTicketId: ReadonlyMap<number, readonly IReportWorklogDuration[]>,
    slaStatusByTicketId: ReadonlyMap<number, ReportSlaStatus>,
    fromInclusive: number,
    toExclusive: number,
  ): IReportWorkloadRow {
    const tickets = Array.from(group.ticketIds)
      .map((ticketId) => ticketsById.get(ticketId))
      .filter((ticket): ticket is IReportWorkloadTicket => ticket !== undefined);
    const worklogs = tickets.reduce<IReportWorklogDuration[]>((values, ticket) => {
      values.push(...(worklogsByTicketId.get(ticket.ticketId) ?? []));
      return values;
    }, []);
    const durationUnavailable = worklogs.some((worklog) =>
      !Number.isFinite(worklog.durationMinutes) || (worklog.durationMinutes as number) < 0,
    );

    return {
      groupKind: group.groupKind,
      groupKey: group.groupKey,
      groupLabel: group.groupLabel,
      assigned: tickets.length,
      inProgress: tickets.filter((ticket) => ticket.statusAtCutoff === "In Progress").length,
      waiting: tickets.filter((ticket) => ticket.statusAtCutoff === "Waiting").length,
      overdue: {
        kind: "count",
        value: tickets.filter((ticket) =>
          isOverdueActive(ticket.statusAtCutoff) && slaStatusByTicketId.get(ticket.ticketId) === "Breached",
        ).length,
      },
      closed: tickets.filter((ticket) => {
        if (!ticket.closedAt) return false;
        const closedAt = utcTimestamp(ticket.closedAt);
        return closedAt !== undefined && closedAt >= fromInclusive && closedAt < toExclusive;
      }).length,
      worklogDuration: durationUnavailable
        ? { kind: "unavailable" }
        : { kind: "minutes", value: worklogs.reduce((sum, worklog) => sum + (worklog.durationMinutes as number), 0) },
    };
  }
}

export default ReportWorkloadPolicy;
