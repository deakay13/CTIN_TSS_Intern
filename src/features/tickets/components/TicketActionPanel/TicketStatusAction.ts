import type { ITicket } from "../../models/ITicket";

export type TicketStatusAction = "start" | "resume" | "wait";

export function getTicketStatusAction(
  ticket: ITicket | null | undefined,
  capabilities: Readonly<Record<string, boolean>> | undefined,
  hasStatusHandler: boolean,
): TicketStatusAction | undefined {
  if (!ticket || !capabilities || !hasStatusHandler) return undefined;

  const status = ticket.status as string;
  const hasAssignment = Boolean(ticket.assignedTeamId && ticket.assigneeEmail?.trim());
  if (status === "Assigned" && hasAssignment && capabilities.canWork === true) return "start";
  if (status === "Waiting" && hasAssignment && capabilities.canWork === true) return "resume";
  if (status === "InProgress" && capabilities.canWait === true) return "wait";
  return undefined;
}

export function getTicketStatusActionLabel(action: TicketStatusAction): string {
  switch (action) {
    case "start": return "Bắt đầu xử lý";
    case "resume": return "Tiếp tục xử lý";
    case "wait": return "Chuyển sang chờ";
  }
}
