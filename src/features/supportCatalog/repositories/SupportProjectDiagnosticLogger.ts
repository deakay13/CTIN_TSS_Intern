import type ListRepository from "@core/repositories/ListRepository";
import type { ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";
import { ENV_TSS_PROJECTS_LIST_TITLE } from "@config/EnvConfig";

export const PROJECT_TABLE_SELECT = [
  "Id",
  "Title",
  "ProjectCode",
  "ProjectName",
  "ServiceStartDate",
  "ServiceEndDate",
  "SupStartDate",
  "SupEndDate",
  "CustomerWarning",
  "VendorWarning",
  "CustomerId/Id",
  "CustomerId/CustomerName",
  "CustomerId/CustomerCode",
  "DeviceId/Id",
  "DeviceId/Title",
  "DeviceId/AssetCode",
  "DeviceId/DeviceName",
  "DeviceId/PartNumber",
  "DeviceId/SerialNumberNormalized",
  "DeviceId/SerialNumber",
  "POId/Id",
  "POId/Title",
  "POId/POCode",
  "VendorId/VendorID",
  "SlaDefinitionId/Id",
  "SlaDefinitionId/Title",
  "SlaDefinitionId/SlaCode",
];

const DIAGNOSTIC_FIELDS = [
  "code",
  "projectName",
  "customerName",
  "customerServiceStartAt",
  "customerServiceEndAt",
  "vendorServiceStartAt",
  "vendorServiceEndAt",
  "customerWarning",
  "vendorWarning",
  "slaDefinitionId",
] as const;

const PAYLOAD_FIELD_BY_PROJECT_FIELD: Record<string, string> = {
  code: "ProjectCode",
  projectName: "ProjectName",
  customerName: "CustomerIdId",
  customerServiceStartAt: "ServiceStartDate",
  customerServiceEndAt: "ServiceEndDate",
  vendorServiceStartAt: "SupStartDate",
  vendorServiceEndAt: "SupEndDate",
  customerWarning: "CustomerWarning",
  vendorWarning: "VendorWarning",
  slaDefinitionId: "SlaDefinitionIdId",
};

export class SupportProjectDiagnosticLogger {
  public static toDiagnosticValue(value: any): any {
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map((item) => this.toDiagnosticValue(item));
    if (value && typeof value === "object") {
      const normalized: Record<string, any> = {};
      Object.keys(value).forEach((key) => {
        normalized[key] = this.toDiagnosticValue(value[key]);
      });
      return normalized;
    }
    return value;
  }

  public static hasDiagnosticDifference(left: any, right: any): boolean {
    return JSON.stringify(this.toDiagnosticValue(left)) !== JSON.stringify(this.toDiagnosticValue(right));
  }

  public static async logUpdateDiagnostics(
    repo: ListRepository,
    id: number,
    draft: ISupportProjectDraft,
    payload: Record<string, any>,
    readBackRaw: any,
  ): Promise<any | undefined> {
    try {
      const listTitle = ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects";
      const fullProjectionRaw = await repo.getItemById<any>(
        listTitle,
        id,
        {
          select: PROJECT_TABLE_SELECT,
          expand: ["CustomerId", "DeviceId", "POId", "VendorId", "SlaDefinitionId"],
        },
      );
      const readBackMapped = readBackRaw
        ? SupportProjectMapper.mapProject(readBackRaw)
        : undefined;
      const tableRow = fullProjectionRaw
        ? SupportProjectMapper.mapProject(fullProjectionRaw)
        : undefined;
      const mismatches = tableRow
        ? DIAGNOSTIC_FIELDS
          .filter((field) => this.hasDiagnosticDifference(readBackMapped?.[field], tableRow[field]))
          .map((field) => ({
            field,
            formValue: this.toDiagnosticValue(draft[field as keyof ISupportProjectDraft]),
            payloadValue: this.toDiagnosticValue(payload[PAYLOAD_FIELD_BY_PROJECT_FIELD[field]]),
            readBackValue: this.toDiagnosticValue(readBackMapped?.[field]),
            tableValue: this.toDiagnosticValue(tableRow[field]),
          }))
        : [];

      const diagnostics = {
        projectId: id,
        formDraft: this.toDiagnosticValue(draft),
        sharePointPayload: this.toDiagnosticValue(payload),
        readBackRaw: this.toDiagnosticValue(readBackRaw),
        readBackMapped: this.toDiagnosticValue(readBackMapped),
        fullProjectionRaw: this.toDiagnosticValue(fullProjectionRaw),
        tableRow: this.toDiagnosticValue(tableRow),
        mismatches,
      };

      console.info("[SupportProjectUpdateDiagnostics]", JSON.stringify(diagnostics, null, 2));
      return fullProjectionRaw;
    } catch (error) {
      console.warn("[SupportProjectUpdateDiagnostics] Failed to capture full projection", error);
      return undefined;
    }
  }
}
