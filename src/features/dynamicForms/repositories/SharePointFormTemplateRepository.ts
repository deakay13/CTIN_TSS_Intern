import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type { IFormFieldDefinition } from "../models/formField";
import type { IFormTemplateVersion } from "../models/formTemplate";
import {
  FORM_FIELD_FIELDS,
  FORM_FIELD_SELECT,
  FORM_TEMPLATE_SELECT,
  FRM_LISTS,
  requireFrmListTitle,
} from "./frmSharePointSchema";
import { mapFormFieldItem } from "./mappers/formFieldMapper";
import { mapFormTemplateItem } from "./mappers/formTemplateMapper";
import {
  equalsText,
  formTemplateIdentityFilter,
} from "./queries/frmQueries";
import { serializeFormField } from "./serializers/formFieldSerializer";
import { serializeFormTemplate } from "./serializers/formTemplateSerializer";
import FrmSharePointRepository from "./FrmSharePointRepository";

type SharePointItem = Record<string, unknown> & { Id?: number };

export default class SharePointFormTemplateRepository
extends FrmSharePointRepository
implements IFormTemplateRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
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
      );
    } else {
      await this.assertNoOtherDraft(template);
      await this.addItem(this.templateListTitle, payload);
    }
    return this.requireTemplate(template.templateCode, template.version);
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const target = await this.requireTemplateItem(templateCode, version);
    if (target.Status !== "Draft") {
      throw new Error("Chỉ có thể phát hành mẫu đang ở trạng thái Bản nháp.");
    }
    await this.updateItemWithEtag(
      this.templateListTitle,
      target.Id as number,
      {
      Status: "Published",
      },
    );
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
      {
      Status: "Archived",
      },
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
    const items = await this.getAllItems<SharePointItem>(
      this.fieldListTitle,
      {
        select: FORM_FIELD_SELECT,
        filter: `${FORM_FIELD_FIELDS.templateId}Id eq ${template.Id}`,
        top: 500,
      },
      signal,
    );
    return items.map(mapFormFieldItem);
  }

  public async saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    const template = await this.requireTemplateItem(templateCode, version);
    if (template.Status !== "Draft") {
      throw new Error("Chỉ có thể cấu hình trường cho mẫu Bản nháp.");
    }
    const stored = await this.getAllItems<SharePointItem>(
      this.fieldListTitle,
      {
        select: FORM_FIELD_SELECT,
        filter: `${FORM_FIELD_FIELDS.templateId}Id eq ${template.Id}`,
        top: 500,
      },
    );
    const desiredCodes: Record<string, boolean> = {};
    for (const field of fields) {
      const normalizedCode = field.fieldCode.trim().toUpperCase();
      desiredCodes[normalizedCode] = true;
      const existing = stored.find((item) =>
        String(item[FORM_FIELD_FIELDS.fieldCode] || "")
          .trim().toUpperCase() === normalizedCode);
      const payload = serializeFormField(field, template.Id as number);
      if (existing?.Id) {
        await this.updateItemWithEtag(
          this.fieldListTitle,
          existing.Id,
          payload,
        );
      } else {
        await this.addItem(this.fieldListTitle, payload);
      }
    }
    for (const item of stored) {
      const code = String(item[FORM_FIELD_FIELDS.fieldCode] || "")
        .trim().toUpperCase();
      if (item.Id && !desiredCodes[code]) {
        await this.deleteItem(this.fieldListTitle, item.Id);
      }
    }
    return this.getFields(templateCode, version);
  }

  private async assertNoOtherDraft(
    template: IFormTemplateVersion,
  ): Promise<void> {
    const result = await this.getItems<SharePointItem>(
      this.templateListTitle,
      {
        select: ["Id"],
        filter: [
          equalsText("TemplateCode", template.templateCode),
          equalsText("Status", "Draft"),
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
    return result.items[0];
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

  private get templateListTitle(): string {
    return requireFrmListTitle(
      FRM_LISTS.formTemplates,
      "TSS_FORM_TEMPLATES_LIST_TITLE",
    );
  }

  private get fieldListTitle(): string {
    return requireFrmListTitle(
      FRM_LISTS.formFields,
      "TSS_FORM_FIELDS_LIST_TITLE",
    );
  }
}
