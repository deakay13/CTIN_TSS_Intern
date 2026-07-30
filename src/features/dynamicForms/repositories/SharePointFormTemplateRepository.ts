import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type { IFormFieldDefinition } from "../models/formField";
import type { IFormTemplateVersion } from "../models/formTemplate";
import {
  getTemplateCodeVersionKey,
} from "../services/policies/templateVersionPolicy";
import {
  FORM_TEMPLATE_FIELDS,
  FORM_TEMPLATE_SELECT,
  FRM_LISTS,
  requireFrmListTitle,
} from "./frmSharePointSchema";
import { mapFormTemplateItem } from "./mappers/formTemplateMapper";
import {
  equalsText,
  formTemplateFamilyFilter,
  formTemplateIdentityFilter,
} from "./queries/frmQueries";
import { serializeFormTemplate } from "./serializers/formTemplateSerializer";
import FormFieldSharePointStore from "./FormFieldSharePointStore";
import FrmSharePointRepository from "./FrmSharePointRepository";

type SharePointItem = Record<string, unknown> & {
  Id?: number;
  "@odata.etag"?: string;
  __metadata?: { etag?: string };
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

  public async list(
    signal?: AbortSignal,
  ): Promise<readonly IFormTemplateVersion[]> {
    const items = await this.getAllItems<SharePointItem>(
      this.templateListTitle,
      {
        select: FORM_TEMPLATE_SELECT,
        top: 500,
      },
      signal,
    );
    items.forEach((item) => this.rememberEtag(item));
    return items.map(mapFormTemplateItem);
  }

  public async listByTemplateCode(
    templateCode: string,
    signal?: AbortSignal,
  ): Promise<readonly IFormTemplateVersion[]> {
    const items = await this.getAllItems<SharePointItem>(
      this.templateListTitle,
      {
        select: FORM_TEMPLATE_SELECT,
        filter: formTemplateFamilyFilter(templateCode),
        top: 500,
      },
      signal,
    );
    items.forEach((item) => this.rememberEtag(item));
    return items.map(mapFormTemplateItem);
  }

  public async get(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<IFormTemplateVersion | undefined> {
    const item = await this.findTemplateItem(templateCode, version, signal);
    return item ? mapFormTemplateItem(item) : undefined;
  }

  public async saveDraft(
    template: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    const existing = await this.findTemplateItem(
      template.templateCode,
      template.version,
    );
    const payload = serializeFormTemplate(template);
    if (existing?.Id) {
      await this.updateItemWithEtag(
        this.templateListTitle,
        existing.Id,
        payload,
        this.getRememberedEtag(template.templateCode, template.version),
      );
    } else {
      await this.assertNoOtherDraft(template);
      try {
        const created = await this.addItem<SharePointItem>(
          this.templateListTitle,
          payload,
        );
        if (!created?.Id) {
          const stored = await this.findTemplateItem(
            template.templateCode,
            template.version,
          );
          if (!stored?.Id) {
            throw new Error(
              "SharePoint không trả về ID của phiên bản mẫu vừa tạo.",
            );
          }
        }
      } catch (error) {
        const concurrent = await this.findTemplateItem(
          template.templateCode,
          template.version,
        ).catch(() => undefined);
        if (concurrent?.Id) {
          throw new Error(
            `Phiên bản '${getTemplateCodeVersionKey(
              template.templateCode,
              template.version,
            )}' đã được tạo bởi một thao tác khác. Hãy tải lại dữ liệu.`,
          );
        }
        throw error;
      }
    }
    return this.requireTemplate(template.templateCode, template.version);
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const target = await this.requireTemplateItem(templateCode, version);
    if (target[FORM_TEMPLATE_FIELDS.status] !== "Draft") {
      throw new Error("Chỉ có thể phát hành mẫu đang ở trạng thái Bản nháp.");
    }
    const family = await this.getAllItems<SharePointItem>(
      this.templateListTitle,
      {
        select: FORM_TEMPLATE_SELECT,
        filter: formTemplateFamilyFilter(templateCode),
        top: 500,
      },
    );
    family.forEach((item) => this.rememberEtag(item));
    const previous = family.find((item) =>
      item[FORM_TEMPLATE_FIELDS.status] === "Published" &&
      item.Id !== target.Id);
    if (previous?.Id) {
      await this.updateItemWithEtag(
        this.templateListTitle,
        previous.Id,
        { [FORM_TEMPLATE_FIELDS.status]: "Archived" },
        this.getItemEtag(previous),
      );
    }
    try {
      await this.updateItemWithEtag(
        this.templateListTitle,
        target.Id as number,
        { [FORM_TEMPLATE_FIELDS.status]: "Published" },
        this.getRememberedEtag(templateCode, version) ||
          this.getItemEtag(target),
      );
    } catch (error) {
      if (previous?.Id) {
        try {
          await this.updateItemWithEtag(
            this.templateListTitle,
            previous.Id,
            { [FORM_TEMPLATE_FIELDS.status]: "Published" },
          );
        } catch {
          throw new Error(
            "Phát hành thất bại và không thể phục hồi phiên bản Published trước. " +
            "Cần đối soát trạng thái trên SharePoint.",
          );
        }
      }
      throw error;
    }
    return this.requireTemplate(templateCode, version);
  }

  public async archive(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const target = await this.requireTemplateItem(templateCode, version);
    await this.updateItemWithEtag(
      this.templateListTitle,
      target.Id as number,
      { [FORM_TEMPLATE_FIELDS.status]: "Archived" },
      this.getRememberedEtag(templateCode, version) ||
        this.getItemEtag(target),
    );
    return this.requireTemplate(templateCode, version);
  }

  public async getFields(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormFieldDefinition[]> {
    const template = await this.requireTemplateItem(
      templateCode,
      version,
      signal,
    );
    return this.fields.listByTemplateId(template.Id as number, signal);
  }

  public async saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    const template = await this.requireTemplateItem(templateCode, version);
    if (template[FORM_TEMPLATE_FIELDS.status] !== "Draft") {
      throw new Error("Chỉ có thể cấu hình trường cho mẫu Bản nháp.");
    }
    return this.fields.saveByTemplateId(template.Id as number, fields);
  }

  private async assertNoOtherDraft(
    template: IFormTemplateVersion,
  ): Promise<void> {
    const result = await this.getItems<SharePointItem>(
      this.templateListTitle,
      {
        select: ["Id"],
        filter: [
          formTemplateFamilyFilter(template.templateCode),
          equalsText(FORM_TEMPLATE_FIELDS.status, "Draft"),
        ].join(" and "),
        top: 1,
      },
    );
    if (result.items.length) {
      throw new Error(
        `Mã mẫu '${template.templateCode}' đã có một phiên bản Bản nháp.`,
      );
    }
  }

  private async findTemplateItem(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<SharePointItem | undefined> {
    const result = await this.getItems<SharePointItem>(
      this.templateListTitle,
      {
        select: FORM_TEMPLATE_SELECT,
        filter: formTemplateIdentityFilter(templateCode, version),
        top: 2,
      },
      signal,
    );
    if (result.items.length > 1) {
      throw new Error("Dữ liệu mẫu biểu mẫu bị trùng định danh.");
    }
    const item = result.items[0];
    if (item) this.rememberEtag(item);
    return item;
  }

  private async requireTemplateItem(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<SharePointItem> {
    const item = await this.findTemplateItem(templateCode, version, signal);
    if (!item?.Id) {
      throw new Error(`Không tìm thấy mẫu '${templateCode}' v${version}.`);
    }
    return item;
  }

  private async requireTemplate(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const item = await this.requireTemplateItem(templateCode, version);
    return mapFormTemplateItem(item);
  }

  private getItemEtag(item: SharePointItem): string | undefined {
    return item["@odata.etag"] || item.__metadata?.etag;
  }

  private rememberEtag(item: SharePointItem): void {
    const templateCode = item[FORM_TEMPLATE_FIELDS.templateCode];
    const version = item[FORM_TEMPLATE_FIELDS.version];
    const etag = this.getItemEtag(item);
    if (
      typeof templateCode === "string" &&
      typeof version === "number" &&
      etag
    ) {
      this.templateEtags[
        getTemplateCodeVersionKey(templateCode, version)
      ] = etag;
    }
  }

  private getRememberedEtag(
    templateCode: string,
    version: number,
  ): string | undefined {
    return this.templateEtags[
      getTemplateCodeVersionKey(templateCode, version)
    ];
  }

  private get templateListTitle(): string {
    return requireFrmListTitle(
      FRM_LISTS.formTemplates,
      "TSS_FORM_TEMPLATES_LIST_TITLE",
    );
  }

}
