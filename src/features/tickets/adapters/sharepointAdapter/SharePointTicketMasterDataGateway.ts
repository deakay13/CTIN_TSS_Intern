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

import { getProjectDeviceIds } from "./projectDeviceLookup";
import { getTicketProjectServiceWindowState } from "../../services/policies/TicketProjectServiceWindowPolicy";

import type { ITicketCommandErrorContext, ITicketCustomerSnapshot } from "../../contracts/ITicketContracts";
import type { IMasterDataSnapshot, ITicketMasterDataGateway } from "../../contracts/ITicketDependencyGateways";
import { isOperatingSupportAssetStatus } from "@features/supportCore";

interface ILookup { Id?: number; }
interface ICustomerRow { Id?: unknown; CustomerCode?: unknown; CustomerName?: unknown; IsActive?: unknown; }
interface IProjectRow {
  Id?: unknown;
  CustomerId?: ILookup;
  CustomerIdId?: unknown;
  ProjectCode?: unknown;
  ProjectName?: unknown;
  DeviceId?: ILookup | readonly ILookup[] | { results?: readonly ILookup[] };
  DeviceIdId?: unknown;
  ServiceStartDate?: unknown;
  ServiceEndDate?: unknown;
  IsActive?: unknown;
}
interface ISeverityRow { Id?: unknown; SeverityCode?: unknown; Level?: unknown; }
interface IDeviceRow {
  Id?: unknown;
  DeviceCode?: unknown;
  DeviceName?: unknown;
  SerialNumberNormalized?: unknown;
  Status?: unknown;
}

