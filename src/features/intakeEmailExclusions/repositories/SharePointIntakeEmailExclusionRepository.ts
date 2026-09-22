import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_INTAKE_EMAIL_EXCLUSIONS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  INTAKE_EMAIL_EXCLUSION_EXPAND_FIELDS,
  INTAKE_EMAIL_EXCLUSION_SELECT_FIELDS,
} from "../config/intakeEmailExclusionSharePointSchema";
import type {
  IIntakeEmailExclusionRule,
  INormalizedIntakeEmailExclusionDraft,
  IntakeEmailExclusionMatchType,
} from "../domain/models/IntakeEmailExclusion";
import type { IIntakeEmailExclusionRepository } from "./IIntakeEmailExclusionRepository";

interface ISharePointExclusionRow {
  Id?: number;
  ID?: number;
  Title?: string;
  MatchType?: string;
  IsActive?: unknown;
  Note?: string;
  NormalizedKey?: string;
  Created?: string;
  Author?: { Title?: string };
  Modified?: string;
  Editor?: { Title?: string };
}

export class SharePointIntakeEmailExclusionRepository
  extends ListRepository
  implements IIntakeEmailExclusionRepository
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async list(): Promise<readonly IIntakeEmailExclusionRule[]> {
    const rows = await this.getAllItems<ISharePointExclusionRow>(this.listTitle(), {
      select: [...INTAKE_EMAIL_EXCLUSION_SELECT_FIELDS],
      expand: [...INTAKE_EMAIL_EXCLUSION_EXPAND_FIELDS],
      orderBy: [{ field: "Modified", ascending: false }],
      top: 200,
    });
    return rows.map((row) => this.mapRow(row));
  }

  public async create(
    draft: INormalizedIntakeEmailExclusionDraft,
  ): Promise<IIntakeEmailExclusionRule> {
    const created = await this.addItem<ISharePointExclusionRow>(
      this.listTitle(),
      this.toPayload(draft),
    );
    return this.getRequiredById(this.requiredId(created));
  }

  public async update(
    id: number,
    draft: INormalizedIntakeEmailExclusionDraft,
  ): Promise<IIntakeEmailExclusionRule> {
    await this.updateItem(this.listTitle(), id, this.toPayload(draft));
    return this.getRequiredById(id);
  }

  public async setActive(
    id: number,
    isActive: boolean,
  ): Promise<IIntakeEmailExclusionRule> {
    await this.updateItem(this.listTitle(), id, { IsActive: isActive });
    return this.getRequiredById(id);
  }

  private listTitle(): string {
    const title = ENV_TSS_INTAKE_EMAIL_EXCLUSIONS_LIST_TITLE?.trim();
    if (!title) {
      throw new Error("Thiếu cấu hình TSS_INTAKE_EMAIL_EXCLUSIONS_LIST_TITLE.");
    }
    return title;
  }

  private async getRequiredById(id: number): Promise<IIntakeEmailExclusionRule> {
    const row = await this.getItemById<ISharePointExclusionRow>(
      this.listTitle(),
      id,
      {
        select: [...INTAKE_EMAIL_EXCLUSION_SELECT_FIELDS],
        expand: [...INTAKE_EMAIL_EXCLUSION_EXPAND_FIELDS],
      },
    );
    if (!row) throw new Error("Không thể đọc lại quy tắc vừa lưu.");
    return this.mapRow(row);
  }

  private toPayload(
    draft: INormalizedIntakeEmailExclusionDraft,
  ): Record<string, unknown> {
    return {
      Title: draft.value,
      MatchType: draft.matchType,
      IsActive: draft.isActive,
      Note: draft.note || "",
      NormalizedKey: draft.normalizedKey,
    };
  }

  private mapRow(row: ISharePointExclusionRow): IIntakeEmailExclusionRule {
    const matchType = this.matchType(row.MatchType);
    const value = this.requiredText(row.Title, "Email/tên miền").toLowerCase();
    return {
      id: this.requiredId(row),
      matchType,
      value,
      isActive: this.normalizeBoolean(row.IsActive),
      note: this.plainText(row.Note),
      normalizedKey:
        this.optionalText(row.NormalizedKey) || `${matchType}:${value}`,
      createdAt: this.optionalDate(row.Created),
      createdBy: this.optionalText(row.Author?.Title),
      modifiedAt: this.optionalDate(row.Modified),
      modifiedBy: this.optionalText(row.Editor?.Title),
    };
  }

  private matchType(value: unknown): IntakeEmailExclusionMatchType {
    if (value === "Email" || value === "Domain") return value;
    throw new Error("Loại đối chiếu trên SharePoint không hợp lệ.");
  }

  private requiredId(row: ISharePointExclusionRow): number {
    const id = Number(row.Id ?? row.ID);
    if (!Number.isFinite(id) || id <= 0) {
      throw new Error("SharePoint không trả về ID quy tắc hợp lệ.");
    }
    return id;
  }

  private requiredText(value: unknown, label: string): string {
    const text = this.optionalText(value);
    if (!text) throw new Error(`${label} không hợp lệ.`);
    return text;
  }

  private optionalText(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private plainText(value: unknown): string | undefined {
    const text = this.optionalText(value);
    if (!text) return undefined;
    return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || undefined;
  }

  private optionalDate(value: unknown): Date | undefined {
    if (typeof value !== "string" || !value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
}
