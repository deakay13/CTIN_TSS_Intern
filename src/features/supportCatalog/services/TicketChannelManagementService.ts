import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import type { ITicketChannel, ITicketChannelDraft, ITicketChannelSaveOptions } from "../models/ITicketChannel";
import type { ITicketChannelRepository } from "../repositories/interfaces/ITicketChannelRepository";
import type { IMdmActionAuthorizer } from "./MdmAccessService";
import {
  assertTicketChannelCodeUnique,
  assertTicketChannelMutationAllowed,
  normalizeTicketChannelDraft,
} from "./TicketChannelPolicy";

export default class TicketChannelManagementService {
  public constructor(
    private readonly repository: ITicketChannelRepository,
    private readonly authorizer: IMdmActionAuthorizer,
  ) {}

  public async list(): Promise<readonly ITicketChannel[]> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_VIEW);
    return this.repository.listAll();
  }

  public async save(
    draft: ITicketChannelDraft,
    id?: number,
    options: ITicketChannelSaveOptions = {},
  ): Promise<ITicketChannel> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_VIEW);
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_MANAGE);
    const normalized = normalizeTicketChannelDraft(draft);
    const channels = await this.repository.listAll();
    assertTicketChannelCodeUnique(channels, normalized, id);

    if (id === undefined) {
      const created = await this.repository.create(normalized);
      return (await this.repository.findById(created.id)) || created;
    }

    const current = channels.find((channel) => channel.id === id);
    if (!current) throw new Error("Kênh tiếp nhận không còn tồn tại. Vui lòng tải lại.");
    const referenced = await this.repository.isReferenced(id);
    assertTicketChannelMutationAllowed(
      current,
      normalized,
      referenced,
      options.confirmReferencedDeactivation === true,
    );

    const saved = await this.repository.update(id, normalized, options.expectedEtag || current.etag);
    return (await this.repository.findById(saved.id)) || saved;
  }
}
