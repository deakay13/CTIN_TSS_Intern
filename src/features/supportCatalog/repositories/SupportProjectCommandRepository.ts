import type ListRepository from "@core/repositories/ListRepository";
import type { ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import type { ISupportProject } from "../models/ISupportProject";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";
import { SupportProjectLookupHelper } from "../helpers/SupportProjectLookupHelper";
import { ENV_TSS_PROJECTS_LIST_TITLE } from "@config/EnvConfig";

const PROJECT_TABLE_SELECT = [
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

export class SupportProjectCommandRepository {
  public constructor(private readonly repo: ListRepository) {}

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  private toDiagnosticValue(value: any): any {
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

  private hasDiagnosticDifference(left: any, right: any): boolean {
    return JSON.stringify(this.toDiagnosticValue(left)) !== JSON.stringify(this.toDiagnosticValue(right));
  }

  private async logUpdateDiagnostics(
    id: number,
    draft: ISupportProjectDraft,
    payload: Record<string, any>,
    readBackRaw: any,
  ): Promise<any | undefined> {
    try {
      const fullProjectionRaw = await this.repo.getItemById<any>(
        this.getConfiguredListTitle(),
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

  private async preparePayload(draft: ISupportProjectDraft): Promise<Record<string, any>> {
    const payload: Record<string, any> = {
      Title: draft.code || draft.projectName,
      ProjectCode: draft.code,
      ProjectName: draft.projectName || draft.code,
      ServiceStartDate: draft.customerServiceStartAt?.toISOString(),
      ServiceEndDate: draft.customerServiceEndAt?.toISOString(),
      SupStartDate: draft.vendorServiceStartAt?.toISOString(),
      SupEndDate: draft.vendorServiceEndAt?.toISOString(),
      CustomerWarning: draft.customerWarning || "",
      VendorWarning: draft.vendorWarning || "",
      SlaDefinitionIdId: draft.slaDefinitionId || null,
    };

    const customerId = await SupportProjectLookupHelper.resolveCustomerId(this.repo, draft.customerName);
    if (customerId) {
      payload.CustomerIdId = customerId;
    } else if (draft.customerName) {
      throw new Error(`Khách hàng "${draft.customerName}" chưa có trên danh sách TSS_Customers của SharePoint.`);
    }

    let deviceIds = Array.isArray(draft.deviceIds) && draft.deviceIds.length > 0
      ? draft.deviceIds
      : draft.deviceId ? [draft.deviceId] : [];
    if (deviceIds.length === 0 && (draft.deviceSerialNumber || draft.deviceName)) {
      const resolvedDeviceId = await SupportProjectLookupHelper.resolveDeviceId(
        this.repo,
        draft.deviceSerialNumber || draft.deviceName || "",
      );
      if (resolvedDeviceId) deviceIds = [resolvedDeviceId];
    }
    if (deviceIds.length > 0) {
      // TSS_Projects.DeviceId is a LookupMulti field. SharePoint expects the
      // collection payload rather than a scalar lookup id.
      payload.DeviceIdId = { results: deviceIds.map((deviceId) => Number(deviceId)).filter((deviceId) => Number.isInteger(deviceId) && deviceId > 0) };
    } else if (Array.isArray(draft.deviceIds)) {
      payload.DeviceIdId = { results: [] };
    }
    
    if (draft.poId) {
      const resolvedPoId = await SupportProjectLookupHelper.resolvePoId(this.repo, String(draft.poId));
      if (resolvedPoId) {
        payload.POIdId = resolvedPoId;
      }
    }

    if (draft.vendorId) {
      const resolvedVendorId = await SupportProjectLookupHelper.resolveVendorId(this.repo, String(draft.vendorId));
      if (resolvedVendorId) {
        payload.VendorIdId = resolvedVendorId;
      }
    }

    return payload;
  }

  public async create(draft: ISupportProjectDraft): Promise<ISupportProject> {
    const payload = await this.preparePayload(draft);
    const created = await this.repo.addItem<any>(this.getConfiguredListTitle(), payload);
    const fullProject = await this.repo.getItemById(this.getConfiguredListTitle(), created.Id);
    return fullProject ? SupportProjectMapper.mapProject(fullProject) : SupportProjectMapper.mapProject(created);
  }

  public async update(id: number, draft: ISupportProjectDraft): Promise<ISupportProject> {
    const payload = await this.preparePayload(draft);
    await this.repo.updateItem(this.getConfiguredListTitle(), id, payload);
    const readBackRaw = await this.repo.getItemById(this.getConfiguredListTitle(), id);
    const fullProjectionRaw = await this.logUpdateDiagnostics(id, draft, payload, readBackRaw);
    const resultRaw = fullProjectionRaw || readBackRaw;
    return resultRaw ? SupportProjectMapper.mapProject(resultRaw) : { id, ...draft };
  }
}
