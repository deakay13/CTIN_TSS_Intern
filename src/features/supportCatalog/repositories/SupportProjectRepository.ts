import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_SUPPORT_PROJECTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { SUPPORT_REGIONS, type SupportRegion } from "@features/supportCore";

import { SUPPORT_PROJECT_FIELDS } from "../config/supportCatalogSharePointSchema";
import type { ISupportProject } from "../models/ISupportProject";

type ISupportProjectListItem = Record<string, string | number | boolean | undefined>;

export default class SupportProjectRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getById(id: number): Promise<ISupportProject | undefined> {
    const item = await this.getItemById<ISupportProjectListItem>(
      this.getConfiguredListTitle(),
      id,
      { select: Object.values(SUPPORT_PROJECT_FIELDS) },
    );
    return item ? this.mapProject(item) : undefined;
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_SUPPORT_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_SUPPORT_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_SUPPORT_PROJECTS_LIST_TITLE;
  }

  private mapProject(item: ISupportProjectListItem): ISupportProject {
    return {
      id: this.getRequiredNumber(item, SUPPORT_PROJECT_FIELDS.id),
      code: this.getRequiredString(item, SUPPORT_PROJECT_FIELDS.code),
      customerName: this.getRequiredString(item, SUPPORT_PROJECT_FIELDS.customerName),
      owningRegion: this.getSupportRegion(item[SUPPORT_PROJECT_FIELDS.owningRegion]),
      customerServiceStartAt: this.getRequiredDate(item, SUPPORT_PROJECT_FIELDS.customerServiceStartAt),
      customerServiceEndAt: this.getRequiredDate(item, SUPPORT_PROJECT_FIELDS.customerServiceEndAt),
      vendorServiceStartAt: this.getOptionalDate(item, SUPPORT_PROJECT_FIELDS.vendorServiceStartAt),
      vendorServiceEndAt: this.getOptionalDate(item, SUPPORT_PROJECT_FIELDS.vendorServiceEndAt),
      isActive: item[SUPPORT_PROJECT_FIELDS.isActive] === true,
    };
  }

  private getSupportRegion(value: string | number | boolean | undefined): SupportRegion {
    const region = typeof value === "string" ? value : "";
    if (SUPPORT_REGIONS.indexOf(region as SupportRegion) < 0) {
      throw new Error("Support project has an invalid OwningRegion value.");
    }
    return region as SupportRegion;
  }

  private getRequiredString(item: ISupportProjectListItem, field: string): string {
    const value = item[field];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`Support project field '${field}' is required.`);
    }
    return value;
  }

  private getRequiredNumber(item: ISupportProjectListItem, field: string): number {
    const value = item[field];
    if (typeof value !== "number") {
      throw new Error(`Support project field '${field}' is required.`);
    }
    return value;
  }

  private getRequiredDate(item: ISupportProjectListItem, field: string): Date {
    const value = this.getOptionalDate(item, field);
    if (!value) throw new Error(`Support project field '${field}' is required.`);
    return value;
  }

  private getOptionalDate(item: ISupportProjectListItem, field: string): Date | undefined {
    const value = item[field];
    if (typeof value !== "string" || !value) return undefined;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new Error(`Support project field '${field}' is not a valid date.`);
    }
    return date;
  }
}
