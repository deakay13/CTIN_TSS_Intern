import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_COMM_MESSAGES_LIST_TITLE,
} from "@config/EnvConfig";

import type { ITicketCommunicationMessageRepository } from "../contracts/TicketCommunicationPorts";
import type {
  ICommunicationMessagePage,
  ICommunicationMessagePageInput,
  ICreateCommunicationMessageRecord,
  ITicketCommunicationMessage,
  IUpdateCommunicationArchiveRecord,
  IUpdateCommunicationDeliveryRecord,
} from "../contracts/TicketCommunicationContracts";
import { MESSAGE_EXPAND, MESSAGE_SELECT } from "../config/ticketCommunicationSharePointSchema";
import { mapCommunicationMessage } from "./TicketCommunicationMapper";
import { TicketCommunicationQueryBuilder } from "./TicketCommunicationQueryBuilder";
import { serializeArchivePatch, serializeDeliveryPatch, serializeMessageCreate } from "./TicketCommunicationSerializer";
import { SharePointCommunicationRepositoryBase } from "./SharePointCommunicationRepositoryBase";

export class SharePointCommunicationMessageRepository extends SharePointCommunicationRepositoryBase implements ITicketCommunicationMessageRepository {
  private readonly query = new TicketCommunicationQueryBuilder();

  public constructor(context: WebPartContext, targetSiteUrl: string = ENV_TSS_TARGET_SITE_URL) {
    super(context, targetSiteUrl);
  }

  public getByMessageKey(messageKey: string): Promise<ITicketCommunicationMessage | undefined> {
    return this.single(this.query.byText("MessageKey", messageKey), "MessageKey");
  }

  public getByIdempotencyKey(idempotencyKey: string): Promise<ITicketCommunicationMessage | undefined> {
    return this.single(this.query.byText("IdempotencyKey", idempotencyKey), "IdempotencyKey");
  }

  public findByInternetMessageId(internetMessageId: string): Promise<ITicketCommunicationMessage | undefined> {
    return this.single(this.query.byText("InternetMessageId", internetMessageId), "InternetMessageId");
  }

  public async listByThreadId(input: ICommunicationMessagePageInput): Promise<ICommunicationMessagePage> {
    const result = input.continuationToken
      ? await this.getItemsByUrl<Record<string, unknown>>(input.continuationToken)
      : await this.getItems<Record<string, unknown>>(this.listTitle(), {
          select: MESSAGE_SELECT.slice(), expand: MESSAGE_EXPAND.slice(),
          filter: this.query.byNumberLookup("ThreadId", input.threadId),
          top: this.query.pageSize(input.pageSize), orderBy: [{ field: "Created", ascending: false }],
        });
    return { items: result.items.map(mapCommunicationMessage), continuationToken: result.nextLink };
  }

  public async create(input: ICreateCommunicationMessageRecord): Promise<ITicketCommunicationMessage> {
    const duplicate = await this.getByIdempotencyKey(input.idempotencyKey);
    if (duplicate) return duplicate;
    try {
      const id = await this.addWithoutRetry(this.listTitle(), serializeMessageCreate(input));
      const created = id ? await this.getById(id) : await this.getByMessageKey(input.messageKey);
      if (!created) throw new Error("Không thể đọc lại email Communication sau khi tạo.");
      return created;
    } catch (error) {
      const reconciled = await this.getByIdempotencyKey(input.idempotencyKey);
      if (reconciled) return reconciled;
      throw error;
    }
  }

  public updateDelivery(input: IUpdateCommunicationDeliveryRecord): Promise<ITicketCommunicationMessage> {
    return this.patch(input.id, input.expectedVersion, serializeDeliveryPatch(input));
  }

  public updateArchive(input: IUpdateCommunicationArchiveRecord): Promise<ITicketCommunicationMessage> {
    return this.patch(input.id, input.expectedVersion, serializeArchivePatch(input));
  }

  private async getById(id: number): Promise<ITicketCommunicationMessage | undefined> {
    const row = await this.getItemById<Record<string, unknown>>(this.listTitle(), id, {
      select: MESSAGE_SELECT.slice(), expand: MESSAGE_EXPAND.slice(),
    });
    return row ? mapCommunicationMessage(row) : undefined;
  }

  private async patch(id: number, version: string, payload: Record<string, unknown>): Promise<ITicketCommunicationMessage> {
    await this.mergeWithEtag(this.listTitle(), id, payload, version);
    const updated = await this.getById(id);
    if (!updated) throw new Error("Không thể đọc lại email Communication sau khi cập nhật.");
    return updated;
  }

  private async single(filter: string, key: string): Promise<ITicketCommunicationMessage | undefined> {
    const result = await this.getItems<Record<string, unknown>>(this.listTitle(), {
      select: MESSAGE_SELECT.slice(), expand: MESSAGE_EXPAND.slice(), filter, top: 2,
    });
    if (result.items.length > 1) throw new Error(`Phát hiện nhiều email Communication trùng ${key}.`);
    return result.items[0] ? mapCommunicationMessage(result.items[0]) : undefined;
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_COMM_MESSAGES_LIST_TITLE) throw new Error("Chưa cấu hình danh sách email Communication.");
    return ENV_TSS_TICKET_COMM_MESSAGES_LIST_TITLE;
  }
}
