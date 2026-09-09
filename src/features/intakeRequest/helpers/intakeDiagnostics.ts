import type { IIntakeFilter } from "../models/IIntakeRequest";

let diagnosticSequence = 0;

export function nextIntakeDiagnosticId(): string {
  return `intake-${Date.now()}-${++diagnosticSequence}`;
}

/** Keep recipient addresses, search text, bodies and URL credentials out of logs. */
export function intakeDiagnosticUrl(value?: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

export function intakeDiagnosticFilter(filter?: IIntakeFilter): Record<string, boolean> {
  return {
    hasId: Boolean(filter?.id),
    hasStatus: Boolean(filter?.status && filter.status !== "All"),
    hasSource: Boolean(filter?.source && filter.source !== "All"),
    hasLevel: Boolean(filter?.level && filter.level !== "All"),
    hasKeyword: Boolean(filter?.keyword?.trim()),
    hasFromDate: Boolean(filter?.fromDate),
    hasToDate: Boolean(filter?.toDate),
  };
}

export function intakeDiagnosticError(error: unknown): Record<string, unknown> {
  const value = error as { message?: unknown; status?: unknown; name?: unknown; requestId?: unknown } | null;
  const message = typeof value?.message === "string" ? value.message : typeof error === "string" ? error : "";
  // ListRepository embeds the HTTP status and SharePoint JSON in Error.message.
  // Extract only technical metadata; never emit that raw response or message.
  const statusMatch = /(?:HTTP|Mã lỗi|status)\s*:?\s*([45]\d{2})\b/i.exec(message);
  const statusValue = Number(value?.status || statusMatch?.[1]);
  const status = statusValue >= 400 && statusValue <= 599 ? statusValue : null;
  const codeMatch = /"code"\s*:\s*"(-?\d+,\s*(?:Microsoft|System)\.[\w.]+)"/.exec(message);
  const field = ["MatchedTicketId", "ConfirmedTicketId", "SuggestedCustomerId", "SuggestedProjectId",
    "SuggestedDeviceId", "SuggestedSerial", "CcRecipientsJson", "ToRecipientsJson"]
    .find((name) => message.includes(name));
  let category = "unknown";
  if (status === 400) category = "schema_or_query";
  else if (status === 401 || status === 403) category = "access_denied";
  else if (status === 404) category = "not_found";
  else if (status === 429) category = "throttled";
  else if (status && status >= 500) category = "server_error";
  else if (value?.name === "AbortError" || /timeout|timed out|aborted/i.test(message)) category = "timeout";
  else if (/failed to fetch|network|connection.*refused/i.test(message)) category = "network";
  const requestId = typeof value?.requestId === "string" && /^[a-f\d-]{36}$/i.test(value.requestId)
    ? value.requestId : null;
  return { status, category, code: codeMatch?.[1] || null, fieldMentioned: field || null, requestId };
}

export function logIntakeDiagnostic(event: string, details: Record<string, unknown>): void {
  // Logging must never change the data-loading result, even if a console hook fails.
  try {
    console.info(`[TSS_INTAKE] ${JSON.stringify({
      ...details, event, version: 1, timestamp: new Date().toISOString(),
    })}`);
  } catch { /* Diagnostic output is best effort. */ }
}
