import type {
  ITicketCommunicationMessageRepository,
  ITicketCommunicationThreadRepository,
  IVendorCommunicationProfileRepository,
} from "../../contracts/TicketCommunicationPorts";
import type {
  ICommunicationMessagePage,
  ICommunicationMessagePageInput,
  ICreateCommunicationMessageRecord,
  ICreateCommunicationThreadRecord,
  ITicketCommunicationMessage,
  ITicketCommunicationThread,
  IUpdateCommunicationArchiveRecord,
  IUpdateCommunicationDeliveryRecord,
  IUpdateCommunicationThreadRecord,
  IVendorCommunicationProfile,
} from "../../contracts/TicketCommunicationContracts";
import { TicketCommunicationError } from "../../contracts/TicketCommunicationContracts";
import { CommunicationThreadPolicy } from "../../policies/CommunicationThreadPolicy";

const version = (value: number): string => `W/\"${value}\"`;

export class InMemoryCommunicationThreadRepository implements ITicketCommunicationThreadRepository {
  private readonly rows: ITicketCommunicationThread[] = [];
  private readonly revisions = new Map<number, number>();
  private sequence = 0;
  private readonly policy = new CommunicationThreadPolicy();

  public async getById(id: number): Promise<ITicketCommunicationThread | undefined> { return this.rows.find((row) => row.id === id); }
  public async getByThreadKey(threadKey: string): Promise<ITicketCommunicationThread | undefined> { return this.rows.find((row) => row.threadKey === threadKey); }
  public async getCustomerByTicketId(ticketId: number): Promise<ITicketCommunicationThread | undefined> { return this.rows.find((row) => row.ticketId === ticketId && row.audience === "Customer"); }
  public async listByTicketId(ticketId: number): Promise<readonly ITicketCommunicationThread[]> { return this.rows.filter((row) => row.ticketId === ticketId); }
  public async getVendorByRmaCaseId(rmaCaseId: number, ticketId: number): Promise<ITicketCommunicationThread | undefined> { return this.rows.find((row) => row.ticketId === ticketId && row.audience === "Vendor" && row.rmaCaseId === rmaCaseId); }

  public async create(input: ICreateCommunicationThreadRecord): Promise<ITicketCommunicationThread> {
    const duplicate = this.rows.find((row) => row.idempotencyKey === input.idempotencyKey);
    if (duplicate) return duplicate;
    this.policy.assertCreate(input, this.rows.filter((row) => row.ticketId === input.ticketId));
    const id = ++this.sequence;
    const row: ITicketCommunicationThread = input.audience === "Customer"
      ? {
          id, version: version(1), threadKey: input.threadKey, ticketId: input.ticketId,
          audience: "Customer", senderMailbox: input.senderMailbox, vendorSrNumber: input.vendorSrNumber,
          status: input.status, hasNewInbound: false, idempotencyKey: input.idempotencyKey,
        }
      : {
          id, version: version(1), threadKey: input.threadKey, ticketId: input.ticketId,
          audience: "Vendor", vendorId: input.vendorId as number, mailboxProfileId: input.mailboxProfileId as number,
          senderMailbox: input.senderMailbox, rmaCaseId: input.rmaCaseId, vendorSrNumber: input.vendorSrNumber,
          status: input.status, hasNewInbound: false, idempotencyKey: input.idempotencyKey,
        };
    this.rows.push(row);
    this.revisions.set(id, 1);
    return row;
  }

  public async update(input: IUpdateCommunicationThreadRecord): Promise<ITicketCommunicationThread> {
    const index = this.rows.findIndex((row) => row.id === input.id);
    if (index < 0) throw new TicketCommunicationError("TKT_COMM_THREAD_NOT_FOUND", "Không tìm thấy luồng trao đổi.");
    const current = this.rows[index];
    if (current.version !== input.expectedVersion) throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Luồng đã được cập nhật.");
    const revision = (this.revisions.get(input.id) || 1) + 1;
    const updated = { ...current, ...input, version: version(revision) } as ITicketCommunicationThread;
    this.rows[index] = updated;
    this.revisions.set(input.id, revision);
    return updated;
  }
}

