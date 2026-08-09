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
import type { IIntakeRequestRepository } from "../models/IIntakeRepositories";
import { IntakeODataMapper } from "../helpers/IntakeODataMapper";
import { IntakeFilterHelper } from "../helpers/IntakeFilterHelper";
import { IntakeCommandRepository } from "./IntakeCommandRepository";

export const MOCK_INTAKE_REQUESTS: readonly IIntakeRequest[] = [];

export class IntakeRequestRepository extends ListRepository implements IIntakeRequestRepository {
  private isMockMode: boolean = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "mock";
  private localState: IIntakeRequest[] = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "mock" ? [...MOCK_INTAKE_REQUESTS] : [];
  
  private commandRepo: IntakeCommandRepository;

  public getLocalState() {
    return this.localState;
  }

  public constructor(context?: WebPartContext) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
    this.commandRepo = new IntakeCommandRepository(this, this.context, this.localState);
  }

  public async getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]> {
    if (!this.context || !this.context.spHttpClient) {
      return this.filterLocalRequests(filter);
    }

    let items: Record<string, unknown>[] = [];
    const severityLookupMap: Record<string, { code?: string; level?: string }> = {};

    try {
      const sevListRes = await this.getItems<Record<string, unknown>>("TSS_Severity", { top: 100 });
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

    if (this.isMockMode) {
      const existingIds = new Set(mapped.map((m) => m.id));
      const existingCodes = new Set(mapped.map((m) => m.intakeCode));
      const extraLocalItems = this.localState.filter((local) => !existingIds.has(local.id) && !existingCodes.has(local.intakeCode));
      const combined = [...extraLocalItems, ...mapped];
      return IntakeFilterHelper.filterList(combined, filter);
    }

    return IntakeFilterHelper.filterList(mapped, filter);
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    if (this.isMockMode) {
      return this.localState.find((req) => req.id === id);
    }
    const all = await this.getIntakeRequests({ id });
    return all.find((req) => req.id === id);
  }

  public async acknowledgeIntake(id: number): Promise<void> {
    return this.commandRepo.acknowledgeIntake(id);
  }

  public async updateIntakeRequest(id: number, payload: import("../models/IIntakeRequest").IIntakeUpdatePayload): Promise<void> {
    return this.commandRepo.updateIntakeRequest(id, payload);
  }

  public async submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest> {
    return this.commandRepo.submitQuickIntake(payload);
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    return this.commandRepo.convertIntakeToTicket(payload);
  }

  public async autoConvertIntake(payload: IIntakeConvertPayload): Promise<void> {
    return this.commandRepo.autoConvertIntake(payload);
  }

  public async rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void> {
    return this.commandRepo.rejectIntakeRequest(payload);
  }

  public async markIntakeAsTicketCreated(intakeId: number, ticketId: number): Promise<void> {
    return this.commandRepo.markIntakeAsTicketCreated(intakeId, ticketId);
  }

  private filterLocalRequests(filter?: IIntakeFilter): readonly IIntakeRequest[] {
    return IntakeFilterHelper.filterList(this.localState, filter);
  }
}
