import type { ITicketChannel, ITicketChannelDraft } from "../../models/ITicketChannel";

export interface ITicketChannelRepository {
  listAll(): Promise<readonly ITicketChannel[]>;
  listActive(): Promise<readonly ITicketChannel[]>;
  findById(id: number): Promise<ITicketChannel | undefined>;
  findByCode(code: string): Promise<ITicketChannel | undefined>;
  isReferenced(id: number): Promise<boolean>;
  create(draft: ITicketChannelDraft): Promise<ITicketChannel>;
  update(id: number, draft: ITicketChannelDraft, expectedEtag?: string): Promise<ITicketChannel>;
}
