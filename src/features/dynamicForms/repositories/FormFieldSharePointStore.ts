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

export interface IFormFieldSaveResult {
  fields: readonly IFormFieldDefinition[];
  changed: boolean;
}

const hasSameFieldPayload = (
  item: SharePointItem,
  payload: Record<string, unknown>,
  templateId: number,
): boolean => {
  const storedPayload = serializeFormField(mapFormFieldItem(item), templateId);
  return Object.keys(payload).every((key) =>
    JSON.stringify(storedPayload[key]) === JSON.stringify(payload[key]));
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
  ): Promise<IFormFieldSaveResult> {
    const stored = await this.getAllItems<SharePointItem>(
      this.listTitle,
      {
        select: FORM_FIELD_SELECT,
        filter: `${FORM_FIELD_FIELDS.templateId}Id eq ${templateId}`,
        top: 500,
      },
    );
    let completedOperations = 0;
    let changed = false;
    try {
      for (const field of fields) {
        const normalizedCode = field.fieldCode.trim().toUpperCase();
        const existing = stored.find((item) =>
          String(item[FORM_FIELD_FIELDS.fieldCode] || "")
            .trim().toUpperCase() === normalizedCode);
        const payload = serializeFormField(field, templateId);
        if (existing?.Id) {
          if (hasSameFieldPayload(existing, payload, templateId)) continue;
          await this.updateItemWithEtag(
            this.listTitle,
            existing.Id,
            payload,
            this.getItemEtag(existing),
          );
        } else {
          await this.addItem(this.listTitle, payload);
        }
        changed = true;
        completedOperations += 1;
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Lỗi không xác định.";
      throw new Error(
        `Lưu cấu hình trường bị gián đoạn sau ${completedOperations} thao tác. ` +
        `Hãy tải lại để đối soát dữ liệu. ${detail}`,
      );
    }
    return {
      fields: await this.listByTemplateId(templateId),
      changed,
    };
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
