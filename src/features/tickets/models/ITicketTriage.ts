import type { ISupportAccess } from "@features/supportAccess";
import type { TicketSeverity } from "@features/supportCore";

export interface ITicketTriageSelection {
  severityId: number;
  severity: TicketSeverity;
  supportProjectId: number;
  categoryId: number;
  assetId?: number;
  ticketType?: string;
  assignedTeamId?: number;
}

export interface ITicketTriageCommand extends ITicketTriageSelection {
  ticketId: number;
  actor: ISupportAccess;
}

export interface ITicketTypeChoice {
  key: string;
  label: string;
}

export interface ITicketTriageOption extends ITicketTypeChoice {
  severityId: number;
  severity: TicketSeverity;
  supportProjectId: number;
}

export interface ITicketAssetOption {
  id: number;
  label: string;
  supportProjectId: number;
}

export interface ITicketCategoryOption {
  id: number;
  label: string;
}
