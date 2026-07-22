import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_ON_CALL_ROTATIONS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { SUPPORT_REGIONS, type IActorRef, type SupportRegion } from "@features/supportCore";

import type { IOnCallRotation } from "../models/IOnCallRotation";

const ON_CALL_FIELDS = {
  id: "Id",
  region: "Region",
  startsAt: "StartsAt",
  endsAt: "EndsAt",
  primary: "Primary",
  backup: "Backup",
} as const;

interface IOnCallListPerson {
  EMail?: string;
  Email?: string;
  Title?: string;
}

type IOnCallListItem = Record<string, string | number | IOnCallListPerson | undefined>;

export default class OnCallRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async findCoverage(
    region: SupportRegion,
    occurredAt: Date,
  ): Promise<readonly IOnCallRotation[]> {
    const instant = occurredAt.toISOString();
    const result = await this.getItems<IOnCallListItem>(this.getConfiguredListTitle(), {
      select: [
        ON_CALL_FIELDS.id,
        ON_CALL_FIELDS.region,
        ON_CALL_FIELDS.startsAt,
        ON_CALL_FIELDS.endsAt,
        `${ON_CALL_FIELDS.primary}/EMail`,
        `${ON_CALL_FIELDS.primary}/Title`,
        `${ON_CALL_FIELDS.backup}/EMail`,
        `${ON_CALL_FIELDS.backup}/Title`,
      ],
      expand: [ON_CALL_FIELDS.primary, ON_CALL_FIELDS.backup],
      filter: `${ON_CALL_FIELDS.region} eq '${region}' and ${ON_CALL_FIELDS.startsAt} le datetime'${instant}' and ${ON_CALL_FIELDS.endsAt} gt datetime'${instant}'`,
      top: 2,
    });
    return result.items.map((item) => this.mapRotation(item));
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_ON_CALL_ROTATIONS_LIST_TITLE) {
      throw new Error("TSS_ON_CALL_ROTATIONS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_ON_CALL_ROTATIONS_LIST_TITLE;
  }

  private mapRotation(item: IOnCallListItem): IOnCallRotation {
    return {
      id: this.getRequiredNumber(item, ON_CALL_FIELDS.id),
      region: this.getRegion(item[ON_CALL_FIELDS.region]),
      startsAt: this.getRequiredDate(item, ON_CALL_FIELDS.startsAt),
      endsAt: this.getRequiredDate(item, ON_CALL_FIELDS.endsAt),
      primary: this.getRequiredPerson(item, ON_CALL_FIELDS.primary),
      backup: this.getOptionalPerson(item[ON_CALL_FIELDS.backup]),
    };
  }

  private getRegion(value: IOnCallListItem[string]): SupportRegion {
    if (typeof value !== "string" || SUPPORT_REGIONS.indexOf(value as SupportRegion) < 0) {
      throw new Error("On-call rotation has an invalid Region value.");
    }
    return value as SupportRegion;
  }

  private getRequiredNumber(item: IOnCallListItem, field: string): number {
    const value = item[field];
    if (typeof value !== "number") throw new Error(`On-call field '${field}' is required.`);
    return value;
  }

  private getRequiredDate(item: IOnCallListItem, field: string): Date {
    const value = item[field];
    const date = typeof value === "string" ? new Date(value) : undefined;
    if (!date || Number.isNaN(date.getTime())) {
      throw new Error(`On-call field '${field}' is not a valid date.`);
    }
    return date;
  }

  private getRequiredPerson(item: IOnCallListItem, field: string): IActorRef {
    const person = this.getOptionalPerson(item[field]);
    if (!person) throw new Error(`On-call field '${field}' is required.`);
    return person;
  }

  private getOptionalPerson(value: IOnCallListItem[string]): IActorRef | undefined {
    if (!value || typeof value === "string" || typeof value === "number") return undefined;
    const email = value.EMail || value.Email;
    const displayName = value.Title;
    if (!email || !displayName) return undefined;
    return { email, displayName };
  }
}
