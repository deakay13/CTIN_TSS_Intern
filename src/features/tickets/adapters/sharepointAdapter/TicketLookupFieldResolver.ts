import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

import { ticketDiagnosticInfo } from "../../services/ticketDiagnostics";

interface ISharePointFieldInfo { InternalName?: unknown; Title?: unknown; TypeAsString?: unknown; LookupList?: unknown; Hidden?: unknown; }
interface ISharePointListInfo { Id?: unknown; }

export interface ITicketLookupFieldResolverOptions {
  readonly context: WebPartContext;
  readonly siteUrl?: string;
  readonly sourceListTitle: string;
  readonly targetListTitle: string;
  readonly configuredInternalName?: string;
  readonly displayNames?: readonly string[];
}

/** TKT-local metadata resolver; adapters must not import another feature's repository implementation. */
export const resolveTicketLookupInternalName = async (options: ITicketLookupFieldResolverOptions): Promise<string> => {
  const configured = normalizeInternalName(options.configuredInternalName);
  const fallback = configured || "CalendarId";
  const client = options.context?.spHttpClient;
  if (!client?.get) return fallback;
  const siteUrl = (options.siteUrl?.trim() || options.context.pageContext.web.absoluteUrl).replace(/\/$/, "");
  const sourceList = escapeODataString(options.sourceListTitle);
  const targetList = escapeODataString(options.targetListTitle);
  const fieldsEndpoint = `${siteUrl}/_api/web/lists/getByTitle('${sourceList}')/fields?$select=InternalName,Title,TypeAsString,LookupList,Hidden&$top=200`;
  const targetListEndpoint = `${siteUrl}/_api/web/lists/getByTitle('${targetList}')?$select=Id`;
  const [fieldsResponse, targetListResponse] = await Promise.all([
    fetchWithRetryAndTimeout(client, fieldsEndpoint, "GET"),
    fetchWithRetryAndTimeout(client, targetListEndpoint, "GET"),
  ]);
  if (!fieldsResponse.ok) return fallback;
  const fields = extractCollection<ISharePointFieldInfo>(await fieldsResponse.json())
    .filter((field) => !toBoolean(field.Hidden))
    .filter((field) => String(field.TypeAsString || "").toLowerCase() === "lookup")
    .filter((field) => !!normalizeInternalName(field.InternalName));
  if (!fields.length) return fallback;
  const target = targetListResponse.ok ? extractItem<ISharePointListInfo>(await targetListResponse.json()) : undefined;
  const targetListId = normalizeGuid(target?.Id);
  const targetMatches = targetListId ? fields.filter((field) => normalizeGuid(field.LookupList) === targetListId) : [];
  const namedMatches = fields.filter((field) => matchesDisplayName(field, options.displayNames || []));
  const match = targetMatches.find((field) => matchesDisplayName(field, options.displayNames || [])) || targetMatches[0] || fields.find((field) => normalizeInternalName(field.InternalName) === configured) || namedMatches[0];
  const resolved = normalizeInternalName(match?.InternalName);
  if (resolved) {
    if (resolved !== configured) ticketDiagnosticInfo("[TKT_LOOKUP_FIELD_RESOLVED]", JSON.stringify({ sourceList: options.sourceListTitle, targetList: options.targetListTitle, configuredInternalName: configured, resolvedInternalName: resolved }));
    return resolved;
  }
  const available = fields.map((field) => normalizeInternalName(field.InternalName)).filter((field): field is string => !!field).join(", ");
  throw new Error(`Không xác định được internal name của lookup từ ${options.sourceListTitle} đến ${options.targetListTitle}. Các lookup hiện có: ${available || "không có"}.`);
};

const matchesDisplayName = (field: ISharePointFieldInfo, displayNames: readonly string[]): boolean =>
  displayNames.some((name) => normalizeDisplayName(field.Title) === normalizeDisplayName(name));
const normalizeInternalName = (value: unknown): string | undefined => {
  const name = typeof value === "string" ? value.trim() : "";
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : undefined;
};
const normalizeDisplayName = (value: unknown): string => String(value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
const normalizeGuid = (value: unknown): string | undefined => {
  const objectValue = value && typeof value === "object" ? (value as { Id?: unknown; Guid?: unknown }).Id ?? (value as { Guid?: unknown }).Guid : value;
  const guid = String(objectValue || "").trim().replace(/[{}]/g, "").toLowerCase();
  return guid || undefined;
};
const escapeODataString = (value: string): string => (value || "").trim().replace(/'/g, "''");
const extractCollection = <T>(payload: any): T[] => Array.isArray(payload?.value) ? payload.value : Array.isArray(payload?.d?.results) ? payload.d.results : Array.isArray(payload?.d) ? payload.d : [];
const extractItem = <T>(payload: any): T | undefined => payload?.value && !Array.isArray(payload.value) ? payload.value as T : payload?.d && !Array.isArray(payload.d) ? payload.d as T : payload && typeof payload === "object" && !Array.isArray(payload) ? payload as T : undefined;
const toBoolean = (value: unknown): boolean => value === true || value === 1 || String(value).toLowerCase() === "true";
