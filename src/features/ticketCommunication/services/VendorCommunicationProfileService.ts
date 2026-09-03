import type {
  ITicketCommunicationAuthorizationPort,
  IVendorCommunicationMailboxReadinessPort,
  IVendorCommunicationProfileRepository,
} from "../contracts/TicketCommunicationPorts";
import type {
  IApprovedCommunicationMailbox,
  ITicketCommunicationTicketSnapshot,
  IVendorCommunicationProfile,
  IVendorCommunicationProfileSaveResult,
} from "../contracts/TicketCommunicationContracts";
import { TICKET_COMMUNICATION_ACTION_CODES, TicketCommunicationError } from "../contracts/TicketCommunicationContracts";
import { CommunicationRecipientPolicy } from "../policies/CommunicationRecipientPolicy";
import { VendorProfileResolutionPolicy, type VendorProfileResolution } from "../policies/VendorProfileResolutionPolicy";

export class VendorCommunicationProfileService {
  private readonly recipients = new CommunicationRecipientPolicy();
  private readonly resolution = new VendorProfileResolutionPolicy();

  public constructor(
    private readonly profiles: IVendorCommunicationProfileRepository,
    private readonly authorization: ITicketCommunicationAuthorizationPort,
    private readonly mailboxReadiness: IVendorCommunicationMailboxReadinessPort,
  ) {}

  public async resolve(vendorId: number, ticket: ITicketCommunicationTicketSnapshot, nowIso: string): Promise<VendorProfileResolution> {
    return this.resolution.resolve(await this.profiles.listActiveByVendorId(vendorId), ticket, nowIso);
  }

  public async save(input: {
    readonly actorEmail: string;
    readonly ticketScope: ITicketCommunicationTicketSnapshot;
    readonly profile: Omit<IVendorCommunicationProfile, "id" | "version"> & { readonly id?: number; readonly expectedVersion?: string };
  }): Promise<IVendorCommunicationProfileSaveResult> {
    if (!await this.authorization.can({
      actorEmail: input.actorEmail.trim().toLowerCase(),
      action: TICKET_COMMUNICATION_ACTION_CODES.configureProfile,
      ticket: input.ticketScope,
    })) throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Bạn không có quyền cấu hình email hãng.");
    if (!input.profile.profileKey.trim() || !input.profile.profileName.trim() || !Number.isInteger(input.profile.vendorId) || input.profile.vendorId <= 0) {
      throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Profile cần khóa, tên và Vendor hợp lệ.");
    }
    this.assertEffectiveWindow(input.profile.effectiveFrom, input.profile.effectiveTo);
    const to = this.recipients.normalize(input.profile.to.map((item) => item.address), "Profile");
    const toSet = new Set(to.map((item) => item.address));
    const cc = this.recipients.normalize(input.profile.cc.map((item) => item.address), "Profile")
      .filter((item) => !toSet.has(item.address));
    const replyTo = this.recipients.normalize(input.profile.replyTo.map((item) => item.address), "Profile");
    if (!to.length) throw new TicketCommunicationError("TKT_COMM_RECIPIENT_INVALID", "Profile cần ít nhất một địa chỉ To.");
    if (input.profile.scopeType !== "Global" && !input.profile.scopeKey?.trim()) {
      throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Profile theo phạm vi cần ScopeKey.");
    }
    const sender = this.recipients.normalize([input.profile.senderMailbox], "Profile")[0]?.address;
    if (!sender) throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Cần chọn mailbox gửi đã được phê duyệt.");
    const mailbox = await this.mailboxReadiness.getReadiness(sender);
    if (!mailbox.approved) throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Mailbox gửi chưa được Owner phê duyệt.");
    const reasons: string[] = [];
    if (!mailbox.listenerHealthy) reasons.push("Mailbox listener chưa khỏe.");
    if (!mailbox.sendPermissionVerified) reasons.push("Quyền Send As/Send on Behalf chưa được xác minh.");
    if (input.profile.isActive && await this.hasActiveCollision(input.profile)) {
      reasons.push("Có profile active cùng phạm vi và độ ưu tiên.");
    }
    const saved = await this.profiles.save({
      ...input.profile,
      profileKey: input.profile.profileKey.trim(),
      profileName: input.profile.profileName.trim(),
      scopeKey: input.profile.scopeType === "Global" ? undefined : input.profile.scopeKey?.trim(),
      to,
      cc,
      replyTo,
      senderMailbox: sender,
      isActive: input.profile.isActive && reasons.length === 0,
    });
    return { profile: saved, readiness: { ready: reasons.length === 0, reasons } };
  }

  public async listApprovedMailboxes(input: {
    readonly actorEmail: string;
    readonly ticketScope: ITicketCommunicationTicketSnapshot;
  }): Promise<readonly IApprovedCommunicationMailbox[]> {
    if (!await this.authorization.can({
      actorEmail: input.actorEmail.trim().toLowerCase(),
      action: TICKET_COMMUNICATION_ACTION_CODES.configureProfile,
      ticket: input.ticketScope,
    })) throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Bạn không có quyền xem mailbox cấu hình.");
    return this.mailboxReadiness.listApprovedMailboxes();
  }

  private async hasActiveCollision(
    candidate: Omit<IVendorCommunicationProfile, "id" | "version"> & { readonly id?: number },
  ): Promise<boolean> {
    const existing = await this.profiles.listActiveByVendorId(candidate.vendorId);
    return existing.some((profile) => profile.id !== candidate.id
      && profile.scopeType === candidate.scopeType
      && this.scopeKey(profile.scopeType === "Global" ? undefined : profile.scopeKey)
        === this.scopeKey(candidate.scopeType === "Global" ? undefined : candidate.scopeKey)
      && profile.priority === candidate.priority
      && this.windowsOverlap(profile.effectiveFrom, profile.effectiveTo, candidate.effectiveFrom, candidate.effectiveTo));
  }

  private assertEffectiveWindow(from?: string, to?: string): void {
    const start = from ? Date.parse(from) : Number.NEGATIVE_INFINITY;
    const end = to ? Date.parse(to) : Number.POSITIVE_INFINITY;
    if ((from && !Number.isFinite(start)) || (to && !Number.isFinite(end)) || start >= end) {
      throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Khoảng hiệu lực profile không hợp lệ.");
    }
  }

  private windowsOverlap(leftFrom?: string, leftTo?: string, rightFrom?: string, rightTo?: string): boolean {
    const leftStart = leftFrom ? Date.parse(leftFrom) : Number.NEGATIVE_INFINITY;
    const leftEnd = leftTo ? Date.parse(leftTo) : Number.POSITIVE_INFINITY;
    const rightStart = rightFrom ? Date.parse(rightFrom) : Number.NEGATIVE_INFINITY;
    const rightEnd = rightTo ? Date.parse(rightTo) : Number.POSITIVE_INFINITY;
    return leftStart < rightEnd && rightStart < leftEnd;
  }

  private scopeKey(value?: string): string {
    return String(value || "").trim().toLowerCase();
  }
}