export class InMemoryCommunicationMessageRepository implements ITicketCommunicationMessageRepository {
  private readonly rows: ITicketCommunicationMessage[] = [];
  private sequence = 0;

  public async getByMessageKey(key: string): Promise<ITicketCommunicationMessage | undefined> { return this.rows.find((row) => row.messageKey === key); }
  public async getByIdempotencyKey(key: string): Promise<ITicketCommunicationMessage | undefined> { return this.rows.find((row) => row.idempotencyKey === key); }
  public async findByInternetMessageId(id: string): Promise<ITicketCommunicationMessage | undefined> { return this.rows.find((row) => row.internetMessageId === id); }
  public async listByThreadId(input: ICommunicationMessagePageInput): Promise<ICommunicationMessagePage> {
    const size = Math.min(Math.max(input.pageSize || 50, 1), 200);
    const offset = Number(input.continuationToken || 0);
    const all = this.rows.filter((row) => row.threadId === input.threadId).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    return { items: all.slice(offset, offset + size), continuationToken: offset + size < all.length ? String(offset + size) : undefined };
  }
  public async create(input: ICreateCommunicationMessageRecord): Promise<ITicketCommunicationMessage> {
    const duplicate = await this.getByIdempotencyKey(input.idempotencyKey);
    if (duplicate) return duplicate;
    const row: ITicketCommunicationMessage = {
      ...input, id: ++this.sequence, version: version(1), threadKey: `thread-${input.threadId}`,
      attachments: [], archiveRetryCount: 0, sentAt: undefined,
      receivedAt: input.direction === "Inbound" ? input.occurredAt : undefined,
    };
    this.rows.push(row);
    return row;
  }
  public async updateDelivery(input: IUpdateCommunicationDeliveryRecord): Promise<ITicketCommunicationMessage> { return this.patch(input.id, input.expectedVersion, input); }
  public async updateArchive(input: IUpdateCommunicationArchiveRecord): Promise<ITicketCommunicationMessage> { return this.patch(input.id, input.expectedVersion, input); }
  private async patch(id: number, expectedVersion: string, patch: Partial<ITicketCommunicationMessage>): Promise<ITicketCommunicationMessage> {
    const index = this.rows.findIndex((row) => row.id === id);
    if (index < 0) throw new Error("Không tìm thấy email Communication.");
    if (this.rows[index].version !== expectedVersion) throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Email đã được cập nhật.");
    const updated = { ...this.rows[index], ...patch, version: version(Number(this.rows[index].version.replace(/\D/g, "")) + 1) };
    this.rows[index] = updated;
    return updated;
  }
}

export class InMemoryVendorCommunicationProfileRepository implements IVendorCommunicationProfileRepository {
  private readonly rows: IVendorCommunicationProfile[] = [];
  private sequence = 0;
  public async getById(id: number): Promise<IVendorCommunicationProfile | undefined> { return this.rows.find((row) => row.id === id); }
  public async listActiveByVendorId(vendorId: number): Promise<readonly IVendorCommunicationProfile[]> { return this.rows.filter((row) => row.vendorId === vendorId && row.isActive); }
  public async save(input: Omit<IVendorCommunicationProfile, "id" | "version"> & { readonly id?: number; readonly expectedVersion?: string }): Promise<IVendorCommunicationProfile> {
    if (input.id) {
      const index = this.rows.findIndex((row) => row.id === input.id);
      if (index < 0) throw new Error("Không tìm thấy profile.");
      if (this.rows[index].version !== input.expectedVersion) throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Profile đã được cập nhật.");
      const row = { ...input, id: input.id, version: version(Number(this.rows[index].version.replace(/\D/g, "")) + 1) } as IVendorCommunicationProfile;
      this.rows[index] = row;
      return row;
    }
    const row = { ...input, id: ++this.sequence, version: version(1) } as IVendorCommunicationProfile;
    this.rows.push(row);
    return row;
  }
}
