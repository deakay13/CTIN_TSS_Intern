import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type { IFormFieldDefinition } from "../models/formField";
import type { IFormTemplateRevision, IFormTemplateVersion } from "../models/formTemplate";
import { normalizeTemplateCode } from "../services/policies/templateVersionPolicy";
import {
  FORM_TEMPLATE_FIELDS,
  FORM_TEMPLATE_SELECT,
  FRM_LISTS,
  requireFrmListTitle,
} from "./frmSharePointSchema";
import { mapFormTemplateItem } from "./mappers/formTemplateMapper";
import { formTemplateFamilyFilter } from "./queries/frmQueries";
import { serializeFormTemplate } from "./serializers/formTemplateSerializer";
import FormFieldSharePointStore from "./FormFieldSharePointStore";
import FrmSharePointRepository from "./FrmSharePointRepository";

type SharePointItem = Record<string, unknown> & {
  Id?: number;
  "@odata.etag"?: string;
  __metadata?: { etag?: string };
};

type SharePointVersionItem = Record<string, unknown> & {
  VersionLabel?: unknown;
  VersionId?: unknown;
  Created?: unknown;
  IsCurrentVersion?: unknown;
  CreatedBy?: unknown;
};

const HISTORY_SELECT = [
  "VersionLabel", "VersionId", "Created", "IsCurrentVersion", "Title", "TemplateCode",
  "Action", "ScopeType", "ScopeValueKey", "Priority", "Status", "EffectiveFrom", "EffectiveTo",
  "CreatedBy/Title",
];

const hasSameTemplatePayload = (
  current: IFormTemplateVersion,
  payload: Record<string, unknown>,
): boolean => {
  const storedPayload = serializeFormTemplate(current);
  return Object.keys(payload).every((key) =>
    JSON.stringify(storedPayload[key]) === JSON.stringify(payload[key]));
};

