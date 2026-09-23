import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_EMAIL_SUGGESTIONS_LIST_TITLE,
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_CHANNELS_LIST_TITLE,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { getProjectDeviceIds } from "./projectDeviceLookup";
import {
  getTicketProjectServiceWindowState,
  isTicketProjectServiceActive,
} from "../../services/policies/TicketProjectServiceWindowPolicy";

import type {
  ITicketCatalogGateway,
  ITicketDeviceSupportPeriod,
  ITicketChannelOption,
  ITicketPriorityOption,
  ITicketSeverityOption,
  ITicketTypeOption,
} from "../../contracts/ITicketDependencyGateways";
import {
  isOperatingSupportAssetStatus,
} from "@features/supportCore";

interface ILookup { Id?: number; Title?: string; }
interface IEmployeeLookup extends ILookup { EMail?: string; }
interface ICustomerRow { Id?: unknown; CustomerCode?: unknown; CustomerName?: unknown; CustomerEmail?: unknown; Region?: unknown; IsActive?: unknown; }
// "DisplayName" collides with the implicit Author/Editor.DisplayName OData
// navigation property SharePoint generates for every item, so $select on a
// custom field of that exact name throws ArgumentException at the /items
// endpoint even though the field itself provisions and reads back fine via
// /fields. Use RequesterDisplayName instead.
interface IEmailSuggestionRow { Id?: unknown; Email?: unknown; RequesterDisplayName?: unknown; CustomerCode?: unknown; UsedCount?: unknown; LastUsedAt?: unknown; }
interface IProjectRow {
  Id?: unknown;
  CustomerId?: ILookup;
  CustomerIdId?: unknown;
  ProjectCode?: unknown;
  ProjectName?: unknown;
  Region?: unknown;
  DeviceId?: ILookup | readonly ILookup[] | { results?: readonly ILookup[] };
  DeviceIdId?: unknown;
  ServiceStartDate?: unknown;
  ServiceEndDate?: unknown;
  IsActive?: unknown;
}
interface IDeviceRow {
  Id?: unknown;
  DeviceCode?: unknown;
  DeviceName?: unknown;
  SerialNumberNormalized?: unknown;
  Status?: unknown;
  SupportEndAt?: unknown;
}
interface IProjectDeviceRelationRow {
  Id?: unknown;
  ProjectId?: ILookup;
  DeviceId?: ILookup;
  IsActive?: unknown;
}
interface ITicketSerialHistoryRow {
  Id?: unknown;
  SerialNumber?: unknown;
  ScopeResolutionState?: unknown;
  CustomerId?: ILookup;
  CustomerIdId?: unknown;
  ProjectId?: ILookup;
  ProjectIdId?: unknown;
  DeviceId?: ILookup;
  DeviceIdId?: unknown;
  CustomerCode?: unknown;
  ProjectCode?: unknown;
  DeviceCode?: unknown;
  Created?: unknown;
}
interface ISeverityRow { Id?: unknown; SeverityCode?: unknown; Level?: unknown; }
interface ITeamRow { Id?: unknown; TeamCode?: unknown; TeamName?: unknown; Title?: unknown; IsActive?: unknown; }
interface ITeamMemberRow { Id?: unknown; TeamId?: ILookup; TeamIdId?: unknown; EmployeeId?: IEmployeeLookup; EmployeeIdId?: unknown; MemberRole?: unknown; }
interface ITicketWorkloadRow { Id?: unknown; Status?: unknown; AssignedTeamId?: ILookup; AssignedTeamIdId?: unknown; PrimaryAssignee?: IEmployeeLookup; PrimaryAssigneeId?: unknown; }
interface ITicketSlaStatusRow { Id?: unknown; TicketId?: ILookup; TicketIdId?: unknown; SlaStatus?: string; }
interface IEmployeeRow { Id?: unknown; Email?: unknown; Title?: unknown; FullName?: unknown; IsTssActive?: unknown; }
interface ITicketChannelRow { Id?: unknown; Title?: unknown; ChannelCode?: unknown; IsActive?: unknown; SortOrder?: unknown; }

