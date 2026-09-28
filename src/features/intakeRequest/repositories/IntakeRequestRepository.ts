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
import { intakeDiagnosticError, intakeDiagnosticFilter, intakeDiagnosticUrl, logIntakeDiagnostic, nextIntakeDiagnosticId } from "../helpers/intakeDiagnostics";

export const MOCK_INTAKE_REQUESTS: readonly IIntakeRequest[] = [];

// Correlate source fetches with their parent load and detect duplicate calls.
let sharePointIntakeFetchCallCount = 0;
let bridgeIntakeFetchCallCount = 0;
const BRIDGE_REQUEST_TIMEOUT_MS = 750;

export class IntakeRequestRepository extends ListRepository implements IIntakeQueryRepository {
  public constructor(context?: WebPartContext) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
  }

  private async getBridgeIntakeRequests(loadId?: string): Promise<readonly IIntakeRequest[]> {
    const callId = ++bridgeIntakeFetchCallCount;
    const startedAt = performance.now();
    let itemCount = 0;
    let outcome: "success" | "error" = "success";
    let failure: Record<string, unknown> | undefined;
    logIntakeDiagnostic("source_start", { loadId, source: "bridge", callId,
      endpoint: intakeDiagnosticUrl(`${ENV_TSS_INTAKE_BRIDGE_URL}/api/intake/requests`) });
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
      throw Object.assign(new Error(String(errorBody?.error?.message || `Bridge HTTP ${response.status}`)), { status: response.status });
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
      failure = intakeDiagnosticError(error);
      throw error;
    } finally {
      logIntakeDiagnostic("source_complete", {
        loadId,
        source: "bridge",
        callId,
        outcome,
        error: failure,
        itemCount,
        durationMs: Math.round(performance.now() - startedAt),
        timestamp: new Date().toISOString(),
      });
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

  private async getSharePointIntakeRequests(loadId?: string): Promise<readonly IIntakeRequest[]> {
    const callId = ++sharePointIntakeFetchCallCount;
    const startedAt = performance.now();
    let itemCount = 0;
    let outcome: "success" | "error" | "no-context" = "success";
    let failure: Record<string, unknown> | undefined;
    logIntakeDiagnostic("source_start", { loadId, source: "sharepoint", callId,
      siteUrl: intakeDiagnosticUrl(ENV_TSS_TARGET_SITE_URL || this.context?.pageContext?.web?.absoluteUrl),
      listTitle: ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, hasClient: Boolean(this.context?.spHttpClient) });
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
      logIntakeDiagnostic("lookup_failure", { loadId, source: "sharepoint", listTitle: "TSS_Severity",
        error: intakeDiagnosticError(sevErr) });
    }

    try {
      const queryOptions: import("@core/models/IListQuery").IListQueryOptions = {
        top: 100,
        select: [
          "*", 
          "ConfirmedTicketId/Id", "ConfirmedTicketId/Title", "ConfirmedTicketId/TicketCode",
          "MatchedTicketId/Id",
          "DuplicateOfIntake/Id", "DuplicateOfIntake/IntakeCode",
          "SuggestedCustomerId/Id", "SuggestedCustomerId/CustomerCode", "SuggestedCustomerId/CustomerName",
          // ProjectName is a Note field in the live lookup list and cannot be
          // selected through a lookup expansion. Title remains a valid
          // expanded fallback for the intake display mapper.
          "SuggestedProjectId/Id", "SuggestedProjectId/ProjectCode", "SuggestedProjectId/Title",
          "SuggestedDeviceId/Id", "SuggestedDeviceId/Title", "SuggestedDeviceId/DeviceCode", "SuggestedDeviceId/DeviceName",
          "SuggestedSerial/Id", "SuggestedSerial/Title", "SuggestedSerial/DeviceCode", "SuggestedSerial/SerialNumberNormalized"
        ],
        expand: ["ConfirmedTicketId", "MatchedTicketId", "DuplicateOfIntake", "SuggestedCustomerId", "SuggestedProjectId", "SuggestedDeviceId", "SuggestedSerial"],
        orderBy: [{ field: "Created", ascending: false }]
      };
      logIntakeDiagnostic("sharepoint_query", { loadId, callId, listTitle: ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
        select: queryOptions.select, expand: queryOptions.expand, pageSize: queryOptions.top });
      const queryResult = await this.getAllItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, queryOptions);
      items = queryResult || [];
    } catch (err) {
      failure = intakeDiagnosticError(err);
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
      failure = failure || intakeDiagnosticError(error);
      throw error;
    } finally {
      logIntakeDiagnostic("source_complete", {
        loadId,
        source: "sharepoint",
        callId,
        outcome,
        error: failure,
        itemCount,
        durationMs: Math.round(performance.now() - startedAt),
        timestamp: new Date().toISOString(),
      });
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
    const loadId = nextIntakeDiagnosticId();
    logIntakeDiagnostic("load_start", { loadId, dataSource,
      targetSiteUrl: intakeDiagnosticUrl(ENV_TSS_TARGET_SITE_URL || this.context?.pageContext?.web?.absoluteUrl),
      pageSiteUrl: intakeDiagnosticUrl(this.context?.pageContext?.web?.absoluteUrl),
      listTitle: ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, filters: intakeDiagnosticFilter(filter) });
    const finish = (items: readonly IIntakeRequest[], outcome: string): readonly IIntakeRequest[] => {
      const filtered = IntakeFilterHelper.filterList(items, filter);
      logIntakeDiagnostic("load_complete", { loadId, dataSource, outcome, rawCount: items.length,
        emailCount: items.filter((item) => item.source === "Email" || item.sourceType === "Email").length,
        filteredCount: filtered.length });
      return filtered;
    };

    if (dataSource === "bridge") {
      try {
        return finish(await this.getBridgeIntakeRequests(loadId), "success");
      } catch (bridgeError) {
        // The local Telegram bridge is optional. Keep the notification panel
        // usable by falling back to SharePoint instead of turning an empty or
        // unavailable bridge into a page-level error.
        logIntakeDiagnostic("source_fallback", { loadId, from: "bridge", to: "sharepoint", error: intakeDiagnosticError(bridgeError) });
        try {
          return finish(await this.getSharePointIntakeRequests(loadId), "fallback");
        } catch (sharePointError) {
          logIntakeDiagnostic("sources_unavailable", { loadId, error: intakeDiagnosticError(sharePointError) });
          return finish([], "unavailable");
        }
      }
    }

    if (dataSource === "hybrid" || dataSource === "bridge+sharepoint") {
      const [bridgeResult, sharePointResult] = await Promise.allSettled([
        this.getBridgeIntakeRequests(loadId),
        this.getSharePointIntakeRequests(loadId),
      ]);
      const bridgeItems = bridgeResult.status === "fulfilled" ? bridgeResult.value : [];
      const sharePointItems = sharePointResult.status === "fulfilled" ? sharePointResult.value : [];

      if (bridgeResult.status === "rejected") {
        logIntakeDiagnostic("source_fallback", { loadId, from: "bridge", to: "sharepoint", error: intakeDiagnosticError(bridgeResult.reason) });
      }
      if (sharePointResult.status === "rejected") {
        logIntakeDiagnostic("source_fallback", { loadId, from: "sharepoint", to: "bridge", error: intakeDiagnosticError(sharePointResult.reason) });
      }
      if (bridgeResult.status === "rejected" && sharePointResult.status === "rejected") {
        logIntakeDiagnostic("sources_unavailable", { loadId });
        return finish([], "unavailable");
      }
      if (bridgeResult.status === "rejected" && sharePointResult.status === "rejected") {
        throw new Error("Không thể đọc dữ liệu Intake từ Telegram JSON hoặc SharePoint.");
      }

      return finish(this.mergeIntakeRequests(bridgeItems, sharePointItems),
        bridgeResult.status === "rejected" || sharePointResult.status === "rejected" ? "partial" : "success");
    }

    try {
      return finish(await this.getSharePointIntakeRequests(loadId), "success");
    } catch (error) {
      logIntakeDiagnostic("load_failure", { loadId, error: intakeDiagnosticError(error) });
      throw error;
    }
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    return (await this.getIntakesByIds([id]))[0];
  }

  public async getIntakesByIds(ids: readonly number[]): Promise<readonly IIntakeRequest[]> {
    const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isSafeInteger(id) && id !== 0)));
    if (uniqueIds.length === 0) return [];

    const found = new Map<number, IIntakeRequest>();
    const bridgeIds = uniqueIds.filter((id) => id < 0);
    if (bridgeIds.length > 0) {
      const bridgeItems = await this.getBridgeIntakeRequests();
      bridgeItems.forEach((item) => {
        if (bridgeIds.includes(item.id)) found.set(item.id, item);
      });
    }

    const sharePointIds = uniqueIds.filter((id) => id > 0);
    const chunkSize = 50;
    for (let offset = 0; offset < sharePointIds.length; offset += chunkSize) {
      const chunk = sharePointIds.slice(offset, offset + chunkSize);
      const result = await this.getItems<Record<string, unknown>>(
        ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
        {
          filter: chunk.map((id) => `Id eq ${id}`).join(" or "),
          top: chunk.length,
          select: [
            "*",
            "ConfirmedTicketId/Id", "ConfirmedTicketId/Title", "ConfirmedTicketId/TicketCode",
            "MatchedTicketId/Id", "MatchedTicketId/Title", "MatchedTicketId/TicketCode",
            "DuplicateOfIntake/Id", "DuplicateOfIntake/IntakeCode",
            "SuggestedCustomerId/Id", "SuggestedCustomerId/Title", "SuggestedCustomerId/CustomerCode", "SuggestedCustomerId/CustomerName",
            // ProjectName is a Note field in the live lookup list and cannot be
            // selected through a lookup expansion. Keep the same fields as the
            // list query so detail and list use the same display projection.
            "SuggestedProjectId/Id", "SuggestedProjectId/ProjectCode", "SuggestedProjectId/Title",
            "SuggestedDeviceId/Id", "SuggestedDeviceId/Title", "SuggestedDeviceId/DeviceCode", "SuggestedDeviceId/DeviceName",
            "SuggestedSerial/Id", "SuggestedSerial/Title", "SuggestedSerial/DeviceCode", "SuggestedSerial/SerialNumberNormalized",
          ],
          expand: [
            "ConfirmedTicketId", "MatchedTicketId", "DuplicateOfIntake",
            "SuggestedCustomerId", "SuggestedProjectId", "SuggestedDeviceId", "SuggestedSerial",
          ],
        },
      );
      IntakeODataMapper.mapODataToIntakeRequests(result.items, {}).forEach((item) => {
        found.set(item.id, { ...item, recordOrigin: "sharepoint" });
      });
    }

    return uniqueIds
      .map((id) => found.get(id))
      .filter((item): item is IIntakeRequest => item !== undefined);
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
