import { readDeviceSupportPeriods, latestDeviceSupportPeriod } from "@features/supportCore/helpers/deviceSupportPeriods";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_DEVICES_LIST_TITLE, ENV_TSS_PROJECTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IDeviceOptionPage } from "../models/ISupportCatalogManagement";
import type { IAsset } from "../models/IAsset";
import type { ISupportProject } from "../models/ISupportProject";
import { AssetMapper } from "../helpers/AssetMapper";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";
import DeviceLookupRepository from "./DeviceLookupRepository";

interface IProjectDeviceContext {
  readonly deviceIds: number[];
  readonly projectCode?: string;
  readonly projectName?: string;
}

const PROJECT_DEVICE_BATCH_SIZE = 50;
const PROJECT_DEVICE_MAX_CONCURRENCY = 4;

const PROJECT_ASSET_SELECT = [
  "Id",
  "DeviceCode",
  "DeviceName",
  "SerialNumberNormalized",
  "VendorId/Id",
  "VendorId/VendorName",
  "VendorId/VendorID",
  "VendorId/Title",
  "PartNumber",
  "InstallationLocation",
  "Status",
];

export default class ProjectDeviceLookupRepository extends DeviceLookupRepository {
  private deviceDataRevision = 0;

  public constructor(context: WebPartContext) {
    super(context);
  }

  public clearCache(): void {
    this.deviceDataRevision = (this.deviceDataRevision || 0) + 1;
    super.clearCache();
  }

  public async getProjectDeviceOptions(
    projectId: number,
    keyword: string,
    nextLink?: string,
  ): Promise<IDeviceOptionPage> {
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return { options: [] };
    }

    const projectListTitle = ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects";
    const deviceListTitle = ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices";
    let stage = "linked_device_ids";
    let requestedDeviceIds: number[] = [];

