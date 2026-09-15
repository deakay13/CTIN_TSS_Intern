import type ListRepository from "@core/repositories/ListRepository";
import type { ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import type { ISupportProject } from "../models/ISupportProject";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";
import { SupportProjectLookupHelper } from "../helpers/SupportProjectLookupHelper";
import { ENV_TSS_PROJECTS_LIST_TITLE } from "@config/EnvConfig";
import { SupportProjectDiagnosticLogger } from "./SupportProjectDiagnosticLogger";

export type SupportProjectConditionalUpdate = (
  listTitle: string,
  id: number,
  payload: Record<string, any>,
  etag: string,
) => Promise<void>;

export class SupportProjectCommandRepository {
  public constructor(
    private readonly repo: ListRepository,
    private readonly conditionalUpdate: SupportProjectConditionalUpdate,
  ) {}

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  private async preparePayload(draft: ISupportProjectDraft): Promise<Record<string, any>> {
    const payload: Record<string, any> = {
      Title: draft.code || draft.projectName,
      ProjectCode: draft.code,
      ProjectName: draft.projectName || draft.code,
      ServiceStartDate: draft.customerServiceStartAt?.toISOString(),
      ServiceEndDate: draft.customerServiceEndAt?.toISOString(),
      CustomerWarning: draft.customerWarning || "",
      SlaDefinitionIdId: draft.slaDefinitionId || null,
      IsActive: (draft.administrativeIsActive ?? draft.isActive) !== false,
    };

    const sharePointRegion = SupportProjectMapper.formatRegionForSharePoint(draft.owningRegion);
    if (sharePointRegion) payload.Region = sharePointRegion;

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
      payload.DeviceIdId = {
        results: deviceIds
          .map((deviceId) => Number(deviceId))
          .filter((deviceId) => Number.isInteger(deviceId) && deviceId > 0),
      };
    } else if (Array.isArray(draft.deviceIds)) {
      payload.DeviceIdId = { results: [] };
    }

    const poReference = draft.poId || draft.poCode;
    if (poReference) {
      const resolvedPoId = await SupportProjectLookupHelper.resolvePoId(this.repo, String(poReference));
      if (resolvedPoId) payload.POIdId = resolvedPoId;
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
    if (!draft.etag?.trim()) {
      throw new Error("Dữ liệu Dự án chưa có phiên bản cập nhật. Vui lòng tải lại danh sách và thử lại.");
    }
    const payload = await this.preparePayload(draft);
    await this.conditionalUpdate(this.getConfiguredListTitle(), id, payload, draft.etag.trim());
    const readBackRaw = await this.repo.getItemById(this.getConfiguredListTitle(), id);
    const fullProjectionRaw = await SupportProjectDiagnosticLogger.logUpdateDiagnostics(
      this.repo,
      id,
      draft,
      payload,
      readBackRaw,
    );
    const resultRaw = fullProjectionRaw || readBackRaw;
    return resultRaw ? SupportProjectMapper.mapProject(resultRaw) : { id, ...draft };
  }
}