export default class SharePointFormTemplateRepository
  extends FrmSharePointRepository
  implements IFormTemplateRepository {
  private readonly templateEtags: Record<string, string> = {};
  private readonly fields: FormFieldSharePointStore;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.fields = new FormFieldSharePointStore(context);
  }

  public async list(signal?: AbortSignal): Promise<readonly IFormTemplateVersion[]> {
    const items = await this.getAllItems<SharePointItem>(this.templateListTitle, {
      select: FORM_TEMPLATE_SELECT,
      top: 500,
    }, signal);
    items.forEach((item) => this.rememberEtag(item));
    return items.map(mapFormTemplateItem);
  }

  public async listByTemplateCode(templateCode: string, signal?: AbortSignal): Promise<readonly IFormTemplateVersion[]> {
    const item = await this.findTemplateItem(templateCode, signal);
    return item ? [mapFormTemplateItem(item)] : [];
  }

  public async listVersions(itemId: number, signal?: AbortSignal): Promise<readonly IFormTemplateRevision[]> {
    if (!Number.isInteger(itemId) || itemId <= 0) throw new Error("SharePoint item ID không hợp lệ.");
    const endpoint = `${this.buildListItemEndpoint(this.templateListTitle, itemId)}/versions?` +
      `$select=${HISTORY_SELECT.join(",")}&$expand=CreatedBy&$orderby=VersionLabel desc`;
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      endpoint,
      "GET",
      { headers: { Accept: "application/json;odata=nometadata" } },
      undefined,
      signal,
    );
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new Error("Không có quyền đọc lịch sử biểu mẫu.");
      if (response.status === 404) throw new Error("Không tìm thấy biểu mẫu hoặc lịch sử phiên bản.");
      throw new Error(`Không thể đọc lịch sử biểu mẫu. Mã lỗi ${response.status}.`);
    }
    const payload: unknown = await response.json();
    const rows = this.extractVersionCollection(payload);
    return rows
      .map((row) => this.mapRevision(itemId, row))
      .sort((left, right) => right.template.version - left.template.version);
  }

  public async get(templateCode: string, _version: number, signal?: AbortSignal): Promise<IFormTemplateVersion | undefined> {
    const item = await this.findTemplateItem(templateCode, signal);
    return item ? mapFormTemplateItem(item) : undefined;
  }

  public async saveDraft(template: IFormTemplateVersion): Promise<IFormTemplateVersion> {
    const existing = await this.findTemplateItem(template.templateCode);
    const payload = serializeFormTemplate(template);
    if (existing?.Id) {
      const current = mapFormTemplateItem(existing);
      if (current.status !== "Draft") throw new Error("Chỉ biểu mẫu Draft mới được phép chỉnh sửa.");
      if (hasSameTemplatePayload(current, payload)) return current;
      await this.updateItemWithEtag(
        this.templateListTitle,
        existing.Id,
        payload,
        this.getRememberedEtag(template.templateCode) || this.getItemEtag(existing),
      );
    } else {
      try {
        await this.addItem<SharePointItem>(this.templateListTitle, payload);
      } catch (error) {
        const concurrent = await this.findTemplateItem(template.templateCode).catch(() => undefined);
        if (concurrent?.Id) throw new Error(`TemplateCode '${template.templateCode}' đã tồn tại. Hãy tải lại dữ liệu.`);
        throw error;
      }
    }
    return this.requireTemplate(template.templateCode);
  }

  public async setStatus(
    templateCode: string,
    _version: number,
    status: IFormTemplateVersion["status"],
  ): Promise<IFormTemplateVersion> {
    const target = await this.requireTemplateItem(templateCode);
    const current = mapFormTemplateItem(target);
    if (current.status === status) return current;
    await this.updateItemWithEtag(
      this.templateListTitle,
      target.Id as number,
      { [FORM_TEMPLATE_FIELDS.status]: status },
      this.getRememberedEtag(templateCode) || this.getItemEtag(target),
    );
    return this.requireTemplate(templateCode);
  }

  public async getFields(
    templateCode: string,
    _version: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormFieldDefinition[]> {
    const template = await this.requireTemplateItem(templateCode, signal);
    return this.fields.listByTemplateId(template.Id as number, signal);
  }

  public async saveFields(
    templateCode: string,
    _version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    const template = await this.requireTemplateItem(templateCode);
    const current = mapFormTemplateItem(template);
    if (current.status !== "Draft") throw new Error("Chỉ biểu mẫu Draft mới được phép sửa trường.");
    const result = await this.fields.saveByTemplateId(template.Id as number, fields);
    if (!result.changed) return result.fields;
    await this.updateItemWithEtag(
      this.templateListTitle,
      template.Id as number,
      { [FORM_TEMPLATE_FIELDS.title]: current.name },
      this.getRememberedEtag(templateCode) || this.getItemEtag(template),
    );
    await this.requireTemplate(templateCode);
    return result.fields;
  }

  private async findTemplateItem(templateCode: string, signal?: AbortSignal): Promise<SharePointItem | undefined> {
    const result = await this.getItems<SharePointItem>(this.templateListTitle, {
      select: FORM_TEMPLATE_SELECT,
      filter: formTemplateFamilyFilter(templateCode),
      top: 2,
    }, signal);
    if (result.items.length > 1) throw new Error("Dữ liệu biểu mẫu bị trùng TemplateCode.");
    const item = result.items[0];
    if (item) this.rememberEtag(item);
    return item;
  }

  private async requireTemplateItem(templateCode: string, signal?: AbortSignal): Promise<SharePointItem> {
    const item = await this.findTemplateItem(templateCode, signal);
    if (!item?.Id) throw new Error(`Không tìm thấy biểu mẫu '${templateCode}'.`);
    return item;
  }

  private async requireTemplate(templateCode: string): Promise<IFormTemplateVersion> {
    return mapFormTemplateItem(await this.requireTemplateItem(templateCode));
  }

  private mapRevision(itemId: number, row: SharePointVersionItem): IFormTemplateRevision {
    const versionId = row.VersionId;
    const revisionLabel = row.VersionLabel;
    const created = row.Created;
    if (typeof versionId !== "number" || typeof revisionLabel !== "string" ||
      typeof created !== "string" || typeof row.IsCurrentVersion !== "boolean") {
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
      template: mapFormTemplateItem({
        ...row,
        [FORM_TEMPLATE_FIELDS.id]: itemId,
        [FORM_TEMPLATE_FIELDS.revisionLabel]: revisionLabel,
      }),
    };
  }

  private readCreatedBy(value: unknown): string | undefined {
    if (!value || typeof value !== "object") return undefined;
    const title = (value as { Title?: unknown }).Title;
    return typeof title === "string" && title.trim() ? title.trim() : undefined;
  }

  private extractVersionCollection(payload: unknown): readonly SharePointVersionItem[] {
    if (!payload || typeof payload !== "object") {
      throw new Error("Dữ liệu lịch sử biểu mẫu từ SharePoint không hợp lệ.");
    }
    const root = payload as { value?: unknown; d?: { results?: unknown } };
    const value = root.value !== undefined ? root.value : root.d?.results;
    if (!Array.isArray(value) || value.some((row) => !row || typeof row !== "object")) {
      throw new Error("Dữ liệu lịch sử biểu mẫu từ SharePoint không hợp lệ.");
    }
    return value as SharePointVersionItem[];
  }

  private getItemEtag(item: SharePointItem): string | undefined {
    return item["@odata.etag"] || item.__metadata?.etag;
  }

  private rememberEtag(item: SharePointItem): void {
    const templateCode = item[FORM_TEMPLATE_FIELDS.templateCode];
    const etag = this.getItemEtag(item);
    if (typeof templateCode === "string" && etag) this.templateEtags[normalizeTemplateCode(templateCode)] = etag;
  }

  private getRememberedEtag(templateCode: string): string | undefined {
    return this.templateEtags[normalizeTemplateCode(templateCode)];
  }

  private get templateListTitle(): string {
    return requireFrmListTitle(FRM_LISTS.formTemplates, "TSS_FORM_TEMPLATES_LIST_TITLE");
  }
}
