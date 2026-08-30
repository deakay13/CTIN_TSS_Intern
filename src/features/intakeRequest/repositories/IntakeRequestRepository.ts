import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_DATA_SOURCE,
  ENV_TSS_INTAKE_DATA_SOURCE,
  ENV_TSS_INTAKE_BRIDGE_URL,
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

// Diagnostic-only counters/logs to detect duplicate Intake fetches within a
// single page load. Each call to the SharePoint or bridge fetcher logs one
// JSON line to the console; several entries with the same source close in
// time reveal redundant calls (e.g. from list + notification summary both
// requesting the full unfiltered set).
let sharePointIntakeFetchCallCount = 0;
let bridgeIntakeFetchCallCount = 0;
const BRIDGE_REQUEST_TIMEOUT_MS = 750;

export class IntakeRequestRepository extends ListRepository implements IIntakeQueryRepository {
  public constructor(context?: WebPartContext) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
  }

  private async getBridgeIntakeRequests(): Promise<readonly IIntakeRequest[]> {
    const callId = ++bridgeIntakeFetchCallCount;
    const startedAt = performance.now();
    let itemCount = 0;
    let outcome: "success" | "error" = "success";
    try {
    const bridgeUrl = String(ENV_TSS_INTAKE_BRIDGE_URL || "").replace(/\/$/, "");
    if (!bridgeUrl) throw new Error("TSS_INTAKE_BRIDGE_URL chÆ°a Ä‘Æ°á»£c cÃ i Ä‘áº·t");

    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), BRIDGE_REQUEST_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(`${bridgeUrl}/api/intake/requests`, {
        headers: { accept: "application/json" },
        signal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const errorBody = body as { error?: { message?: unknown } };
      throw new Error(String(errorBody?.error?.message || `Bridge tráº£ vá» HTTP ${response.status}`));
    }

    const rawItems = Array.isArray((body as { items?: unknown[] })?.items)
      ? (body as { items: Record<string, unknown>[] }).items
      : [];
    const mapped = IntakeODataMapper.mapODataToIntakeRequests(rawItems, {}).map((item) => ({
      ...item,
      id: -Math.abs(item.id),
      recordOrigin: "bridge" as const,
      bridgeIntakeId: item.id,
    }));
    itemCount = mapped.length;
    return mapped;
    } catch (error) {
      outcome = "error";
      throw error;
    } finally {
      console.log(JSON.stringify({
        event: "IntakeFetchCall",
        source: "bridge",
        callId,
        outcome,
        itemCount,
        durationMs: Math.round(performance.now() - startedAt),
        timestamp: new Date().toISOString(),
      }));
    }
  }

  public async removeBridgeIntake(intake: IIntakeRequest): Promise<void> {
    if (intake.recordOrigin !== "bridge") return;
    const bridgeId = Number(intake.bridgeIntakeId || Math.abs(intake.id));
    if (!Number.isSafeInteger(bridgeId) || bridgeId <= 0) return;
    const bridgeUrl = String(ENV_TSS_INTAKE_BRIDGE_URL || "").replace(/\/$/, "");
    if (!bridgeUrl) return;
    const response = await fetch(`${bridgeUrl}/api/intake/requests/${bridgeId}`, { method: "DELETE" });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(String(body?.error?.message || `Bridge cleanup tráº£ vá» HTTP ${response.status}`));
    }
  }

  private async getSharePointIntakeRequests(): Promise<readonly IIntakeRequest[]> {
    const callId = ++sharePointIntakeFetchCallCount;
    const startedAt = performance.now();
    let itemCount = 0;
    let outcome: "success" | "error" | "no-context" = "success";
    try {
    if (!this.context || !this.context.spHttpClient) {
      outcome = "no-context";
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
      console.error("[IntakeRepository] Unable to pre-fetch TSS_Severity list:", sevErr);
    }

    try {
      const queryOptions: import("@core/models/IListQuery").IListQueryOptions = {
        top: 100,
        select: [
          "*", 
          "ConfirmedTicketId/Id", "ConfirmedTicketId/Title", "ConfirmedTicketId/TicketCode",
          "SuggestedCustomerId/Id", "SuggestedCustomerId/CustomerCode", "SuggestedCustomerId/CustomerName",
          // ProjectName is a Note field in the live lookup list and cannot be
          // selected through a lookup expansion. Title remains a valid
          // expanded fallback for the intake display mapper.
          "SuggestedProjectId/Id", "SuggestedProjectId/ProjectCode", "SuggestedProjectId/Title",
          "SuggestedDeviceId/Id", "SuggestedDeviceId/Title", "SuggestedDeviceId/DeviceCode", "SuggestedDeviceId/DeviceName",
          "SuggestedSerial/Id", "SuggestedSerial/Title", "SuggestedSerial/DeviceCode", "SuggestedSerial/SerialNumberNormalized"
        ],
        expand: ["ConfirmedTicketId", "SuggestedCustomerId", "SuggestedProjectId", "SuggestedDeviceId", "SuggestedSerial"],
        orderBy: [{ field: "Created", ascending: false }]
      };
      const queryResult = await this.getAllItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, queryOptions);
      items = queryResult || [];
    } catch (err) {
      console.error("[IntakeRepository] Error fetching TSS_IntakeRequests from SharePoint:", err);
      throw new Error(`Lỗi tải danh sách Intake từ SharePoint: ${err instanceof Error ? err.message : String(err)}`);
    }

    const mapped = IntakeODataMapper.mapODataToIntakeRequests(items, severityLookupMap).map((item) => ({
      ...item,
      recordOrigin: "sharepoint" as const,
    }));
    itemCount = mapped.length;
    return mapped;
    } catch (error) {
      if (outcome === "success") outcome = "error";
      throw error;
    } finally {
      console.log(JSON.stringify({
        event: "IntakeFetchCall",
        source: "sharepoint",
        callId,
        outcome,
        itemCount,
        durationMs: Math.round(performance.now() - startedAt),
        timestamp: new Date().toISOString(),
      }));
    }
  }

  private mergeIntakeRequests(
    bridgeItems: readonly IIntakeRequest[],
    sharePointItems: readonly IIntakeRequest[]
  ): readonly IIntakeRequest[] {
    const merged = new Map<string, IIntakeRequest>();
    const getKey = (item: IIntakeRequest): string => {
      const sourceMessageId = String(item.sourceMessageId || "").trim();
      if (sourceMessageId) return `message:${sourceMessageId}`;

      const intakeCode = String(item.intakeCode || "").trim();
      if (intakeCode) return `code:${String(item.source || "")}:${intakeCode}`;

      // A sender/subject/time combination is not an email identity: the same
      // person can send multiple requests with the same subject. Keep records
      // distinct when the upstream message ID is unavailable.
      if (item.recordOrigin === "bridge") {
        return `bridge:${item.bridgeIntakeId || Math.abs(item.id)}`;
      }
      if (item.recordOrigin === "sharepoint") {
        return `sharepoint:${item.id}`;
      }

      return `record:${item.id}`;
    };

    // SharePoint is the operational source of truth when the same request is
    // present in both stores (for example after an Intake is converted).
    for (const item of bridgeItems) merged.set(getKey(item), item);
    for (const item of sharePointItems) merged.set(getKey(item), item);

    return Array.from(merged.values()).sort((left, right) => {
      const leftTime = Date.parse(left.receivedAt);
      const rightTime = Date.parse(right.receivedAt);
      return (Number.isNaN(rightTime) ? 0 : rightTime) - (Number.isNaN(leftTime) ? 0 : leftTime);
    });
  }

  public async getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]> {
    const dataSource = String(ENV_TSS_INTAKE_DATA_SOURCE || ENV_TSS_DATA_SOURCE).trim().toLowerCase();

    if (dataSource === "bridge") {
      try {
        return IntakeFilterHelper.filterList(await this.getBridgeIntakeRequests(), filter);
      } catch (bridgeError) {
        // The local Telegram bridge is optional. Keep the notification panel
        // usable by falling back to SharePoint instead of turning an empty or
        // unavailable bridge into a page-level error.
        console.warn("[IntakeRepository] Telegram bridge unavailable; falling back to SharePoint.", bridgeError);
        try {
          return IntakeFilterHelper.filterList(await this.getSharePointIntakeRequests(), filter);
        } catch (sharePointError) {
          console.warn("[IntakeRepository] SharePoint Intake source unavailable; showing an empty list.", sharePointError);
          return [];
        }
      }
    }

    if (dataSource === "hybrid" || dataSource === "bridge+sharepoint") {
      const [bridgeResult, sharePointResult] = await Promise.allSettled([
        this.getBridgeIntakeRequests(),
        this.getSharePointIntakeRequests(),
      ]);
      const bridgeItems = bridgeResult.status === "fulfilled" ? bridgeResult.value : [];
      const sharePointItems = sharePointResult.status === "fulfilled" ? sharePointResult.value : [];

      if (bridgeResult.status === "rejected") {
        console.warn("[IntakeRepository] Telegram JSON source unavailable; showing SharePoint data only.", bridgeResult.reason);
      }
      if (sharePointResult.status === "rejected") {
        console.warn("[IntakeRepository] SharePoint source unavailable; showing Telegram JSON data only.", sharePointResult.reason);
      }
      if (bridgeResult.status === "rejected" && sharePointResult.status === "rejected") {
        console.warn("[IntakeRepository] Telegram JSON and SharePoint sources unavailable; showing an empty Intake list.");
        return [];
      }
      if (bridgeResult.status === "rejected" && sharePointResult.status === "rejected") {
        throw new Error("Không thể đọc dữ liệu Intake từ Telegram JSON hoặc SharePoint.");
      }

      return IntakeFilterHelper.filterList(this.mergeIntakeRequests(bridgeItems, sharePointItems), filter);
    }

    return IntakeFilterHelper.filterList(await this.getSharePointIntakeRequests(), filter);
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    const all = await this.getIntakeRequests({ id });
    return all.find((req) => req.id === id);
  }

  public async checkDuplicateIntake(payload: Partial<import("../models/IIntakeRequest").IQuickIntakePayload>): Promise<boolean> {
    try {
      // 1. Ưu tiên kiểm tra theo SourceMessageId (InternetMessageId) nếu có
      if (payload.sourceMessageId && payload.sourceMessageId.trim()) {
        const escapedMsgId = payload.sourceMessageId.trim().replace(/'/g, "''");
        const msgIdFilter = `SourceMessageId eq '${escapedMsgId}'`;
        const msgIdResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, {
          filter: msgIdFilter,
          top: 1,
        });
        // Once the source provides a message ID, it is the identity of this
        // email. Do not fall back to subject/customer matching: the same
        // sender can send a new email with the same subject.
        return Boolean(msgIdResult.items && msgIdResult.items.length > 0);
      }

      if (payload.contentHash && payload.contentHash.trim()) {
        const escapedHash = payload.contentHash.trim().replace(/'/g, "''");
        const hashResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, {
          filter: `ContentHash eq '${escapedHash}'`,
          top: 1,
        });
        return Boolean(hashResult.items && hashResult.items.length > 0);
      }

      // Without either stable email identity, subject matching can reject a
      // legitimate later email from the same sender. Let the email become a
      // separate Intake instead of guessing that it is a duplicate.
      if (String(payload.source || "").trim().toLowerCase() === "email") return false;

      // 2. Kiểm tra theo SourceType + Subject + Các trường liên kết
      const escapedSource = (payload.source || "").replace(/'/g, "''");
      const escapedSubject = (payload.subject || "").replace(/'/g, "''");
      let recentFilter = `SourceType eq '${escapedSource}' and Subject eq '${escapedSubject}'`;

      const suggestedCustomerId = Number(payload.suggestedCustomerRawId);
      if (Number.isSafeInteger(suggestedCustomerId) && suggestedCustomerId > 0) {
        recentFilter += ` and SuggestedCustomerIdId eq ${suggestedCustomerId}`;
      }
      const suggestedProjectId = Number(payload.suggestedProjectRawId);
      if (Number.isSafeInteger(suggestedProjectId) && suggestedProjectId > 0) {
        recentFilter += ` and SuggestedProjectIdId eq ${suggestedProjectId}`;
      }
      const suggestedSerialId = Number(payload.suggestedSerialRawId);
      if (Number.isSafeInteger(suggestedSerialId) && suggestedSerialId > 0) {
        recentFilter += ` and SuggestedSerialId eq ${suggestedSerialId}`;
      }

      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, { 
        filter: recentFilter, top: 1 
      });
      return queryResult.items && queryResult.items.length > 0;
    } catch (err) {
      console.error("[IntakeRepository] Error checking duplicate intake:", err);
      throw new Error(`Lỗi kiểm tra trùng lặp từ SharePoint: ${err instanceof Error ? err.message : String(err)}`);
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
      console.error("[IntakeRepository] Could not resolve severity ID:", e);
    }
    return undefined;
  }
}
