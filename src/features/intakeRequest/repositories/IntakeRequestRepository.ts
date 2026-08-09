import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_DATA_SOURCE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type {
  IIntakeConvertPayload,
  IIntakeFilter,
  IIntakeRejectPayload,
  IIntakeRequest,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";
import type { IIntakeQueryRepository } from "../models/IIntakeRepositories";
import { IntakeODataMapper } from "../helpers/IntakeODataMapper";
import { IntakeFilterHelper } from "../helpers/IntakeFilterHelper";

export const MOCK_INTAKE_REQUESTS: readonly IIntakeRequest[] = [];

export class IntakeRequestRepository extends ListRepository implements IIntakeQueryRepository {
  public constructor(context?: WebPartContext) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
  }

  public async getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]> {
    if (!this.context || !this.context.spHttpClient) {
      return [];
    }

    let items: Record<string, unknown>[] = [];
    const severityLookupMap: Record<string, { code?: string; level?: string }> = {};

    try {
      const sevListRes = await this.getItems<Record<string, unknown>>("TSS_Severity", { top: 100, select: ["Id", "Title", "SeverityCode", "Level"] });
      if (sevListRes && sevListRes.items) {
        for (const sItem of sevListRes.items) {
          const sId = sItem.Id !== undefined && sItem.Id !== null ? String(sItem.Id) : "";
          const sCode = String(sItem.SeverityCode || sItem.Title || "").trim();
          const sLevel = String(sItem.Level || sItem.SeverityName || sItem.Title || "").trim();
          if (sId) severityLookupMap[sId] = { code: sCode, level: sLevel };
          if (sCode) severityLookupMap[sCode] = { code: sCode, level: sLevel };
        }
      }
    } catch (sevErr) {
      console.warn("[IntakeRepository] Unable to pre-fetch TSS_Severity list:", sevErr);
    }

    try {
      const queryOptions: import("@core/models/IListQuery").IListQueryOptions = {
        top: 100,
        select: ["*", "ConfirmedTicketId/Id", "ConfirmedTicketId/Title", "ConfirmedTicketId/TicketCode"],
        expand: ["ConfirmedTicketId"]
      };
      if (filter && filter.id) queryOptions.filter = `Id eq ${filter.id}`;
      const queryResult = await this.getAllItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, queryOptions);
      items = queryResult || [];
    } catch (err) {
      console.error("[IntakeRepository] Error fetching TSS_IntakeRequests from SharePoint:", err);
      throw new Error(`Lỗi tải danh sách Intake từ SharePoint: ${err instanceof Error ? err.message : String(err)}`);
    }

    const mapped: IIntakeRequest[] = IntakeODataMapper.mapODataToIntakeRequests(items, severityLookupMap);

    return IntakeFilterHelper.filterList(mapped, filter);
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    const all = await this.getIntakeRequests({ id });
    return all.find((req) => req.id === id);
  }

  public async checkDuplicateIntake(source: string, subject: string, content: string): Promise<boolean> {
    try {
      const recentFilter = `Source eq '${source}' and Subject eq '${subject}'`;
      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, { 
        filter: recentFilter, top: 1 
      });
      return queryResult.items.length > 0;
    } catch (err) {
      console.warn("Could not check duplicate intake", err);
      return false;
    }
  }

  public async getSeverityIdByLevel(level: string): Promise<number | undefined> {
    try {
      const sevListRes = await this.getItems<Record<string, unknown>>("TSS_Severity", { top: 20, select: ["Id", "Title", "SeverityCode", "Level"] });
      if (sevListRes && sevListRes.items) {
        const targetSevStr = level.toLowerCase();
        const matched = sevListRes.items.find((item) => {
          const code = String(item.SeverityCode || "").toLowerCase();
          const lvl = String(item.Level || item.SeverityName || item.Title || "").toLowerCase();
          return lvl === targetSevStr || code === targetSevStr;
        });
        if (matched && matched.Id) return Number(matched.Id);
      }
    } catch (e) {
      console.warn("Could not resolve severity ID", e);
    }
    return undefined;
  }
}