export class SharePointTicketCatalogGateway
  extends ListRepository
  implements ITicketCatalogGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getDeviceSupportPeriods(projectId: number): Promise<readonly ITicketDeviceSupportPeriod[]> {
    this.requiredId(projectId, "Project");
    const rows = await this.getAllItems<{ Id: number; DeviceId?: ILookup; ProjectPOId?: { POCode?: string }; SupportStartAt?: string; SupportEndAt?: string; IsActive?: boolean }>(this.requiredList(ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE, "TSS_PROJECT_PO_DEVICES_LIST_TITLE"), {
      select: ["Id", "ProjectId/Id", "DeviceId/Id", "ProjectPOId/POCode", "SupportStartAt", "SupportEndAt", "IsActive"],
      expand: ["ProjectId", "DeviceId", "ProjectPOId"],
      filter: `ProjectId/Id eq ${projectId}`,
      top: 500,
    });
    return rows.filter(row => row.IsActive !== false).map(row => ({ id: this.requiredId(row.Id, "SupportPeriod"), deviceId: this.requiredLookupId(row.DeviceId, undefined, "SupportPeriod.Device"), poCode: row.ProjectPOId?.POCode, startAt: row.SupportStartAt, endAt: row.SupportEndAt }));
  }

  public async getTicketChannels(): Promise<readonly ITicketChannelOption[]> {
    const listTitle = this.requiredList(ENV_TSS_TICKET_CHANNELS_LIST_TITLE, "TSS_TICKET_CHANNELS_LIST_TITLE");
    const items = await this.getAllItems<ITicketChannelRow>(listTitle, {
      select: ["Id", "Title", "ChannelCode", "IsActive", "SortOrder"],
      filter: "IsActive eq 1",
      orderBy: [{ field: "SortOrder", ascending: true }, { field: "Title", ascending: true }],
      top: 200,
    });
    return items.map((item) => ({
      id: this.requiredId(item.Id, "TicketChannel"),
      code: this.requiredText(item.ChannelCode, "ChannelCode"),
      label: this.requiredText(item.Title, "Title"),
    }));
  }

  public async getCustomers(): Promise<readonly { id: number; code: string; name: string; email?: string; region?: string; isActive: boolean }[]> {
    const listTitle = this.requiredList(ENV_TSS_CUSTOMERS_LIST_TITLE, "TSS_CUSTOMERS_LIST_TITLE");
    const items = await this.getAllItems<ICustomerRow>(listTitle, {
      select: ["Id", "CustomerCode", "CustomerName", "CustomerEmail", "Region", "IsActive"],
      top: 200,
    });
    return items.map((item) => ({
      id: this.requiredId(item.Id, "Customer"),
      code: this.requiredText(item.CustomerCode, "CustomerCode"),
      name: this.requiredText(item.CustomerName, "CustomerName"),
      email: this.optionalText(item.CustomerEmail),
      region: this.optionalText(item.Region),
      isActive: item.IsActive === true,
    }));
  }

  public async createCustomer(customer: {
    code: string;
    name: string;
    email?: string;
    phone?: string;
    region?: string;
  }): Promise<{ id: number; code: string; name: string; email?: string; region?: string; isActive: boolean }> {
    const listTitle = this.requiredList(ENV_TSS_CUSTOMERS_LIST_TITLE, "TSS_CUSTOMERS_LIST_TITLE");
    const payload: Record<string, unknown> = {
      Title: customer.name.trim() || customer.code.trim(),
      CustomerCode: customer.code.trim().toUpperCase(),
      CustomerName: customer.name.trim(),
      CustomerEmail: customer.email?.trim() || "",
      CustomerPhone: customer.phone?.trim() || "",
      Region: customer.region || "Miền Bắc",
      IsActive: true,
    };
    const created = await this.addItem<ICustomerRow>(listTitle, payload);
    return {
      id: this.requiredId(created.Id, "Customer"),
      code: this.requiredText(created.CustomerCode || customer.code.trim().toUpperCase(), "CustomerCode"),
      name: this.requiredText(created.CustomerName || customer.name.trim(), "CustomerName"),
      email: this.optionalText(created.CustomerEmail || customer.email),
      region: this.optionalText(created.Region || customer.region),
      isActive: true,
    };
  }

  public async getRequesterEmailSuggestions(): Promise<readonly { email: string; displayName: string; customerCode?: string }[]> {
    const listTitle = this.requiredList(ENV_TSS_EMAIL_SUGGESTIONS_LIST_TITLE, "TSS_EMAIL_SUGGESTIONS_LIST_TITLE");
    const items = await this.getAllItems<IEmailSuggestionRow>(listTitle, {
      select: ["Id", "Email", "RequesterDisplayName", "CustomerCode", "LastUsedAt"],
      top: 200,
    });
    // Sorted client-side (not via $orderby) because LastUsedAt is not an
    // indexed column and SharePoint REST rejects $orderby on it with a
    // generic ArgumentException on some tenants.
    // A malformed row (e.g. saved before RequesterDisplayName existed) is
    // skipped rather than failing the whole catalog load — this is an
    // auxiliary autocomplete list, not critical ticket data.
    return items
      .slice()
      .sort((a, b) => this.emailSuggestionRecency(b) - this.emailSuggestionRecency(a))
      .reduce<{ email: string; displayName: string; customerCode?: string }[]>((suggestions, item) => {
        const email = this.optionalText(item.Email);
        if (!email) return suggestions;
        suggestions.push({
          email,
          displayName: this.optionalText(item.RequesterDisplayName) || email,
          customerCode: this.optionalText(item.CustomerCode),
        });
        return suggestions;
      }, []);
  }

  private emailSuggestionRecency(item: IEmailSuggestionRow): number {
    const parsed = typeof item.LastUsedAt === "string" ? Date.parse(item.LastUsedAt) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  public async saveRequesterEmailSuggestion(input: {
    email: string;
    displayName?: string;
    customerCode?: string;
  }): Promise<{ email: string; displayName: string; customerCode?: string }> {
    const listTitle = this.requiredList(ENV_TSS_EMAIL_SUGGESTIONS_LIST_TITLE, "TSS_EMAIL_SUGGESTIONS_LIST_TITLE");
    const normalizedEmail = input.email.trim().toLowerCase();
    const displayName = input.displayName?.trim() || normalizedEmail;
    const customerCode = input.customerCode?.trim().toUpperCase() || undefined;

    const existing = await this.findEmailSuggestionRow(listTitle, normalizedEmail);
    const body: Record<string, unknown> = {
      Title: normalizedEmail,
      Email: normalizedEmail,
      RequesterDisplayName: displayName,
      CustomerCode: customerCode || "",
      LastUsedAt: new Date().toISOString(),
      UsedCount: (this.toNumber(existing?.UsedCount) || 0) + 1,
    };

    if (existing?.Id) {
      await this.updateItem(listTitle, this.requiredId(existing.Id, "EmailSuggestion"), body);
      return { email: normalizedEmail, displayName, customerCode };
    }

    try {
      await this.addItem<IEmailSuggestionRow>(listTitle, body);
      return { email: normalizedEmail, displayName, customerCode };
    } catch (error) {
      // A second tab/device may have created the same Email after our read.
      const raceExisting = await this.findEmailSuggestionRow(listTitle, normalizedEmail);
      if (!raceExisting?.Id) throw error;
      await this.updateItem(listTitle, this.requiredId(raceExisting.Id, "EmailSuggestion"), body);
      return { email: normalizedEmail, displayName, customerCode };
    }
  }

  private async findEmailSuggestionRow(listTitle: string, normalizedEmail: string): Promise<IEmailSuggestionRow | undefined> {
    const escaped = normalizedEmail.replace(/'/g, "''");
    const rows = await this.getAllItems<IEmailSuggestionRow>(listTitle, {
      select: ["Id", "Email", "UsedCount"],
      filter: `Email eq '${escaped}'`,
      top: 1,
    });
    return rows[0];
  }

  public async getProjects(customerId: number): Promise<readonly { id: number; customerId: number; code: string; name: string; region?: string; serviceEndDate?: string; isActive: boolean }[]> {
    const listTitle = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const filter = customerId > 0 ? `CustomerIdId eq ${customerId} and IsActive eq 1` : "IsActive eq 1";
    const items = await this.getAllItems<IProjectRow>(listTitle, {
      select: ["Id", "CustomerId/Id", "ProjectCode", "ProjectName", "Region", "DeviceId/Id", "ServiceStartDate", "ServiceEndDate", "IsActive"],
      expand: ["CustomerId", "DeviceId"],
      filter,
      top: 200,
    });
    const now = Date.now();
    return items
      .filter((item) => {
        const state = getTicketProjectServiceWindowState(item.ServiceStartDate, item.ServiceEndDate, now);
        return state === "Active" || state === "Expired";
      })
      .map((item) => ({
        id: this.requiredId(item.Id, "Project"),
        customerId: this.requiredLookupId(item.CustomerId, item.CustomerIdId, "Project.CustomerId"),
        code: this.requiredText(item.ProjectCode, "ProjectCode"),
        name: this.requiredText(item.ProjectName, "ProjectName"),
        region: this.optionalText(item.Region),
        serviceEndDate: this.optionalText(item.ServiceEndDate),
        isActive: isTicketProjectServiceActive(item.ServiceStartDate, item.ServiceEndDate, now),
      }))
      .filter((item) => customerId <= 0 || item.customerId === customerId);
  }

  public async getDevices(projectId: number): Promise<readonly { id: number; projectId: number; code: string; name?: string; serialNumber: string; isActive: boolean; supportEndAt?: string }[]> {
    const devices: { id: number; projectId: number; code: string; name?: string; serialNumber: string; isActive: boolean; supportEndAt?: string }[] = [];
    let nextLink: string | undefined;
    do {
      const page = await this.getDevicePage(projectId, "", nextLink);
      devices.push(...page.items);
      nextLink = page.nextLink;
    } while (nextLink);
    return devices;
  }

  public async getDevicePage(
    projectId: number,
    keyword: string,
    nextLink?: string,
  ): Promise<{
    items: readonly { id: number; projectId: number; code: string; name?: string; serialNumber: string; isActive: boolean; supportEndAt?: string }[];
    nextLink?: string;
  }> {
    if (!Number.isInteger(projectId) || projectId <= 0) return { items: [] };

    const projectList = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const deviceList = this.requiredList(ENV_TSS_DEVICES_LIST_TITLE, "TSS_DEVICES_LIST_TITLE");
    const cacheKey = `ticket-project-device-ids:${projectId}`;
    let deviceIds = this.cache.get(cacheKey) as readonly number[] | undefined;
    if (!deviceIds) {
      const project = await this.getItemById<IProjectRow>(projectList, projectId, {
        select: ["Id", "DeviceId/Id", "IsActive"],
        expand: ["DeviceId"],
      });
      deviceIds = project && project.IsActive !== false
        ? getProjectDeviceIds(project.DeviceId, project.DeviceIdId)
        : [];
      this.cache.set(cacheKey, deviceIds);
    }

    const offset = Number(nextLink);
    let nextOffset = Number.isInteger(offset) && offset > 0 ? offset : 0;
    const normalizedKeyword = this.normalizeDeviceSearchText(keyword);
    const items: { id: number; projectId: number; code: string; name?: string; serialNumber: string; isActive: boolean; supportEndAt?: string }[] = [];
    const pageSize = 50;

    while (nextOffset < deviceIds.length && items.length < pageSize) {
      const requestedIds = deviceIds.slice(nextOffset, nextOffset + pageSize);
      nextOffset += requestedIds.length;
      const page = await this.getItems<IDeviceRow>(deviceList, {
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status", "SupportEndAt"],
        // Query only the selective Id predicate. Status matches well over the live
        // list-view threshold and is filtered from this bounded result below.
        filter: `(${requestedIds.map((id) => `Id eq ${id}`).join(" or ")})`,
        top: pageSize,
        orderBy: [{ field: "DeviceCode", ascending: true }],
      });

      page.items.forEach((device) => {
        if (items.length >= pageSize) return;
        if (!isOperatingSupportAssetStatus(device.Status)) return;
        const id = this.requiredId(device.Id, "Device");
        const code = this.requiredText(device.DeviceCode, "DeviceCode");
        const name = this.optionalText(device.DeviceName) || code;
        const serialNumber = this.optionalText(device.SerialNumberNormalized) || "";
        const searchableText = this.normalizeDeviceSearchText(`${code} ${name} ${serialNumber}`);
        if (normalizedKeyword && !searchableText.includes(normalizedKeyword)) return;
        items.push({ id, projectId, code, name, serialNumber, isActive: true, supportEndAt: this.optionalText(device.SupportEndAt) });
      });
    }

    return {
      items,
      nextLink: nextOffset < deviceIds.length ? String(nextOffset) : undefined,
    };
  }

  /** Bounded catalog read used only when an OutOfScope user may choose a Project. */
  public async getAllProjects(): Promise<readonly { id: number; customerId: number; code: string; name: string; region?: string; serviceEndDate?: string; isActive: boolean }[]> {
    const listTitle = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const page = await this.getItems<IProjectRow>(listTitle, {
      select: ["Id", "CustomerId/Id", "ProjectCode", "ProjectName", "Region", "ServiceStartDate", "ServiceEndDate", "IsActive"],
      expand: ["CustomerId"],
      filter: "IsActive eq 1",
      top: 200,
      orderBy: [{ field: "Id", ascending: false }],
    });
    const now = Date.now();
    return page.items
      .filter((item) => {
        const state = getTicketProjectServiceWindowState(item.ServiceStartDate, item.ServiceEndDate, now);
        return state === "Active" || state === "Expired";
      })
      .map((item) => ({
        id: this.requiredId(item.Id, "Project"),
        customerId: this.requiredLookupId(item.CustomerId, item.CustomerIdId, "Project.CustomerId"),
        code: this.requiredText(item.ProjectCode, "ProjectCode"),
        name: this.requiredText(item.ProjectName, "ProjectName"),
        region: this.optionalText(item.Region),
        serviceEndDate: this.optionalText(item.ServiceEndDate),
        isActive: isTicketProjectServiceActive(item.ServiceStartDate, item.ServiceEndDate, now),
      }));
  }

  public async searchDevicesBySerial(serialPrefix: string): Promise<readonly {
    id: number;
    code: string;
    name?: string;
    serialNumber: string;
    isActive: boolean;
    supportEndAt?: string;
  }[]> {
    const normalized = serialPrefix.trim().toUpperCase();
    if (normalized.length < 3) return [];
    const deviceList = this.requiredList(ENV_TSS_DEVICES_LIST_TITLE, "TSS_DEVICES_LIST_TITLE");
    const escaped = normalized.replace(/'/g, "''");
    let devices: readonly IDeviceRow[];
    try {
      const page = await this.getItems<IDeviceRow>(deviceList, {
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status", "SupportEndAt"],
        // SharePoint REST uses substringof (OData v3).  This deliberately searches
        // the complete normalized serial so users can find a device by characters
        // in the middle or at the end, not only by its prefix.
        filter: `substringof('${escaped}',SerialNumberNormalized)`,
        top: 20,
        orderBy: [{ field: "SerialNumberNormalized", ascending: true }],
      });
      // Suggestions are intentionally capped to one page.  Do not use
      // getAllItems here: following every nextLink would turn a type-ahead
      // lookup into an unbounded list scan.
      devices = page.items;
    } catch (error) {
      if (!this.isListViewThresholdError(error)) throw error;
      // Contains filters cannot use the SerialNumberNormalized index on some
      // large SharePoint lists. Degrade to a prefix range on that indexed
      // column; never download the entire Device list into the browser.
      console.warn("[TKT_SERIAL_SEARCH_THRESHOLD_FALLBACK]", {
        listTitle: deviceList,
        searchLength: normalized.length,
      });
      const upperBound = this.serialPrefixUpperBound(normalized).replace(/'/g, "''");
      const page = await this.getItems<IDeviceRow>(deviceList, {
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status", "SupportEndAt"],
        filter: `SerialNumberNormalized ge '${escaped}' and SerialNumberNormalized lt '${upperBound}'`,
        top: 20,
        orderBy: [{ field: "SerialNumberNormalized", ascending: true }],
      });
      devices = page.items;
    }
    return devices
      .filter((item) => this.optionalText(item.SerialNumberNormalized)?.toUpperCase().includes(normalized))
      .filter((item) => isOperatingSupportAssetStatus(item.Status))
      .map((item) => ({
        id: this.requiredId(item.Id, "Device"),
        code: this.requiredText(item.DeviceCode, "DeviceCode"),
        name: this.optionalText(item.DeviceName),
        serialNumber: this.requiredText(item.SerialNumberNormalized, "SerialNumberNormalized"),
        isActive: true,
        supportEndAt: this.optionalText(item.SupportEndAt),
      }))
      // Keep an exact serial at the top of the picker while still returning
      // contains matches for characters in the middle or at the end.
      .sort((left, right) => {
        const leftExact = left.serialNumber.toUpperCase() === normalized;
        const rightExact = right.serialNumber.toUpperCase() === normalized;
        return Number(rightExact) - Number(leftExact)
          || left.serialNumber.localeCompare(right.serialNumber);
      })
      .slice(0, 20);
  }

  private isListViewThresholdError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return /SPQueryThrottledException|list view threshold|2147024860|exceeds the list view threshold/i.test(message);
  }

  private serialPrefixUpperBound(prefix: string): string {
    for (let index = prefix.length - 1; index >= 0; index -= 1) {
      const code = prefix.charCodeAt(index);
      if (code < 0xffff) {
        return `${prefix.slice(0, index)}${String.fromCharCode(code + 1)}`;
      }
    }
    throw new Error("Không thể tạo khoảng tra cứu an toàn cho số sê-ri này.");
  }

  public async resolveDeviceBySerial(serialNumber: string): Promise<{
    id: number;
    projectId: number;
    customerId: number;
    code: string;
    name?: string;
    serialNumber: string;
    supportEndAt?: string;
    projects?: readonly {
      id: number;
      customerId: number;
      code: string;
      name?: string;
      serviceStartDate?: string;
      isActive?: boolean;
    }[];
  } | undefined> {
    const normalized = serialNumber.trim();
    if (!normalized) return undefined;
    const deviceList = this.requiredList(ENV_TSS_DEVICES_LIST_TITLE, "TSS_DEVICES_LIST_TITLE");
    const escaped = normalized.replace(/'/g, "''");
    let devices: IDeviceRow[];
    try {
      devices = await this.getAllItems<IDeviceRow>(deviceList, {
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status", "SupportEndAt"],
        // Keep the server filter to the selective indexed serial only. Combining it
        // with Status can still be throttled on large lists; status is checked below.
        filter: `SerialNumberNormalized eq '${escaped}'`,
        top: 2,
      });
    } catch (error) {
      console.error("[TKT_SERIAL_LOOKUP_DEVICE_QUERY_FAILED]", {
        listTitle: deviceList,
        filterOrder: ["SerialNumberNormalized"],
        error,
      });
      throw error;
    }
    const operatingDevices = devices.filter((item) => isOperatingSupportAssetStatus(item.Status));
    if (operatingDevices.length > 1) throw new Error(`Multiple active devices use serial number '${normalized}'.`);
    const device = operatingDevices[0];
    if (!device) {
      // An out-of-scope Ticket persists the SN even when MDM has no Device
      // row.  Once an authorized correction adds all three lookup references
      // to that Ticket, use the indexed Ticket serial as a conservative
      // recovery path; never invent a Device ID or a master-data snapshot.
      return devices.length === 0
        ? this.resolveDeviceFromTicketHistory(normalized, escaped)
        : undefined;
    }

    const deviceId = this.requiredId(device.Id, "Device");
    const projectList = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const now = new Date();
    const relationProjects = await this.getProjectsByDeviceRelation(deviceId, projectList);
    const usesRelation = relationProjects.length > 0;
    const projects = usesRelation
      ? relationProjects
      : await this.getLegacyProjectsByDevice(deviceId, projectList, now);
    const eligibleProjects = projects
      .sort((left, right) =>
        Number(usesRelation ? right.IsActive !== false : isTicketProjectServiceActive(right.ServiceStartDate, right.ServiceEndDate, now))
        - Number(usesRelation ? left.IsActive !== false : isTicketProjectServiceActive(left.ServiceStartDate, left.ServiceEndDate, now))
        || this.serviceStartTimestamp(right.ServiceStartDate) - this.serviceStartTimestamp(left.ServiceStartDate)
        || this.requiredId(right.Id, "Project") - this.requiredId(left.Id, "Project"),
      );
    const matchedProject = eligibleProjects[0];
    if (!matchedProject) {
      return undefined;
    }
    if (eligibleProjects.length > 1) {
      console.warn("[TKT_SERIAL_LOOKUP_MULTIPLE_PROJECTS]", {
        serialNumber: normalized,
        deviceId,
        selectedProjectId: this.requiredId(matchedProject.Id, "Project"),
        candidateProjectIds: eligibleProjects.map((project) => this.requiredId(project.Id, "Project")),
        selectionRule: "latest-service-start-then-highest-id",
      });
    }

    return {
      id: deviceId,
      projectId: this.requiredId(matchedProject.Id, "Project"),
      customerId: this.requiredLookupId(matchedProject.CustomerId, matchedProject.CustomerIdId, "Project.CustomerId"),
      code: this.requiredText(device.DeviceCode, "DeviceCode"),
      name: this.optionalText(device.DeviceName),
      serialNumber: this.requiredText(device.SerialNumberNormalized, "SerialNumberNormalized"),
      supportEndAt: this.optionalText(device.SupportEndAt),
      projects: eligibleProjects.map((project) => ({
        id: this.requiredId(project.Id, "Project"),
        customerId: this.requiredLookupId(project.CustomerId, project.CustomerIdId, "Project.CustomerId"),
        code: this.requiredText(project.ProjectCode, "ProjectCode"),
        name: this.optionalText(project.ProjectName),
        serviceStartDate: this.optionalText(project.ServiceStartDate),
        serviceEndDate: this.optionalText(project.ServiceEndDate),
        isActive: usesRelation
          ? project.IsActive !== false
          : isTicketProjectServiceActive(project.ServiceStartDate, project.ServiceEndDate, now),
      })),
    };
  }

  private async getProjectsByDeviceRelation(deviceId: number, projectList: string): Promise<IProjectRow[]> {
    const relationList = this.requiredList(ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE || "TSS_ProjectPODevices", "TSS_PROJECT_PO_DEVICES_LIST_TITLE");
    const relations = await this.getAllItems<IProjectDeviceRelationRow>(relationList, {
      select: ["Id", "ProjectId/Id", "DeviceId/Id", "IsActive"],
      expand: ["ProjectId", "DeviceId"],
      filter: `DeviceId/Id eq ${deviceId}`,
      top: 200,
    });
    const projectIds = Array.from(new Set(relations
      .filter((relation) => relation.IsActive !== false)
      .map((relation) => this.requiredLookupId(relation.ProjectId, undefined, "ProjectPODevice.Project"))));
    if (!projectIds.length) return [];
    const projects = await this.getAllItems<IProjectRow>(projectList, {
      select: ["Id", "ProjectCode", "ProjectName", "CustomerId/Id", "ServiceStartDate", "ServiceEndDate", "IsActive"],
      expand: ["CustomerId"],
      filter: `(${projectIds.map((projectId) => `Id eq ${projectId}`).join(" or ")})`,
      top: Math.min(projectIds.length, 200),
    });
    const expectedIds = new Set(projectIds);
    return projects.filter((project) => project.IsActive !== false && expectedIds.has(this.requiredId(project.Id, "Project")));
  }

  private async getLegacyProjectsByDevice(deviceId: number, projectList: string, now: Date): Promise<IProjectRow[]> {
    let projects: IProjectRow[];
    try {
      projects = await this.getAllItems<IProjectRow>(projectList, {
        select: ["Id", "ProjectCode", "ProjectName", "CustomerId/Id", "DeviceId/Id", "ServiceStartDate", "ServiceEndDate", "IsActive"],
        expand: ["CustomerId", "DeviceId"],
        // DeviceId is a non-indexed LookupMulti column on the live list. Filtering it
        // directly causes SPQueryThrottledException. ServiceStartDate is indexed, so
        // bound the server query with it and match device lookup IDs in the adapter.
        filter: `IsActive eq 1 and ServiceStartDate le datetime'${now.toISOString()}'`,
        top: 200,
        orderBy: [{ field: "ServiceStartDate", ascending: false }],
      });
    } catch (error) {
      console.error("[TKT_SERIAL_LOOKUP_PROJECT_QUERY_FAILED]", {
        listTitle: projectList,
        filterOrder: ["ServiceStartDate"],
        error,
      });
      throw error;
    }
    return projects.filter((project) => {
      const state = getTicketProjectServiceWindowState(project.ServiceStartDate, project.ServiceEndDate, now);
      return (state === "Active" || state === "Expired")
        && getProjectDeviceIds(project.DeviceId, project.DeviceIdId).includes(deviceId);
    });
  }

  private async resolveDeviceFromTicketHistory(
    normalizedSerial: string,
    escapedSerial: string,
  ): Promise<{
    id: number;
    projectId: number;
    customerId: number;
    code: string;
    name?: string;
    serialNumber: string;
    projects?: readonly {
      id: number;
      customerId: number;
      code: string;
      name?: string;
      serviceStartDate?: string;
      isActive?: boolean;
    }[];
  } | undefined> {
    const ticketList = this.requiredList(ENV_TSS_TICKETS_LIST_TITLE, "TSS_TICKETS_LIST_TITLE");
    const query = {
      select: [
        "Id",
        "SerialNumber",
        "ScopeResolutionState",
        "CustomerId/Id",
        "ProjectId/Id",
        "DeviceId/Id",
        "CustomerCode",
        "ProjectCode",
        "DeviceCode",
        "Created",
      ],
      expand: ["CustomerId", "ProjectId", "DeviceId"],
      filter: `SerialNumber eq '${escapedSerial}'`,
      top: 20,
      orderBy: [{ field: "Created", ascending: false }],
    };
    const result = await this.getItems<ITicketSerialHistoryRow>(ticketList, query);
    const row = result.items.find((item) => {
      const scopeResolutionState = this.optionalText(item.ScopeResolutionState);
      const hasCanonicalScope = this.lookupId(item.CustomerId, item.CustomerIdId) !== undefined
        && this.lookupId(item.ProjectId, item.ProjectIdId) !== undefined
        && this.lookupId(item.DeviceId, item.DeviceIdId) !== undefined
        && this.optionalText(item.DeviceCode) !== undefined;
      // An OutOfScope Ticket may be supplemented later with canonical
      // lookups. Its SLA state intentionally remains OutOfScope, but the
      // persisted serial must still be reusable for future lookups. Rows that
      // are still incomplete (or awaiting Project selection) are ignored.
      if (!hasCanonicalScope || !scopeResolutionState || scopeResolutionState === "NeedsReview") return false;
      return true;
    });
    if (!row) return undefined;

    const customerId = this.requiredLookupId(row.CustomerId, row.CustomerIdId, "Ticket.CustomerId");
    const projectId = this.requiredLookupId(row.ProjectId, row.ProjectIdId, "Ticket.ProjectId");
    const deviceId = this.requiredLookupId(row.DeviceId, row.DeviceIdId, "Ticket.DeviceId");
    const code = this.requiredText(row.DeviceCode, "Ticket.DeviceCode");
    const serialNumber = this.optionalText(row.SerialNumber) || normalizedSerial;
    const projectCode = this.optionalText(row.ProjectCode) || String(projectId);
    return {
      id: deviceId,
      projectId,
      customerId,
      code,
      name: code,
      serialNumber,
      projects: [{
        id: projectId,
        customerId,
        code: projectCode,
        name: projectCode,
      }],
    };
  }

  private normalizeDeviceSearchText(value: string): string {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .trim();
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
    roleInTeam?: string;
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
    return memberItems.flatMap((item) => {
      const memberEmail = this.requiredText(item.EmployeeId?.EMail, "TeamMember.EmployeeId.Email").toLowerCase();
      const memberTeamId = this.requiredId(this.lookupId(item.TeamId, item.TeamIdId), "TeamMember.TeamId");
      const employee = employeesByEmail.get(memberEmail);
      if (!employee || employee.IsTssActive !== true) return [];
      const assignedTickets = ticketItems.filter((ticket) =>
        ticket.Status !== "Closed" && ticket.Status !== "Cancelled" && ticket.PrimaryAssignee?.EMail?.toLowerCase() === memberEmail,
      );
      return [{
        userId: memberEmail,
        userName: this.requiredText(employee.Title || employee.FullName || item.EmployeeId?.Title, "TSS_Employees.Title"),
        userEmail: memberEmail,
        roleInTeam: this.optionalText(item.MemberRole),
        activeTicketCount: assignedTickets.length,
        waitingTicketCount: assignedTickets.filter((ticket) => ticket.Status === "Waiting").length,
        slaRiskCount: assignedTickets.filter((ticket) => {
          const ticketId = this.requiredId(ticket.Id, "Ticket");
          return slaByTicket.get(ticketId) === "At Risk" || slaByTicket.get(ticketId) === "Breached";
        }).length,
        totalOpenTickets: assignedTickets.length,
        teamId: memberTeamId,
        isActive: true,
      }];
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

  private serviceStartTimestamp(value: unknown): number {
    const timestamp = value instanceof Date
      ? value.getTime()
      : typeof value === "string"
        ? Date.parse(value)
        : Number.NaN;
    return Number.isFinite(timestamp) ? timestamp : 0;
  }
}
