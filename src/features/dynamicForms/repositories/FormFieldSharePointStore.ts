import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IFormFieldDefinition } from "../models/formField";
import {
  FORM_FIELD_FIELDS,
  FORM_FIELD_SELECT,
  FRM_LISTS,
  requireFrmListTitle,
} from "./frmSharePointSchema";
import { mapFormFieldItem } from "./mappers/formFieldMapper";
import { serializeFormField } from "./serializers/formFieldSerializer";
import FrmSharePointRepository from "./FrmSharePointRepository";

type SharePointItem = Record<string, unknown> & {
  Id?: number;
  "@odata.etag"?: string;
  __metadata?: { etag?: string };
};

export default class FormFieldSharePointStore
extends FrmSharePointRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async listByTemplateId(
    templateId: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormFieldDefinition[]> {
    const items = await this.getAllItems<SharePointItem>(
      this.listTitle,
      {
        select: FORM_FIELD_SELECT,
        filter: `${FORM_FIELD_FIELDS.templateId}Id eq ${templateId}`,
        top: 500,
      },
      signal,
    );
    return items.map(mapFormFieldItem);
  }

  public async saveByTemplateId(
    templateId: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    const stored = await this.getAllItems<SharePointItem>(
      this.listTitle,
      {
        select: FORM_FIELD_SELECT,
        filter: `${FORM_FIELD_FIELDS.templateId}Id eq ${templateId}`,
        top: 500,
      },
    );
    const desiredCodes: Record<string, boolean> = {};
    let completedOperations = 0;
    try {
      for (const field of fields) {
        const normalizedCode = field.fieldCode.trim().toUpperCase();
        desiredCodes[normalizedCode] = true;
        const existing = stored.find((item) =>
          String(item[FORM_FIELD_FIELDS.fieldCode] || "")
            .trim().toUpperCase() === normalizedCode);
        const payload = serializeFormField(field, templateId);
        if (existing?.Id) {
          await this.updateItemWithEtag(
            this.listTitle,
            existing.Id,
            payload,
            this.getItemEtag(existing),
          );
        } else {
          await this.addItem(this.listTitle, payload);
        }
        completedOperations += 1;
      }
      for (const item of stored) {
        const code = String(item[FORM_FIELD_FIELDS.fieldCode] || "")
          .trim().toUpperCase();
        if (item.Id && !desiredCodes[code]) {
          await this.deleteItem(this.listTitle, item.Id);
          completedOperations += 1;
        }
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Lỗi không xác định.";
      throw new Error(
        `Lưu cấu hình trường bị gián đoạn sau ${completedOperations} thao tác. ` +
        `Hãy tải lại để đối soát dữ liệu. ${detail}`,
      );
    }
    return this.listByTemplateId(templateId);
  }

  private getItemEtag(item: SharePointItem): string | undefined {
    return item["@odata.etag"] || item.__metadata?.etag;
  }

  private get listTitle(): string {
    return requireFrmListTitle(
      FRM_LISTS.formFields,
      "TSS_FORM_FIELDS_LIST_TITLE",
    );
  }
}
