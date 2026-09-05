import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_VENDOR_COMM_PROFILES_LIST_TITLE,
} from "@config/EnvConfig";

import type { IVendorCommunicationProfileRepository } from "../contracts/TicketCommunicationPorts";
import type { IVendorCommunicationProfile } from "../contracts/TicketCommunicationContracts";
import { PROFILE_EXPAND, PROFILE_SELECT } from "../config/ticketCommunicationSharePointSchema";
import { mapVendorCommunicationProfile } from "./TicketCommunicationMapper";
import { TicketCommunicationQueryBuilder } from "./TicketCommunicationQueryBuilder";
import { serializeVendorProfile } from "./TicketCommunicationSerializer";
import { SharePointCommunicationRepositoryBase } from "./SharePointCommunicationRepositoryBase";

export class SharePointVendorCommunicationProfileRepository extends SharePointCommunicationRepositoryBase implements IVendorCommunicationProfileRepository {
  private readonly query = new TicketCommunicationQueryBuilder();

  public constructor(context: WebPartContext, targetSiteUrl: string = ENV_TSS_TARGET_SITE_URL) {
    super(context, targetSiteUrl);
  }

  public async getById(id: number): Promise<IVendorCommunicationProfile | undefined> {
    const row = await this.getItemById<Record<string, unknown>>(this.listTitle(), id, {
      select: PROFILE_SELECT.slice(), expand: PROFILE_EXPAND.slice(),
    });
    return row ? mapVendorCommunicationProfile(row) : undefined;
  }

  public async listActiveByVendorId(vendorId: number): Promise<readonly IVendorCommunicationProfile[]> {
    const rows = await this.getAllItems<Record<string, unknown>>(this.listTitle(), {
      select: PROFILE_SELECT.slice(), expand: PROFILE_EXPAND.slice(),
      filter: this.query.and(this.query.byNumberLookup("VendorId", vendorId), "IsActive eq 1"),
      top: 200, orderBy: [{ field: "Priority", ascending: false }],
    });
    return rows.map(mapVendorCommunicationProfile);
  }

  public async save(input: Omit<IVendorCommunicationProfile, "id" | "version"> & { readonly id?: number; readonly expectedVersion?: string }): Promise<IVendorCommunicationProfile> {
    const payload = serializeVendorProfile(input);
    if (input.id) {
      if (!input.expectedVersion) throw new Error("Thiếu phiên bản cấu hình email hãng.");
      await this.mergeWithEtag(this.listTitle(), input.id, payload, input.expectedVersion);
      const updated = await this.getById(input.id);
      if (!updated) throw new Error("Không thể đọc lại cấu hình email hãng.");
      return updated;
    }
    const id = await this.addWithoutRetry(this.listTitle(), payload);
    if (!id) throw new Error("Không thể xác định cấu hình email hãng vừa tạo.");
    const created = await this.getById(id);
    if (!created) throw new Error("Không thể đọc lại cấu hình email hãng vừa tạo.");
    return created;
  }

  private listTitle(): string {
    if (!ENV_TSS_VENDOR_COMM_PROFILES_LIST_TITLE) throw new Error("Chưa cấu hình danh sách profile email hãng.");
    return ENV_TSS_VENDOR_COMM_PROFILES_LIST_TITLE;
  }
}
