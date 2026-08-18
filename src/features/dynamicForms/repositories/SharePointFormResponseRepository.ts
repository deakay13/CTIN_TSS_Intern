import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IFormResponseRepository } from "../contracts/IFormResponseRepository";
import type { IFormResponse } from "../models/formResponse";
import {
  FORM_RESPONSE_FIELDS,
  FORM_RESPONSE_EXPAND,
  FORM_RESPONSE_SELECT,
  FRM_LISTS,
  requireFrmListTitle,
} from "./frmSharePointSchema";
import { mapFormResponseItem } from "./mappers/formResponseMapper";
import { serializeFormResponse } from "./serializers/formResponseSerializer";
import FrmSharePointRepository from "./FrmSharePointRepository";

type SharePointItem = Record<string, unknown>;

export default class SharePointFormResponseRepository
extends FrmSharePointRepository
implements IFormResponseRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async create(response: IFormResponse): Promise<IFormResponse> {
    const created = await this.addItem<SharePointItem>(
      this.listTitle,
      serializeFormResponse(response),
    );
    if (typeof created.Id !== "number") {
      throw new Error("SharePoint không trả về định danh phản hồi vừa tạo.");
    }
    let stored: SharePointItem | undefined;
    try {
      stored = await this.getItemById<SharePointItem>(
        this.listTitle,
        created.Id,
        { select: FORM_RESPONSE_SELECT, expand: FORM_RESPONSE_EXPAND },
      );
    } catch (_error) {
      // The server already acknowledged the add. Return the immutable input
      // rather than creating a duplicate on a client retry.
      return { ...response, id: String(created.Id) };
    }
    if (!stored) return { ...response, id: String(created.Id) };
    // Mapping a present row is a schema contract failure and must remain visible.
    return mapFormResponseItem(stored);
  }

  public async listByTicket(
    ticketId: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormResponse[]> {
    const items = await this.getAllItems<SharePointItem>(
      this.listTitle,
      {
        select: FORM_RESPONSE_SELECT,
        expand: FORM_RESPONSE_EXPAND,
        filter: `${FORM_RESPONSE_FIELDS.ticketId}Id eq ${ticketId}`,
        top: 500,
      },
      signal,
    );
    return items.map(mapFormResponseItem);
  }

  private get listTitle(): string {
    return requireFrmListTitle(
      FRM_LISTS.formResponses,
      "TSS_FORM_RESPONSES_LIST_TITLE",
    );
  }
}
