import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_SUPPORT_ACCESS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import {
  SUPPORT_REGIONS,
  SUPPORT_ROLES,
  type SupportRegion,
  type SupportRole,
} from "@features/supportCore";

import {
  SUPPORT_ACCESS_EXPAND_FIELDS,
  SUPPORT_ACCESS_FIELDS,
  SUPPORT_ACCESS_SELECT_FIELDS,
} from "../config/supportAccessSharePointSchema";
import type { ISupportAccessRepository, IStaffProfile } from "../models/IStaffProfile";

interface ISharePointPerson {
  EMail?: string;
  Title?: string;
}

interface ISupportAccessListItem {
  Id?: number;
  Employee?: ISharePointPerson;
  IsActive?: boolean;
  Roles?: string[] | { results?: string[] };
  HomeRegion?: string;
  PermittedRegions?: string[] | { results?: string[] };
  PermittedSupportProjectsId?: number[] | { results?: number[] };
}

export default class SupportAccessRepository
  extends ListRepository
  implements ISupportAccessRepository
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async findByEmail(email: string): Promise<IStaffProfile | undefined> {
    const listTitle = this.getConfiguredListTitle();
    const escapedEmail = email.replace(/'/g, "''");
    const items = await this.getAllItems<ISupportAccessListItem>(listTitle, {
      select: [...SUPPORT_ACCESS_SELECT_FIELDS],
      expand: [...SUPPORT_ACCESS_EXPAND_FIELDS],
      filter: `${SUPPORT_ACCESS_FIELDS.employeeEmail} eq '${escapedEmail}'`,
      top: 1,
    });

    return items.length ? this.mapProfile(items[0]) : undefined;
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_SUPPORT_ACCESS_LIST_TITLE) {
      throw new Error("TSS_SUPPORT_ACCESS_LIST_TITLE is not configured.");
    }

    return ENV_TSS_SUPPORT_ACCESS_LIST_TITLE;
  }

  private mapProfile(item: ISupportAccessListItem): IStaffProfile {
    return {
      id: item.Id || 0,
      email: item.Employee?.EMail || "",
      displayName: item.Employee?.Title || "",
      isActive: item.IsActive === true,
      roles: this.toSupportRoles(this.toStringArray(item.Roles)),
      homeRegion: this.toSupportRegion(item.HomeRegion),
      permittedRegions: this.toSupportRegions(this.toStringArray(item.PermittedRegions)),
      permittedSupportProjectIds: this.toNumberArray(item.PermittedSupportProjectsId),
      skillIds: [],
    };
  }

  private toStringArray(value: string[] | { results?: string[] } | undefined): string[] {
    return Array.isArray(value) ? value : value?.results || [];
  }

  private toNumberArray(value: number[] | { results?: number[] } | undefined): number[] {
    return Array.isArray(value) ? value : value?.results || [];
  }

  private toSupportRoles(values: string[]): SupportRole[] {
    return values.filter((value): value is SupportRole => SUPPORT_ROLES.indexOf(value as SupportRole) >= 0);
  }

  private toSupportRegions(values: string[]): SupportRegion[] {
    return values.filter((value): value is SupportRegion => SUPPORT_REGIONS.indexOf(value as SupportRegion) >= 0);
  }

  private toSupportRegion(value: string | undefined): SupportRegion {
    const [region] = this.toSupportRegions(value ? [value] : []);
    if (!region) {
      throw new Error("Support access profile has an invalid HomeRegion value.");
    }

    return region;
  }
}
