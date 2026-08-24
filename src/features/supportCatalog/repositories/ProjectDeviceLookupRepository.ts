import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_DEVICES_LIST_TITLE, ENV_TSS_PROJECTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IDeviceOptionPage } from "../models/ISupportCatalogManagement";
import DeviceLookupRepository from "./DeviceLookupRepository";

export default class ProjectDeviceLookupRepository extends DeviceLookupRepository {
  public constructor(context: WebPartContext) {
    super(context);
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
    const cacheKey = `project-device-ids:${projectId}`;
    let deviceIds = this.cache.get(cacheKey) as number[] | undefined;
    let stage = "linked_device_ids";
    let requestedDeviceIds: number[] = [];

    try {
      if (!deviceIds) {
        const project = await this.getItemById<any>(projectListTitle, projectId, {
          select: ["Id", "DeviceId/Id"],
          expand: ["DeviceId"],
        });
        const uniqueDeviceIds = new Set<number>();
        this.toLookupItems(project?.DeviceId || project?.DeviceIdId).forEach((item) => {
          const id = Number(typeof item === "number" ? item : item?.Id);
          if (Number.isInteger(id) && id > 0) uniqueDeviceIds.add(id);
        });
        deviceIds = Array.from(uniqueDeviceIds);
        this.cache.set(cacheKey, deviceIds);
      }

      const normalizedKeyword = this.normalizeSearchText(keyword);
      const offset = Number(nextLink);
      let nextOffset = Number.isInteger(offset) && offset > 0 ? offset : 0;
      const options: IDeviceOptionPage["options"] = [];
      const pageSize = 50;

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
