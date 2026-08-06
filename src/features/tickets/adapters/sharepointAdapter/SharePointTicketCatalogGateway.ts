import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  ITicketCatalogGateway,
  ITicketPriorityOption,
  ITicketSeverityOption,
  ITicketTypeOption,
} from "../../contracts/ITicketDependencyGateways";

interface ILookup { Id?: number; Title?: string; }
interface IEmployeeLookup extends ILookup { EMail?: string; }
interface ICustomerRow { Id?: unknown; CustomerCode?: unknown; CustomerName?: unknown; IsActive?: unknown; }
interface IProjectRow { Id?: unknown; CustomerId?: ILookup; CustomerIdId?: unknown; ProjectCode?: unknown; ProjectName?: unknown; Status?: unknown; ServiceStartDate?: unknown; ServiceEndDate?: unknown; }
interface IDeviceRow { Id?: unknown; ProjectId?: ILookup; ProjectIdId?: unknown; DeviceCode?: unknown; SerialNumberNormalized?: unknown; Status?: unknown; }
interface ISeverityRow { Id?: unknown; SeverityCode?: unknown; Level?: unknown; }
interface ITeamRow { Id?: unknown; TeamCode?: unknown; TeamName?: unknown; Title?: unknown; IsActive?: unknown; }
interface ITeamMemberRow { Id?: unknown; TeamId?: ILookup; TeamIdId?: unknown; EmployeeId?: IEmployeeLookup; EmployeeIdId?: unknown; MemberRole?: unknown; }
interface ITicketWorkloadRow { Id?: unknown; Status?: unknown; AssignedTeamId?: ILookup; AssignedTeamIdId?: unknown; PrimaryAssignee?: IEmployeeLookup; PrimaryAssigneeId?: unknown; }
interface ITicketSlaStatusRow { Id?: unknown; TicketId?: ILookup; TicketIdId?: unknown; SlaStatus?: string; }
interface IEmployeeRow { Id?: unknown; Email?: unknown; Title?: unknown; FullName?: unknown; IsTssActive?: unknown; }

