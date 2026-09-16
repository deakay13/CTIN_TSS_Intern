import type { ITicketChannel, ITicketChannelDraft } from "../models/ITicketChannel";
import type { ITicketChannelRepository } from "../repositories/interfaces/ITicketChannelRepository";

const DEFAULT_CHANNELS: readonly ITicketChannel[] = [
  { id: 1, code: "Email", label: "Email", isActive: true, sortOrder: 10, isSystem: true, etag: '"1"' },
  { id: 2, code: "Hotline", label: "Hotline", isActive: true, sortOrder: 20, isSystem: false, etag: '"1"' },
];

export default class InMemoryTicketChannelRepository implements ITicketChannelRepository {
  private items: ITicketChannel[];
  private nextId: number;

  public constructor(seed: readonly ITicketChannel[] = DEFAULT_CHANNELS) {
    this.items = seed.map((item) => ({ ...item }));
    this.nextId = Math.max(0, ...this.items.map((item) => item.id)) + 1;
  }

  public async listAll(): Promise<readonly ITicketChannel[]> {
    return this.items.slice().sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
  }

  public async listActive(): Promise<readonly ITicketChannel[]> {
    return (await this.listAll()).filter((item) => item.isActive);
  }

  public async findById(id: number): Promise<ITicketChannel | undefined> {
    return this.items.find((item) => item.id === id);
  }

  public async findByCode(code: string): Promise<ITicketChannel | undefined> {
    const normalized = code.trim().toLocaleLowerCase();
    return this.items.find((item) => item.code.toLocaleLowerCase() === normalized);
  }

  public async isReferenced(_id: number): Promise<boolean> {
    return false;
  }

  public async create(draft: ITicketChannelDraft): Promise<ITicketChannel> {
    const created: ITicketChannel = { ...draft, id: this.nextId++, etag: '"1"' };
    this.items.push(created);
    return created;
  }

  public async update(id: number, draft: ITicketChannelDraft, expectedEtag?: string): Promise<ITicketChannel> {
    const index = this.items.findIndex((item) => item.id === id);
    if (index < 0) throw new Error("Kênh tiếp nhận không còn tồn tại.");
    const current = this.items[index];
    if (expectedEtag && current.etag && expectedEtag !== current.etag) {
      throw new Error("Dữ liệu đã được người khác cập nhật. Vui lòng tải lại.");
    }
    const version = Number((current.etag || '"0"').replace(/\D/g, "")) + 1;
    const updated: ITicketChannel = { ...draft, id, etag: `"${version}"` };
    this.items[index] = updated;
    return updated;
  }
}