export class SharePointTicketMasterDataGateway extends ListRepository implements ITicketMasterDataGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async validateCustomerAndSnapshot(customerId: number): Promise<ITicketCustomerSnapshot> {
    if (!Number.isInteger(customerId) || customerId <= 0) {
      throw this.masterDataError(`Customer #${customerId} was not found.`, {
        scope: "Customer",
        customerId,
      });
    }
    const customerList = this.requiredList(ENV_TSS_CUSTOMERS_LIST_TITLE, "TSS_CUSTOMERS_LIST_TITLE");
    const customer = await this.getItemById<ICustomerRow>(customerList, customerId, {
      select: ["Id", "CustomerCode", "CustomerName", "IsActive"],
    });
    if (!customer) {
      throw this.masterDataError(`Customer #${customerId} was not found.`, {
        scope: "Customer",
        customerId,
      });
    }
    const customerCode = this.optionalText(customer.CustomerCode);
    const customerName = this.optionalText(customer.CustomerName);
    if (customer.IsActive !== true) {
      throw this.masterDataError(`Customer #${customerId} is not active.`, {
        scope: "Customer",
        customerId,
        customerCode,
        customerName,
      });
    }
    return {
      id: customerId,
      code: this.requiredText(customer.CustomerCode, "CustomerCode"),
      name: this.requiredText(customer.CustomerName, "CustomerName"),
    };
  }

  public async validateAndSnapshot(input: {
    customerId: number;
    projectId: number;
    deviceId?: number;
    severityId?: number;
    priority?: string;
    ticketType?: string;
  }): Promise<IMasterDataSnapshot> {
    const customerList = this.requiredList(ENV_TSS_CUSTOMERS_LIST_TITLE, "TSS_CUSTOMERS_LIST_TITLE");
    const projectList = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const deviceList = this.requiredList(ENV_TSS_DEVICES_LIST_TITLE, "TSS_DEVICES_LIST_TITLE");

    const [customer, project] = await Promise.all([
      this.getItemById<ICustomerRow>(customerList, input.customerId, { select: ["Id", "CustomerCode", "CustomerName", "IsActive"] }),
      this.getItemById<IProjectRow>(projectList, input.projectId, {
        select: ["Id", "CustomerId/Id", "ProjectCode", "ProjectName", "DeviceId/Id", "ServiceStartDate", "ServiceEndDate", "IsActive"],
        expand: ["CustomerId", "DeviceId"],
      }),
    ]);

    if (!customer) {
      throw this.masterDataError(`Customer #${input.customerId} was not found.`, {
        scope: "Customer",
        customerId: input.customerId,
      });
    }
    if (customer.IsActive !== true) {
      throw this.masterDataError(`Customer #${input.customerId} is not active.`, {
        scope: "Customer",
        customerId: input.customerId,
        customerCode: this.optionalText(customer?.CustomerCode),
        customerName: this.optionalText(customer?.CustomerName),
      });
    }
    if (!project) {
      throw this.masterDataError(`Project #${input.projectId} was not found.`, {
        scope: "Project",
        customerId: input.customerId,
        customerCode: this.optionalText(customer.CustomerCode),
        customerName: this.optionalText(customer.CustomerName),
        projectId: input.projectId,
      });
    }
    const projectContext: ITicketCommandErrorContext = {
      scope: "Project",
      customerId: input.customerId,
      customerCode: this.optionalText(customer.CustomerCode),
      customerName: this.optionalText(customer.CustomerName),
      projectId: input.projectId,
      projectCode: this.optionalText(project.ProjectCode),
      projectName: this.optionalText(project.ProjectName),
      serviceStartDate: this.optionalDateText(project.ServiceStartDate),
      serviceEndDate: this.optionalDateText(project.ServiceEndDate),
    };
    if (this.lookupId(project.CustomerId, project.CustomerIdId) !== input.customerId) {
      throw this.masterDataError(`Project #${input.projectId} does not belong to Customer #${input.customerId}.`, projectContext);
    }
    if (project.IsActive === false) {
      throw this.masterDataError(`Project #${input.projectId} is not active.`, projectContext);
    }
    const serviceWindowState = getTicketProjectServiceWindowState(
      project.ServiceStartDate,
      project.ServiceEndDate,
      Date.now(),
    );
    if (serviceWindowState === "NotStarted") {
      throw this.masterDataError(`Project #${input.projectId} has not started its service period.`, projectContext);
    }
    if (serviceWindowState !== "Active" && serviceWindowState !== "Expired") {
      throw this.masterDataError(`Project #${input.projectId} is outside its service period.`, projectContext);
    }

    const hasClassification = input.severityId !== undefined || Boolean(input.priority) || Boolean(input.ticketType);
    if (hasClassification) {
      if (!input.severityId || !input.priority || !input.ticketType) {
        throw new Error("Severity, Priority and TicketType must be supplied together.");
      }
      const ticketsList = this.requiredList(ENV_TSS_TICKETS_LIST_TITLE, "TSS_TICKETS_LIST_TITLE");
      const severityList = this.requiredList(ENV_TSS_SEVERITY_LIST_TITLE, "TSS_SEVERITY_LIST_TITLE");
      const [severity, priorities, ticketTypes] = await Promise.all([
        this.getItemById<ISeverityRow>(severityList, input.severityId, { select: ["Id", "SeverityCode", "Level"] }),
        this.getFieldChoices(ticketsList, "Priority"),
        this.getFieldChoices(ticketsList, "TicketType"),
      ]);
      if (!severity) {
        throw this.masterDataError(`Severity #${input.severityId} was not found.`, {
          ...projectContext,
          scope: "Severity",
          severityId: input.severityId,
        });
      }
      if (!priorities.includes(input.priority)) throw new Error(`Priority '${input.priority}' is not a configured Ticket choice.`);
      if (!ticketTypes.includes(input.ticketType)) throw new Error(`TicketType '${input.ticketType}' is not a configured Ticket choice.`);
    }

    let device: IDeviceRow | undefined;
    if (input.deviceId) {
      device = await this.getItemById<IDeviceRow>(deviceList, input.deviceId, {
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status"],
      });
      if (!device || !isOperatingSupportAssetStatus(device.Status)) {
        throw this.masterDataError(`Device #${input.deviceId} is not active.`, {
          ...projectContext,
          scope: "Device",
          deviceId: input.deviceId,
          deviceCode: this.optionalText(device?.DeviceCode),
          deviceName: this.optionalText(device?.DeviceName),
          serialNumber: this.optionalText(device?.SerialNumberNormalized),
        });
      }
      const projectDeviceIds = getProjectDeviceIds(project.DeviceId, project.DeviceIdId);
      if (projectDeviceIds.indexOf(input.deviceId) < 0) {
        throw this.masterDataError(`Device #${input.deviceId} does not belong to Project #${input.projectId}.`, {
          ...projectContext,
          scope: "Device",
          deviceId: input.deviceId,
          deviceCode: this.optionalText(device.DeviceCode),
          deviceName: this.optionalText(device.DeviceName),
          serialNumber: this.optionalText(device.SerialNumberNormalized),
        });
      }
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
      deviceName: device ? this.optionalText(device.DeviceName) : undefined,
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

  private optionalDateText(value: unknown): string | undefined {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private masterDataError(message: string, ticketContext: ITicketCommandErrorContext): Error {
    const error = new Error(message) as Error & { ticketContext?: ITicketCommandErrorContext };
    error.ticketContext = ticketContext;
    return error;
  }

  private lookupId(value: unknown, valueId: unknown): number | undefined {
    const lookup = value && typeof value === "object" ? value as ILookup : undefined;
    const id = lookup?.Id ?? valueId;
    const number = typeof id === "number" ? id : Number(id);
    return Number.isInteger(number) && number > 0 ? number : undefined;
  }

}
