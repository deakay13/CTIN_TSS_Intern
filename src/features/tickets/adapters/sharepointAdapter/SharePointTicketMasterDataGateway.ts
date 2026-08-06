import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { IMasterDataSnapshot, ITicketMasterDataGateway } from "../../contracts/ITicketDependencyGateways";

interface ILookup { Id?: number; }
interface ICustomerRow { Id?: unknown; CustomerCode?: unknown; CustomerName?: unknown; IsActive?: unknown; }
interface IProjectRow { Id?: unknown; CustomerId?: ILookup; CustomerIdId?: unknown; ProjectCode?: unknown; ProjectName?: unknown; Status?: unknown; ServiceStartDate?: unknown; ServiceEndDate?: unknown; }
interface ISeverityRow { Id?: unknown; SeverityCode?: unknown; Level?: unknown; }
interface IDeviceRow { Id?: unknown; ProjectId?: ILookup; ProjectIdId?: unknown; DeviceCode?: unknown; DeviceName?: unknown; SerialNumberNormalized?: unknown; Status?: unknown; }

export class SharePointTicketMasterDataGateway extends ListRepository implements ITicketMasterDataGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async validateAndSnapshot(input: {
    customerId: number;
    projectId: number;
    deviceId?: number;
    severityId: number;
    priority: string;
    ticketType: string;
  }): Promise<IMasterDataSnapshot> {
    const customerList = this.requiredList(ENV_TSS_CUSTOMERS_LIST_TITLE, "TSS_CUSTOMERS_LIST_TITLE");
    const projectList = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const deviceList = this.requiredList(ENV_TSS_DEVICES_LIST_TITLE, "TSS_DEVICES_LIST_TITLE");
    const ticketsList = this.requiredList(ENV_TSS_TICKETS_LIST_TITLE, "TSS_TICKETS_LIST_TITLE");
    const severityList = this.requiredList(ENV_TSS_SEVERITY_LIST_TITLE, "TSS_SEVERITY_LIST_TITLE");

    const [customer, project, severity, priorities, ticketTypes] = await Promise.all([
      this.getItemById<ICustomerRow>(customerList, input.customerId, { select: ["Id", "CustomerCode", "CustomerName", "IsActive"] }),
      this.getItemById<IProjectRow>(projectList, input.projectId, {
        select: ["Id", "CustomerId/Id", "ProjectCode", "ProjectName", "Status", "ServiceStartDate", "ServiceEndDate"],
        expand: ["CustomerId"],
      }),
      this.getItemById<ISeverityRow>(severityList, input.severityId, { select: ["Id", "SeverityCode", "Level"] }),
      this.getFieldChoices(ticketsList, "Priority"),
      this.getFieldChoices(ticketsList, "TicketType"),
    ]);

    if (!customer || customer.IsActive !== true) throw new Error(`Customer #${input.customerId} is not active.`);
    if (!project || !this.isActiveProjectStatus(project.Status)) {
      throw new Error(`Project #${input.projectId} is not in an active status.`);
    }
    if (this.lookupId(project.CustomerId, project.CustomerIdId) !== input.customerId) throw new Error(`Project #${input.projectId} does not belong to Customer #${input.customerId}.`);
    if (!severity) throw new Error(`Severity #${input.severityId} was not found.`);
    if (!priorities.includes(input.priority)) throw new Error(`Priority '${input.priority}' is not a configured Ticket choice.`);
    if (!ticketTypes.includes(input.ticketType)) throw new Error(`TicketType '${input.ticketType}' is not a configured Ticket choice.`);

    const now = Date.now();
    if (!this.inRange(project.ServiceStartDate, project.ServiceEndDate, now)) throw new Error(`Project #${input.projectId} is outside its service period.`);

    let device: IDeviceRow | undefined;
    if (input.deviceId) {
      device = await this.getItemById<IDeviceRow>(deviceList, input.deviceId, {
        select: ["Id", "ProjectId/Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status"],
        expand: ["ProjectId"],
      });
      if (!device || device.Status !== "Operating") throw new Error(`Device #${input.deviceId} is not Operating.`);
      if (this.lookupId(device.ProjectId, device.ProjectIdId) !== input.projectId) throw new Error(`Device #${input.deviceId} does not belong to Project #${input.projectId}.`);
    }

    return {
      customerId: input.customerId,
      projectId: input.projectId,
      deviceId: input.deviceId,
      customerCode: this.requiredText(customer.CustomerCode, "CustomerCode"),
      customerName: this.requiredText(customer.CustomerName, "CustomerName"),
      projectCode: this.requiredText(project.ProjectCode, "ProjectCode"),
      projectName: this.requiredText(project.ProjectName, "ProjectName"),
      deviceCode: device ? this.requiredText(device.DeviceCode, "DeviceCode") : undefined,
      serialNumber: device ? this.optionalText(device.SerialNumberNormalized) : undefined,
    };
  }

  private requiredList(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not configured.`);
    return value;
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== "string" || !value.trim()) throw new Error(`SharePoint master-data row is missing ${field}.`);
    return value.trim();
  }

  private optionalText(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private lookupId(value: unknown, valueId: unknown): number | undefined {
    const lookup = value && typeof value === "object" ? value as ILookup : undefined;
    const id = lookup?.Id ?? valueId;
    const number = typeof id === "number" ? id : Number(id);
    return Number.isInteger(number) && number > 0 ? number : undefined;
  }

  private inRange(start: unknown, end: unknown, now: number): boolean {
    const startAt = typeof start === "string" ? new Date(start).getTime() : NaN;
    const endAt = typeof end === "string" ? new Date(end).getTime() : NaN;
    return Number.isFinite(startAt) && Number.isFinite(endAt) && startAt <= now && now <= endAt;
  }

  private isActiveProjectStatus(value: unknown): boolean {
    return value === "Active" || value === "Đang áp dụng";
  }
}
