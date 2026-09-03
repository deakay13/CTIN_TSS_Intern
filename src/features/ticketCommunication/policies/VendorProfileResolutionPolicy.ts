import type { ITicketCommunicationTicketSnapshot, IVendorCommunicationProfile } from "../contracts/TicketCommunicationContracts";

export type VendorProfileResolution =
  | { readonly state: "Resolved"; readonly profile: IVendorCommunicationProfile }
  | { readonly state: "NotFound"; readonly reason: string }
  | { readonly state: "Ambiguous"; readonly profiles: readonly IVendorCommunicationProfile[]; readonly reason: string };

export class VendorProfileResolutionPolicy {
  public resolve(
    profiles: readonly IVendorCommunicationProfile[],
    ticket: ITicketCommunicationTicketSnapshot,
    nowIso: string,
  ): VendorProfileResolution {
    const now = Date.parse(nowIso);
    if (!Number.isFinite(now)) return { state: "NotFound", reason: "Thời điểm đối chiếu profile không hợp lệ." };
    const candidates = profiles
      .filter((profile) => profile.isActive && this.isEffective(profile, now) && this.scopeScore(profile, ticket) >= 0)
      .map((profile) => ({ profile, score: this.scopeScore(profile, ticket) }))
      .sort((left, right) => right.score - left.score || right.profile.priority - left.profile.priority || left.profile.profileKey.localeCompare(right.profile.profileKey));
    if (!candidates.length) return { state: "NotFound", reason: "Không tìm thấy cấu hình email hãng phù hợp với phạm vi phiếu." };
    const best = candidates[0];
    const tied = candidates.filter((item) => item.score === best.score && item.profile.priority === best.profile.priority);
    if (tied.length > 1) {
      return { state: "Ambiguous", profiles: tied.map((item) => item.profile), reason: "Có nhiều cấu hình email hãng cùng mức ưu tiên." };
    }
    return { state: "Resolved", profile: best.profile };
  }

  private isEffective(profile: IVendorCommunicationProfile, now: number): boolean {
    const from = profile.effectiveFrom ? Date.parse(profile.effectiveFrom) : undefined;
    const to = profile.effectiveTo ? Date.parse(profile.effectiveTo) : undefined;
    if ((from !== undefined && !Number.isFinite(from)) || (to !== undefined && !Number.isFinite(to))) return false;
    return (from === undefined || from <= now) && (to === undefined || now < to);
  }

  private scopeScore(profile: IVendorCommunicationProfile, ticket: ITicketCommunicationTicketSnapshot): number {
    if (profile.scopeType === "Global") return 0;
    const profileKey = (profile.scopeKey || "").trim().toLowerCase();
    if (!profileKey) return -1;
    if (profile.scopeType === "Region") return profileKey === (ticket.regionKey || "").trim().toLowerCase() ? 10 : -1;
    if (profile.scopeType === "Project") return profileKey === (ticket.projectKey || String(ticket.projectId || "")).trim().toLowerCase() ? 30 : -1;
    return profileKey === (ticket.serviceKey || "").trim().toLowerCase() ? 20 : -1;
  }
}
