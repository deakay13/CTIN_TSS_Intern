import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type {
  IFrmScopeCatalogPort,
  ISampleTicketOption,
} from "../contracts/IFrmScopeCatalogPort";
import type { FormScopeType, FormTemplateAction } from "../models/formTemplate";
import { equalsText } from "./queries/frmQueries";

type SharePointItem = Record<string, unknown>;

export default class SharePointFrmScopeCatalogPort
extends ListRepository
implements IFrmScopeCatalogPort {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async isActiveScopeKey(
    scopeType: FormScopeType,
    valueKey: string,
  ): Promise<boolean> {
    const normalized = valueKey.trim();
    if (scopeType === "Default") return !normalized;
    if (!normalized) return false;
    switch (scopeType) {
      case "Customer":
        return this.existsActive(
          ENV_TSS_CUSTOMERS_LIST_TITLE,
          "CustomerCode",
          normalized,
          "IsActive",
        );
      case "Project":
        return this.existsActiveProject(normalized);
      case "Severity":
        return this.existsActive(
          ENV_TSS_SEVERITY_LIST_TITLE,
          "SeverityCode",
          normalized,
        );
      case "Status":
        return this.isLiveChoiceValue(ENV_TSS_TICKETS_LIST_TITLE, "Status", normalized);
      case "TicketType":
        return this.isLiveChoiceValue(ENV_TSS_TICKETS_LIST_TITLE, "TicketType", normalized);
      default:
        return false;
    }
  }

  public async listScopeOptions(
    scopeType: FormScopeType,
  ): Promise<readonly { key: string; text: string }[]> {
    if (scopeType === "Default") return [];
    switch (scopeType) {
      case "Customer": {
        const result = await this.getItems<SharePointItem>(ENV_TSS_CUSTOMERS_LIST_TITLE, {
          select: ["Id", "CustomerCode", "CustomerName", "IsActive"],
          filter: "IsActive eq 1",
          top: 100,
        });
        return result.items
          .filter((item) => typeof item.CustomerCode === "string" && String(item.CustomerCode).trim())
          .map((item) => {
            const key = String(item.CustomerCode).trim();
            const label = typeof item.CustomerName === "string" ? item.CustomerName.trim() : "";
            return { key, text: label ? `${key} - ${label}` : key };
          });
      }
      case "Project": {
        const result = await this.getItems<SharePointItem>(ENV_TSS_PROJECTS_LIST_TITLE, {
          select: ["Id", "ProjectCode", "ProjectName", "ServiceStartDate", "ServiceEndDate"],
          top: 100,
        });
        const now = Date.now();
        return result.items
          .filter((item) =>
            typeof item.ProjectCode === "string" &&
            String(item.ProjectCode).trim() &&
            this.inRange(item.ServiceStartDate, item.ServiceEndDate, now),
          )
          .map((item) => {
            const key = String(item.ProjectCode).trim();
            const label = typeof item.ProjectName === "string" ? item.ProjectName.trim() : "";
            return { key, text: label ? `${key} - ${label}` : key };
          });
      }
      case "Severity": {
        const result = await this.getItems<SharePointItem>(ENV_TSS_SEVERITY_LIST_TITLE, {
          select: ["Id", "SeverityCode", "Level"],
          top: 100,
        });
        return result.items
          .filter((item) => typeof item.SeverityCode === "string" && String(item.SeverityCode).trim())
          .map((item) => {
            const key = String(item.SeverityCode).trim();
            const level = typeof item.Level === "string" ? item.Level.trim() : "";
            return { key, text: level ? `${key} - ${level}` : key };
          });
      }
      case "Status":
      case "TicketType": {
        const choices = await this.getFieldChoices(ENV_TSS_TICKETS_LIST_TITLE, scopeType);
        return choices.map((choice) => ({ key: choice, text: choice }));
      }
      default:
        return [];
    }
  }

  public async listSampleTickets(): Promise<readonly ISampleTicketOption[]> {
    const result = await this.getItems<SharePointItem>(ENV_TSS_TICKETS_LIST_TITLE, {
      select: [
        "Id",
        "TicketCode",
        "Subject",
        "ProjectCode",
        "CustomerCode",
        "TicketType",
        "SeverityId/SeverityCode",
        "Status",
      ],
      expand: ["SeverityId"],
      top: 50,
    });
    return result.items.map((item) => {
      const ticketCode = String(item.TicketCode || `TKT-${item.Id}`);
      const subject = item.Subject ? String(item.Subject) : "Ticket";
      const severity = item.SeverityId as SharePointItem | undefined;
      const context = {
        action: "Update" as FormTemplateAction,
        projectKey: item.ProjectCode ? String(item.ProjectCode) : undefined,
        customerKey: item.CustomerCode ? String(item.CustomerCode) : undefined,
        ticketTypeKey: item.TicketType ? String(item.TicketType) : undefined,
        severityCode: severity?.SeverityCode ? String(severity.SeverityCode) : undefined,
        statusKey: item.Status ? String(item.Status) : undefined,
      };
      return {
        ticketCode,
        title: `${ticketCode} | ${subject}`,
        context,
      };
    });
  }

  private async isLiveChoiceValue(
    listTitle: string,
    fieldName: string,
    valueKey: string,
  ): Promise<boolean> {
    const choices = await this.getFieldChoices(listTitle, fieldName);
    return choices.some((choice) => choice.trim().toLowerCase() === valueKey.trim().toLowerCase());
  }

  private async listCatalogOptions(
    listTitle: string,
    keyField: string,
    labelField: string,
  ): Promise<readonly { key: string; text: string }[]> {
    const result = await this.getItems<SharePointItem>(listTitle, {
      select: ["Id", keyField, labelField],
      top: 100,
    });
    return result.items
      .filter((item) => typeof item[keyField] === "string" && String(item[keyField]).trim())
      .map((item) => {
        const key = String(item[keyField]).trim();
        const rawLabel = item[labelField];
        const label = typeof rawLabel === "string" ? rawLabel.trim() : "";
        return { key, text: label ? `${key} - ${label}` : key };
      });
  }

  private async existsActive(
    listTitle: string,
    keyField: string,
    valueKey: string,
    activeField?: string,
  ): Promise<boolean> {
    const result = await this.getItems<SharePointItem>(
      listTitle,
      {
        select: ["Id", ...(activeField ? [activeField] : [])],
        filter: equalsText(keyField, valueKey),
        top: 1,
      },
    );
    const item = result.items[0];
    if (!item) return false;
    if (!activeField) return true;
    const value = item[activeField];
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
      return ["Inactive", "Closed", "Archived", "Disabled"].indexOf(value) < 0;
    }
    return false;
  }

  private async existsActiveProject(projectCode: string): Promise<boolean> {
    const result = await this.getItems<SharePointItem>(
      ENV_TSS_PROJECTS_LIST_TITLE,
      {
        select: ["Id", "ProjectCode", "ServiceStartDate", "ServiceEndDate"],
        filter: equalsText("ProjectCode", projectCode),
        top: 1,
      },
    );
    const item = result.items[0];
    if (!item) return false;
    return this.inRange(item.ServiceStartDate, item.ServiceEndDate, Date.now());
  }

  private inRange(start: unknown, end: unknown, now: Date | number = new Date()): boolean {
    if (!start || !end) return false;
    const startStr = typeof start === "string" ? start.slice(0, 10) : (start instanceof Date ? start.toISOString().slice(0, 10) : "");
    const endStr = typeof end === "string" ? end.slice(0, 10) : (end instanceof Date ? end.toISOString().slice(0, 10) : "");
    const nowDate = typeof now === "number" ? new Date(now) : now;
    const todayStr = Number.isNaN(nowDate.getTime()) ? "" : nowDate.toISOString().slice(0, 10);
    if (!startStr || !endStr || !todayStr) return false;
    return startStr <= todayStr && todayStr <= endStr;
  }
}