    try {
      const { deviceIds } = await this.getProjectDeviceContext(projectListTitle, projectId);

      const normalizedKeyword = this.normalizeSearchText(keyword);
      const offset = Number(nextLink);
      let nextOffset = Number.isInteger(offset) && offset > 0 ? offset : 0;
      const options: IDeviceOptionPage["options"] = [];
      const pageSize = PROJECT_DEVICE_BATCH_SIZE;

      // The project can have thousands of lookup values. Fetch each matching
      // device-detail page separately instead of expanding every lookup at once.
      while (nextOffset < deviceIds.length && options.length < pageSize) {
        requestedDeviceIds = deviceIds.slice(nextOffset, nextOffset + pageSize);
        nextOffset += requestedDeviceIds.length;
        stage = "device_details";
        const page = await this.getItems<any>(deviceListTitle, {
          select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"],
          filter: `(${requestedDeviceIds.map((id) => `Id eq ${id}`).join(" or ")})`,
          top: pageSize,
          orderBy: [{ field: "DeviceCode", ascending: true }],
        });

        page.items.forEach((item) => {
          if (options.length >= pageSize) return;
          const code = String(item.DeviceCode || item.Title || "").trim();
          const name = String(item.DeviceName || item.Title || "").trim();
          const serial = String(item.SerialNumberNormalized || "").trim();
          if (!code && !name) return;

          const label = code && name && code !== name ? `${code} - ${name}` : code || name;
          const searchableText = this.normalizeSearchText(`${label} ${serial}`);
          if (normalizedKeyword && !searchableText.includes(normalizedKeyword)) return;

          options.push({
            value: String(item.Id),
            label,
            subtitle: serial ? `SN: ${serial}` : undefined,
            serial: serial || undefined,
          });
        });
      }

      return {
        options,
        nextLink: nextOffset < deviceIds.length ? String(nextOffset) : undefined,
      };
    } catch (error) {
      this.logSharePointQueryFailure("TSS_PROJECT_DEVICE_OPTIONS_LOAD_FAILED", {
        projectId,
        projectListTitle,
        deviceListTitle,
        stage,
        hasKeyword: Boolean(keyword.trim()),
        requestedDeviceCount: requestedDeviceIds.length,
      }, error);
      throw error;
    }
  }

  public async getProjectAssets(projectId: number): Promise<IAsset[]> {
    if (!Number.isInteger(projectId) || projectId <= 0) return [];

    const projectListTitle = ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects";
    const deviceListTitle = ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices";
    let stage = "linked_device_ids";
    let requestedDeviceIds: number[] = [];

    try {
      const context = await this.getProjectDeviceContext(projectListTitle, projectId);
      if (context.deviceIds.length === 0) return [];

      const batches: number[][] = [];
      for (let offset = 0; offset < context.deviceIds.length; offset += PROJECT_DEVICE_BATCH_SIZE) {
        batches.push(context.deviceIds.slice(offset, offset + PROJECT_DEVICE_BATCH_SIZE));
      }

      const rows: any[] = [];
      stage = "device_details";
      for (let offset = 0; offset < batches.length; offset += PROJECT_DEVICE_MAX_CONCURRENCY) {
        const batchGroup = batches.slice(offset, offset + PROJECT_DEVICE_MAX_CONCURRENCY);
        requestedDeviceIds = ([] as number[]).concat(...batchGroup);
        const results = await Promise.all(batchGroup.map(async (deviceIds) => {
          return this.getItems<any>(deviceListTitle, {
            select: PROJECT_ASSET_SELECT,
            expand: ["VendorId"],
            filter: `(${deviceIds.map((id) => `Id eq ${id}`).join(" or ")})`,
            top: deviceIds.length,
            orderBy: [{ field: "DeviceCode", ascending: true }],
          });
        }));
        results.forEach((result) => rows.push(...result.items));
      }

      const periods = await readDeviceSupportPeriods(this, context.deviceIds, projectId);
      return rows
        .map((row) => {
          const period = latestDeviceSupportPeriod(periods.filter(item => item.DeviceId?.Id === row.Id));
          return {
            ...AssetMapper.mapAsset({ ...row, relationSupportStartAt: period?.SupportStartAt, relationSupportEndAt: period?.SupportEndAt }),
            supportProjectId: projectId,
            projectCode: context.projectCode,
            projectName: context.projectName,
          };
        })
        .sort((left, right) => left.assetCode.localeCompare(right.assetCode, "vi-VN"));
    } catch (error) {
      this.logSharePointQueryFailure("TSS_PROJECT_ASSETS_LOAD_FAILED", {
        projectId,
        projectListTitle,
        deviceListTitle,
        stage,
        requestedDeviceCount: requestedDeviceIds.length,
      }, error);
      throw error;
    }
  }

  public async getProjectsByDeviceIds(deviceIds: readonly number[]): Promise<readonly ISupportProject[]> {
    const uniqueDeviceIds = Array.from(new Set(deviceIds.filter((id) => Number.isInteger(id) && id > 0)));
    if (uniqueDeviceIds.length === 0) return [];

    const targetDeviceIds = new Set(uniqueDeviceIds);
    const projects = await this.getProjectDeviceLinks();
    return projects.filter((project) => project.deviceIds?.some((deviceId) => targetDeviceIds.has(deviceId)));
  }

  public invalidateProjectDeviceContext(projectId: number): void {
    if (!Number.isInteger(projectId) || projectId <= 0) return;
    this.deviceDataRevision = (this.deviceDataRevision || 0) + 1;
    this.cache.delete(`project-device-context:${projectId}`);
    this.cache.delete("project-device-links");
  }

  private async getProjectDeviceLinks(): Promise<readonly ISupportProject[]> {
    const cacheKey = "project-device-links";
    const cached = this.cache.get(cacheKey) as readonly ISupportProject[] | undefined;
    if (cached) return cached;
    const revision = this.deviceDataRevision || 0;

    const projectListTitle = ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects";
    // SharePoint REST cannot filter a multi-value Lookup field by lookup ID.
    // The project list is small, so cache the minimal reverse-link projection.
    const items = await this.getAllItems<any>(projectListTitle, {
      select: ["Id", "ProjectCode", "ProjectName", "CustomerId/Id", "CustomerId/CustomerCode", "CustomerIdId", "DeviceId/Id"],
      expand: ["CustomerId", "DeviceId"],
      top: 200,
    });
    if (revision !== (this.deviceDataRevision || 0)) return this.getProjectDeviceLinks();
    const projects = items
      .map((item) => SupportProjectMapper.mapProject(item))
      .filter((project) => project.id > 0);
    this.cache.set(cacheKey, projects);
    return projects;
  }

  private async getProjectDeviceContext(
    projectListTitle: string,
    projectId: number,
  ): Promise<IProjectDeviceContext> {
    const cacheKey = `project-device-context:${projectId}`;
    const cached = this.cache.get(cacheKey) as IProjectDeviceContext | undefined;
    if (cached) return cached;
    const revision = this.deviceDataRevision || 0;

    const project = await this.getItemById<any>(projectListTitle, projectId, {
      select: ["Id", "ProjectCode", "ProjectName", "DeviceId/Id"],
      expand: ["DeviceId"],
    });
    if (revision !== (this.deviceDataRevision || 0)) return this.getProjectDeviceContext(projectListTitle, projectId);
    const uniqueDeviceIds = new Set<number>();
    this.toLookupItems(project?.DeviceId || project?.DeviceIdId).forEach((item) => {
      const id = Number(typeof item === "number" ? item : item?.Id);
      if (Number.isInteger(id) && id > 0) uniqueDeviceIds.add(id);
    });
    const context: IProjectDeviceContext = {
      deviceIds: Array.from(uniqueDeviceIds),
      projectCode: typeof project?.ProjectCode === "string" ? project.ProjectCode : undefined,
      projectName: typeof project?.ProjectName === "string" ? project.ProjectName : undefined,
    };
    this.cache.set(cacheKey, context);
    return context;
  }

  private toLookupItems(value: any): any[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.results)) return value.results;
    if (typeof value === "number" || typeof value === "string") return [value];
    return value && typeof value === "object" ? [value] : [];
  }

  private logSharePointQueryFailure(
    event: string,
    context: Record<string, unknown>,
    error: unknown,
  ): void {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const responseJsonStart = errorMessage.indexOf("{");
    let sharePointError: unknown;
    if (responseJsonStart >= 0) {
      try {
        sharePointError = JSON.parse(errorMessage.slice(responseJsonStart));
      } catch {
        // The original message remains available in the diagnostic log.
      }
    }
    console.error(JSON.stringify({
      event,
      ...context,
      message: responseJsonStart >= 0 ? errorMessage.slice(0, responseJsonStart).trim() : errorMessage,
      ...(sharePointError ? { sharePointError } : {}),
    }));
  }
}
