import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_SEVERITY_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import {
  TICKET_SEVERITIES,
  type TicketSeverity,
} from "@features/supportCore";

import { SEVERITY_FIELDS } from "../config/supportCatalogSharePointSchema";
import type { ISeverity, ISeverityRepository } from "../models/ISeverity";

type ISeverityListItem = Record<string, string | number | undefined>;

export default class SeverityRepository
  extends ListRepository
  implements ISeverityRepository
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async list(): Promise<readonly ISeverity[]> {
    const result = await this.getItems<ISeverityListItem>(
      this.getConfiguredListTitle(),
      {
        select: Object.values(SEVERITY_FIELDS),
        top: 100,
      },
    );

    return result.items
      .map((item) => this.mapSeverity(item))
      .sort((left, right) => this.compareLevels(left.level, right.level));
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_SEVERITY_LIST_TITLE) {
      throw new Error("TSS_SEVERITY_LIST_TITLE is not configured.");
    }
    return ENV_TSS_SEVERITY_LIST_TITLE;
  }

  private mapSeverity(item: ISeverityListItem): ISeverity {
    const code = this.getRequiredString(item, SEVERITY_FIELDS.code);
    if (TICKET_SEVERITIES.indexOf(code as TicketSeverity) < 0) {
      throw new Error(`SeverityCode '${code}' is not supported.`);
    }

    return {
      id: this.getRequiredNumber(item, SEVERITY_FIELDS.id),
      code: code as TicketSeverity,
      level: this.getRequiredString(item, SEVERITY_FIELDS.level),
    };
  }

  private compareLevels(left: string, right: string): number {
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    if (!Number.isNaN(leftNumber) && !Number.isNaN(rightNumber)) {
      return leftNumber - rightNumber;
    }
    return left.localeCompare(right);
  }

  private getRequiredString(item: ISeverityListItem, field: string): string {
    const value = item[field];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`Severity field '${field}' is required.`);
    }
    return value;
  }

  private getRequiredNumber(item: ISeverityListItem, field: string): number {
    const value = item[field];
    if (typeof value !== "number") {
      throw new Error(`Severity field '${field}' is required.`);
    }
    return value;
  }
}

