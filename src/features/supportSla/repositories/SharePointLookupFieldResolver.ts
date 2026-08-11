import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

interface ISharePointFieldInfo {
  InternalName?: unknown;
  Title?: unknown;
  TypeAsString?: unknown;
  LookupList?: unknown;
  LookupField?: unknown;
  Hidden?: unknown;
}

interface ISharePointListInfo {
  Id?: unknown;
}

export interface ISharePointLookupFieldResolverOptions {
  context: WebPartContext;
  siteUrl?: string;
  sourceListTitle: string;
  targetListTitle: string;
  configuredInternalName?: string;
  displayNames?: readonly string[];
}

/**
 * Resolves a lookup's internal name from SharePoint metadata.
 * The display name is not reliable after a column has been renamed.
 */
export async function resolveSharePointLookupInternalName(
  options: ISharePointLookupFieldResolverOptions,
): Promise<string> {
  const configured = normalizeInternalName(options.configuredInternalName);
  const fallback = configured || "CalendarId";
  const client = options.context?.spHttpClient;
  if (!client?.get) return fallback;

  const siteUrl = (
    options.siteUrl?.trim() || options.context.pageContext.web.absoluteUrl
  ).replace(/\/$/, "");
  const sourceList = escapeODataString(options.sourceListTitle);
  const targetList = escapeODataString(options.targetListTitle);
  const fieldsEndpoint = `${siteUrl}/_api/web/lists/getByTitle('${sourceList}')/fields?$select=InternalName,Title,TypeAsString,LookupList,LookupField,Hidden&$top=200`;
  const targetListEndpoint = `${siteUrl}/_api/web/lists/getByTitle('${targetList}')?$select=Id`;

  const [fieldsResponse, targetListResponse] = await Promise.all([
    fetchWithRetryAndTimeout(client, fieldsEndpoint, "GET"),
    fetchWithRetryAndTimeout(client, targetListEndpoint, "GET"),
  ]);

  if (!fieldsResponse.ok) return fallback;

  const fieldsPayload = await fieldsResponse.json();
  const fields = extractCollection<ISharePointFieldInfo>(fieldsPayload)
    .filter((field) => !toBoolean(field.Hidden))
    .filter((field) => String(field.TypeAsString || "").toLowerCase() === "lookup")
    .filter((field) => !!normalizeInternalName(field.InternalName));

  if (!fields.length) return fallback;

  let targetListId: string | undefined;
  if (targetListResponse.ok) {
    const targetPayload = await targetListResponse.json();
    const target = extractItem<ISharePointListInfo>(targetPayload);
    targetListId = normalizeGuid(target?.Id);
  }

  const targetMatches = targetListId
    ? fields.filter((field) => normalizeGuid(field.LookupList) === targetListId)
    : [];
  const namedMatches = fields.filter((field) =>
    matchesDisplayName(field, options.displayNames || []),
  );
  const match =
    targetMatches.find((field) => matchesDisplayName(field, options.displayNames || [])) ||
    targetMatches[0] ||
    fields.find((field) => normalizeInternalName(field.InternalName) === configured) ||
    namedMatches[0];

  const resolved = normalizeInternalName(match?.InternalName);
  if (resolved) {
    if (resolved !== configured) {
      console.info("[SLA_LOOKUP_FIELD_RESOLVED]", JSON.stringify({
        sourceList: options.sourceListTitle,
        targetList: options.targetListTitle,
        configuredInternalName: configured,
        resolvedInternalName: resolved,
      }));
    }
    return resolved;
  }

  const available = fields
    .map((field) => normalizeInternalName(field.InternalName))
    .filter((field): field is string => !!field)
    .join(", ");
  throw new Error(
    `Không xác định được internal name của lookup từ ${options.sourceListTitle} đến ${options.targetListTitle}. Các lookup hiện có: ${available || "không có"}.`,
  );
}

function matchesDisplayName(
  field: ISharePointFieldInfo,
  displayNames: readonly string[],
): boolean {
  const title = normalizeDisplayName(field.Title);
  return displayNames.some((name) => title === normalizeDisplayName(name));
}

function normalizeInternalName(value: unknown): string | undefined {
  const name = typeof value === "string" ? value.trim() : "";
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : undefined;
}

function normalizeDisplayName(value: unknown): string {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeGuid(value: unknown): string | undefined {
  const objectValue = value && typeof value === "object"
    ? (value as { Id?: unknown; Guid?: unknown }).Id ?? (value as { Guid?: unknown }).Guid
    : value;
  const guid = String(objectValue || "").trim().replace(/[{}]/g, "").toLowerCase();
  return guid || undefined;
}

function escapeODataString(value: string): string {
  return (value || "").trim().replace(/'/g, "''");
}

function extractCollection<T>(payload: any): T[] {
  if (Array.isArray(payload?.value)) return payload.value;
  if (Array.isArray(payload?.d?.results)) return payload.d.results;
  if (Array.isArray(payload?.d)) return payload.d;
  return [];
}

function extractItem<T>(payload: any): T | undefined {
  if (payload?.value && !Array.isArray(payload.value)) return payload.value as T;
  if (payload?.d && !Array.isArray(payload.d)) return payload.d as T;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) return payload as T;
  return undefined;
}

function toBoolean(value: unknown): boolean {
  return value === true || value === 1 || String(value).toLowerCase() === "true";
}
