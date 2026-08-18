import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";
import { SupportProjectCommandRepository } from "./SupportProjectCommandRepository";

export default class SupportProjectRepository extends ListRepository {
  private commandRepo: SupportProjectCommandRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.commandRepo = new SupportProjectCommandRepository(this);
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  public async getAll(): Promise<ISupportProject[]> {
    let items: any[] = [];
    try {
      items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
        select: [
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
        ],
        expand: ["CustomerId", "DeviceId", "POId", "VendorId"],
        orderBy: [{ field: "ProjectCode", ascending: true }],
      });
    } catch (err) {
      console.warn("[SupportProjectRepository] Failed to fetch projects with full select. Retrying without orderBy.", err);
      try {
        items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
          select: [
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
            "CustomerIdId",
            "DeviceId/Id",
            "DeviceId/Title",
            "DeviceId/PartNumber",
            "DeviceId/SerialNumberNormalized",
            "DeviceId/SerialNumber",
            "DeviceIdId",
            "POId/Id",
            "POId/Title",
            "POIdId",
            "VendorId/VendorID",
            "VendorIdId",
          ],
          expand: ["CustomerId", "DeviceId", "POId", "VendorId"],
        });
      } catch (err2) {
        console.warn("[SupportProjectRepository] Fallback also failed.", err2);
      }
    }

    return items.map((item) => SupportProjectMapper.mapProject(item));
  }

  public async getById(id: number): Promise<ISupportProject | undefined> {
    const all = await this.getAll();
    return all.find((p) => p.id === id);
  }

  public async create(draft: ISupportProjectDraft): Promise<ISupportProject> {
    return this.commandRepo.create(draft);
  }

  public async update(id: number, draft: ISupportProjectDraft): Promise<ISupportProject> {
    return this.commandRepo.update(id, draft);
  }
}