export class SharePointTicketCatalogGateway
  extends ListRepository
  implements ITicketCatalogGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getCustomers(): Promise<readonly { id: number; code: string; name: string; isActive: boolean }[]> {
    const listTitle = this.requiredList(ENV_TSS_CUSTOMERS_LIST_TITLE, "TSS_CUSTOMERS_LIST_TITLE");
    const items = await this.getAllItems<ICustomerRow>(listTitle, {
      select: ["Id", "CustomerCode", "CustomerName", "IsActive"],
      top: 200,
    });
    return items.map((item) => ({
      id: this.requiredId(item.Id, "Customer"),
      code: this.requiredText(item.CustomerCode, "CustomerCode"),
      name: this.requiredText(item.CustomerName, "CustomerName"),
      isActive: item.IsActive === true,
    }));
  }

  public async getProjects(customerId: number): Promise<readonly { id: number; customerId: number; code: string; name: string; isActive: boolean }[]> {
    const listTitle = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    // Existing production rows still use the verified legacy choice while new rows use the canonical choice.
    const activeStatusFilter = "(Status eq 'Active' or Status eq 'Đang áp dụng')";
    const filter = customerId > 0
      ? `${activeStatusFilter} and CustomerIdId eq ${customerId}`
      : activeStatusFilter;
    const items = await this.getAllItems<IProjectRow>(listTitle, {
      select: ["Id", "CustomerId/Id", "ProjectCode", "ProjectName", "Status", "ServiceStartDate", "ServiceEndDate"],
      expand: ["CustomerId"],
      filter,
      top: 200,
    });
    return items
      .map((item) => ({
        id: this.requiredId(item.Id, "Project"),
        customerId: this.requiredLookupId(item.CustomerId, item.CustomerIdId, "Project.CustomerId"),
        code: this.requiredText(item.ProjectCode, "ProjectCode"),
        name: this.requiredText(item.ProjectName, "ProjectName"),
        isActive: item.Status === "Active" || item.Status === "Đang áp dụng",
      }))
      .filter((item) => item.isActive && (customerId <= 0 || item.customerId === customerId));
  }

  public async getDevices(projectId: number): Promise<readonly { id: number; projectId: number; code: string; serialNumber: string; isActive: boolean }[]> {
    const listTitle = this.requiredList(ENV_TSS_DEVICES_LIST_TITLE, "TSS_DEVICES_LIST_TITLE");
    const items = await this.getAllItems<IDeviceRow>(listTitle, {
      select: ["Id", "ProjectId/Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status"],
      expand: ["ProjectId"],
      filter: "Status eq 'Operating'",
      top: 200,
    });
    return items
      .map((item) => ({
        id: this.requiredId(item.Id, "Device"),
        projectId: this.requiredLookupId(item.ProjectId, item.ProjectIdId, "Device.ProjectId"),
        code: this.requiredText(item.DeviceCode, "DeviceCode"),
        serialNumber: this.optionalText(item.SerialNumberNormalized) || "",
        isActive: item.Status === "Operating",
      }))
      .filter((item) => !projectId || item.projectId === projectId);
  }

  public async resolveDeviceBySerial(serialNumber: string): Promise<{ id: number; projectId: number; serialNumber: string } | undefined> {
    const normalized = serialNumber.trim();
    if (!normalized) return undefined;
    const listTitle = this.requiredList(ENV_TSS_DEVICES_LIST_TITLE, "TSS_DEVICES_LIST_TITLE");
    const escaped = normalized.replace(/'/g, "''");
    const items = await this.getAllItems<IDeviceRow>(listTitle, {
      select: ["Id", "ProjectId/Id", "SerialNumberNormalized", "Status"],
      expand: ["ProjectId"],
      filter: `Status eq 'Operating' and SerialNumberNormalized eq '${escaped}'`,
      top: 2,
    });
    if (items.length > 1) throw new Error(`Multiple operating devices use serial number '${normalized}'.`);
    if (!items[0]) return undefined;
    return {
      id: this.requiredId(items[0].Id, "Device"),
      projectId: this.requiredLookupId(items[0].ProjectId, items[0].ProjectIdId, "Device.ProjectId"),
      serialNumber: this.requiredText(items[0].SerialNumberNormalized, "SerialNumberNormalized"),
    };
  }

  public async getSeverities(): Promise<readonly ITicketSeverityOption[]> {
    const listTitle = this.requiredList(ENV_TSS_SEVERITY_LIST_TITLE, "TSS_SEVERITY_LIST_TITLE");
    const items = await this.getAllItems<ISeverityRow>(listTitle, {
      select: ["Id", "Title", "SeverityCode", "Level"],
      top: 200,
    });
    return items.map((item) => ({
      id: this.requiredId(item.Id, "Severity"),
      code: this.requiredText(item.SeverityCode, "SeverityCode"),
      level: this.requiredText(item.Level === undefined || item.Level === null ? undefined : String(item.Level), "Level"),
      isActive: true,
    }));
  }

  public async getPriorities(): Promise<readonly ITicketPriorityOption[]> {
    const listTitle = this.requiredList(ENV_TSS_TICKETS_LIST_TITLE, "TSS_TICKETS_LIST_TITLE");
    const choices = await this.getFieldChoices(listTitle, "Priority");
    return choices.map((choice, index) => ({ code: choice, name: choice, sortOrder: index + 1, isActive: true }));
  }

  public async getTicketTypes(): Promise<readonly ITicketTypeOption[]> {
    const listTitle = this.requiredList(ENV_TSS_TICKETS_LIST_TITLE, "TSS_TICKETS_LIST_TITLE");
    const choices = await this.getFieldChoices(listTitle, "TicketType");
    return choices.map((choice, index) => ({ code: choice, name: choice, sortOrder: index + 1, isActive: true }));
  }

  public async getSupportTeams(): Promise<readonly { value: string; label: string }[]> {
    const listTitle = this.requiredList(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE, "TSS_SUPPORT_TEAMS_LIST_TITLE");
    const items = await this.getAllItems<ITeamRow>(listTitle, {
      select: ["Id", "TeamCode", "TeamName", "IsActive"],
      filter: "IsActive eq 1",
      top: 200,
    });
    return items.map((item) => {
      const id = this.requiredId(item.Id, "SupportTeam");
      const code = this.requiredText(item.TeamCode, "TeamCode");
      const name = this.requiredText(item.TeamName || item.Title, "TeamName");
      return { value: String(id), label: `${name} (${code})` };
    });
  }

  public async getTeamMembers(teamId?: number): Promise<readonly {
    userId: string;
    userName: string;
    userEmail: string;
    activeTicketCount: number;
    waitingTicketCount: number;
    slaRiskCount: number;
    totalOpenTickets: number;
    teamId: number;
    isActive: boolean;
  }[]> {
    const membersList = this.requiredList(ENV_TSS_TEAM_MEMBERS_LIST_TITLE, "TSS_TEAM_MEMBERS_LIST_TITLE");
    const ticketsList = this.requiredList(ENV_TSS_TICKETS_LIST_TITLE, "TSS_TICKETS_LIST_TITLE");
    const slaList = this.requiredList(ENV_TSS_TICKET_SLA_LIST_TITLE, "TSS_TICKET_SLA_LIST_TITLE");
    const memberItems = await this.getAllItems<ITeamMemberRow>(membersList, {
      select: ["Id", "TeamId/Id", "EmployeeId/Id", "EmployeeId/EMail", "EmployeeId/Title", "MemberRole"],
      expand: ["TeamId", "EmployeeId"],
      filter: teamId ? `TeamIdId eq ${teamId}` : undefined,
      top: 200,
    });
    const [ticketItems, slaItems, employeeItems] = await Promise.all([
      this.getAllItems<ITicketWorkloadRow>(ticketsList, {
        select: ["Id", "Status", "AssignedTeamId/Id", "PrimaryAssignee/EMail"],
        expand: ["AssignedTeamId", "PrimaryAssignee"],
        filter: teamId ? `AssignedTeamIdId eq ${teamId}` : undefined,
        top: 200,
      }),
      this.getAllItems<ITicketSlaStatusRow>(slaList, {
        select: ["Id", "TicketId/Id", "SlaStatus"],
        expand: ["TicketId"],
        top: 200,
      }),
      this.getAllItems<IEmployeeRow>(this.requiredList(ENV_TSS_EMPLOYEES_LIST_TITLE, "TSS_EMPLOYEES_LIST_TITLE"), {
        select: ["Id", "Email", "Title", "FullName", "IsTssActive"],
        top: 500,
      }),
    ]);
    const employeesByEmail = new Map<string, IEmployeeRow>();
    employeeItems.forEach((item) => {
      const email = typeof item.Email === "string" ? item.Email.trim().toLowerCase() : "";
      if (email) employeesByEmail.set(email, item);
    });
    const slaByTicket = new Map<number, string>();
    slaItems.forEach((item) => {
      const id = this.lookupId(item.TicketId, item.TicketIdId);
      if (id) slaByTicket.set(id, item.SlaStatus);
    });
    return memberItems.map((item) => {
      const memberEmail = this.requiredText(item.EmployeeId?.EMail, "TeamMember.EmployeeId.Email").toLowerCase();
      const memberTeamId = this.requiredId(this.lookupId(item.TeamId, item.TeamIdId), "TeamMember.TeamId");
      const employee = employeesByEmail.get(memberEmail);
      if (!employee || employee.IsTssActive !== true) throw new Error(`Team member '${memberEmail}' is not an active TSS employee.`);
      const assignedTickets = ticketItems.filter((ticket) =>
        ticket.Status !== "Closed" && ticket.Status !== "Cancelled" && ticket.PrimaryAssignee?.EMail?.toLowerCase() === memberEmail,
      );
      return {
        userId: memberEmail,
        userName: this.requiredText(employee.Title || employee.FullName || item.EmployeeId?.Title, "TSS_Employees.Title"),
        userEmail: memberEmail,
        activeTicketCount: assignedTickets.length,
        waitingTicketCount: assignedTickets.filter((ticket) => ticket.Status === "Waiting").length,
        slaRiskCount: assignedTickets.filter((ticket) => {
          const ticketId = this.requiredId(ticket.Id, "Ticket");
          return slaByTicket.get(ticketId) === "At Risk" || slaByTicket.get(ticketId) === "Breached";
        }).length,
        totalOpenTickets: assignedTickets.length,
        teamId: memberTeamId,
        isActive: true,
      };
    });
  }

  private requiredList(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not configured.`);
    return value;
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== "string" || !value.trim()) throw new Error(`SharePoint catalog row is missing ${field}.`);
    return value.trim();
  }

  private optionalText(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private requiredId(value: unknown, field: string): number {
    const id = typeof value === "number" ? value : Number(value);
    if (!Number.isInteger(id) || id <= 0) throw new Error(`SharePoint catalog row is missing ${field} Id.`);
    return id;
  }

  private lookupId(value: unknown, valueId?: unknown): number | undefined {
    const lookup = value && typeof value === "object" ? value as ILookup : undefined;
    const candidate = lookup?.Id ?? valueId;
    const id = typeof candidate === "number" ? candidate : Number(candidate);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  private requiredLookupId(value: unknown, valueId: unknown, field: string): number {
    const lookup = value && typeof value === "object" ? value as ILookup : undefined;
    return this.requiredId(lookup?.Id ?? valueId, field);
  }
}
