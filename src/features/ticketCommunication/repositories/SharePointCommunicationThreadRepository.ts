import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_COMM_THREADS_LIST_TITLE,
} from "@config/EnvConfig";

import type { ITicketCommunicationThreadRepository } from "../contracts/TicketCommunicationPorts";
import type {
  ICreateCommunicationThreadRecord,
  ITicketCommunicationThread,
  IUpdateCommunicationThreadRecord,
} from "../contracts/TicketCommunicationContracts";
import { THREAD_EXPAND, THREAD_SELECT } from "../config/ticketCommunicationSharePointSchema";
import { CommunicationThreadPolicy } from "../policies/CommunicationThreadPolicy";
import { mapCommunicationThread } from "./TicketCommunicationMapper";
import { TicketCommunicationQueryBuilder } from "./TicketCommunicationQueryBuilder";
import { serializeThreadCreate, serializeThreadPatch } from "./TicketCommunicationSerializer";
import { SharePointCommunicationRepositoryBase } from "./SharePointCommunicationRepositoryBase";

export class SharePointCommunicationThreadRepository extends SharePointCommunicationRepositoryBase implements ITicketCommunicationThreadRepository {
  private readonly query = new TicketCommunicationQueryBuilder();
  private readonly policy = new CommunicationThreadPolicy();

  public constructor(context: WebPartContext, targetSiteUrl: string = ENV_TSS_TARGET_SITE_URL) {
    super(context, targetSiteUrl);
  }

  public async getById(id: number): Promise<ITicketCommunicationThread | undefined> {
    const row = await this.getItemById<Record<string, unknown>>(this.listTitle(), id, {
      select: THREAD_SELECT.slice(), expand: THREAD_EXPAND.slice(),
    });
    return row ? mapCommunicationThread(row) : undefined;
  }

  public getByThreadKey(threadKey: string): Promise<ITicketCommunicationThread | undefined> {
    return this.single(this.query.byText("ThreadKey", threadKey), "ThreadKey");
  }

  public getCustomerByTicketId(ticketId: number): Promise<ITicketCommunicationThread | undefined> {
    return this.single(this.query.and(this.query.byNumberLookup("TicketId", ticketId), "Audience eq 'Customer'") as string, "Customer Ticket");
  }

  public async listByTicketId(ticketId: number): Promise<readonly ITicketCommunicationThread[]> {
    const rows = await this.getAllItems<Record<string, unknown>>(this.listTitle(), {
      select: THREAD_SELECT.slice(), expand: THREAD_EXPAND.slice(),
      filter: this.query.byNumberLookup("TicketId", ticketId), top: 200,
      orderBy: [{ field: "LastMessageAt", ascending: false }],
    });
    return rows.map(mapCommunicationThread);
  }

  public getVendorByRmaCaseId(rmaCaseId: number, ticketId: number): Promise<ITicketCommunicationThread | undefined> {
    return this.single(this.query.and(
      this.query.byNumberLookup("RmaCaseId", rmaCaseId),
      this.query.byNumberLookup("TicketId", ticketId),
      "Audience eq 'Vendor'",
    ) as string, "Vendor RMA");
  }

  public async create(input: ICreateCommunicationThreadRecord): Promise<ITicketCommunicationThread> {
    const duplicate = await this.single(this.query.byText("IdempotencyKey", input.idempotencyKey), "IdempotencyKey");
    if (duplicate) return duplicate;
    this.policy.assertCreate(input, await this.listByTicketId(input.ticketId));
    try {
      const id = await this.addWithoutRetry(this.listTitle(), serializeThreadCreate(input));
      const created = id ? await this.getById(id) : await this.getByThreadKey(input.threadKey);
      if (!created) throw new Error("Không thể đọc lại luồng Communication sau khi tạo.");
      return created;
    } catch (error) {
      const reconciled = await this.single(this.query.byText("IdempotencyKey", input.idempotencyKey), "IdempotencyKey");
      if (reconciled) return reconciled;
      throw error;
    }
  }

  public async update(input: IUpdateCommunicationThreadRecord): Promise<ITicketCommunicationThread> {
    await this.mergeWithEtag(this.listTitle(), input.id, serializeThreadPatch(input), input.expectedVersion);
    const updated = await this.getById(input.id);
    if (!updated) throw new Error("Không thể đọc lại luồng Communication sau khi cập nhật.");
    return updated;
  }

  private async single(filter: string, key: string): Promise<ITicketCommunicationThread | undefined> {
    const result = await this.getItems<Record<string, unknown>>(this.listTitle(), {
      select: THREAD_SELECT.slice(), expand: THREAD_EXPAND.slice(), filter, top: 2,
    });
    if (result.items.length > 1) throw new Error(`Phát hiện nhiều luồng Communication trùng ${key}.`);
    return result.items[0] ? mapCommunicationThread(result.items[0]) : undefined;
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_COMM_THREADS_LIST_TITLE) throw new Error("Chưa cấu hình danh sách luồng Communication.");
    return ENV_TSS_TICKET_COMM_THREADS_LIST_TITLE;
  }
}
