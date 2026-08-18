import type { IFormTemplateRevision, IFormTemplateVersion } from "../../models/formTemplate";
import { FORM_TEMPLATE_FIELDS } from "../frmSharePointSchema";
import { mapFormTemplateItem, parseMajorRevisionLabel } from "./formTemplateMapper";

export type SharePointFormTemplateRevisionItem = Record<string, unknown> & {
  VersionLabel?: unknown;
  VersionId?: unknown;
  Created?: unknown;
  IsCurrentVersion?: unknown;
  CreatedBy?: unknown;
};

/** Validates and maps the SharePoint version-history wire shape into FRM domain history. */
export class FormTemplateRevisionHistoryMapper {
  public mapRevision(itemId: number, row: SharePointFormTemplateRevisionItem, publishedVersion: number): IFormTemplateRevision {
    const versionId = row.VersionId;
    const revisionLabel = row.VersionLabel;
    const created = row.Created;
    if (typeof versionId !== "number" || typeof revisionLabel !== "string" || typeof created !== "string" || typeof row.IsCurrentVersion !== "boolean") {
      throw new Error("Dữ liệu lịch sử biểu mẫu từ SharePoint không hợp lệ.");
    }
    const createdDate = new Date(created);
    if (Number.isNaN(createdDate.getTime())) throw new Error("Thời gian lịch sử biểu mẫu không hợp lệ.");
    return {
      versionId,
      revisionLabel,
      created: createdDate.toISOString(),
      createdBy: this.readCreatedBy(row.CreatedBy),
      isCurrentVersion: row.IsCurrentVersion,
      template: this.mapRevisionTemplate(itemId, row, publishedVersion),
    };
  }

  public mapRevisionTemplate(itemId: number, row: SharePointFormTemplateRevisionItem, publishedVersion: number = 0): IFormTemplateVersion {
    return mapFormTemplateItem({ ...row, [FORM_TEMPLATE_FIELDS.id]: itemId, [FORM_TEMPLATE_FIELDS.revisionLabel]: row.VersionLabel }, publishedVersion);
  }

  public readRevisionNumber(row: SharePointFormTemplateRevisionItem): number {
    if (typeof row.VersionLabel !== "string") throw new Error("Dữ liệu lịch sử biểu mẫu từ SharePoint không hợp lệ.");
    return parseMajorRevisionLabel(row.VersionLabel);
  }

  public extractVersionCollection(payload: unknown): readonly SharePointFormTemplateRevisionItem[] {
    if (!payload || typeof payload !== "object") throw new Error("Dữ liệu lịch sử biểu mẫu từ SharePoint không hợp lệ.");
    const root = payload as { value?: unknown; d?: { results?: unknown } };
    const value = root.value !== undefined ? root.value : root.d?.results;
    if (!Array.isArray(value) || value.some((row) => !row || typeof row !== "object")) {
      throw new Error("Dữ liệu lịch sử biểu mẫu từ SharePoint không hợp lệ.");
    }
    return value as SharePointFormTemplateRevisionItem[];
  }

  private readCreatedBy(value: unknown): string | undefined {
    if (!value || typeof value !== "object") return undefined;
    const title = (value as { Title?: unknown }).Title;
    return typeof title === "string" && title.trim() ? title.trim() : undefined;
  }
}
