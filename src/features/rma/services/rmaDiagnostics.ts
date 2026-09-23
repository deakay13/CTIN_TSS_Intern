import { RmaDomainError } from "../domain/RmaErrors";

type DiagnosticContext = Readonly<Record<string, string | number | boolean | readonly string[] | undefined>>;

const diagnosticsEnabled = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("tssDebug") === "1"
      || window.localStorage.getItem("tss.debug") === "1";
  } catch { return false; }
};

/** Callers pass identifiers/codes only; never log response bodies, serials, emails or tokens. */
export const rmaDiagnosticWarn = (event: string, context: DiagnosticContext, error?: unknown): void => {
  console.warn(`[${event}]`, {
    ...context,
    ...(error !== undefined ? {
      errorType: error instanceof Error ? error.name : typeof error,
      errorCode: error instanceof RmaDomainError ? error.code : "RMA_OPERATION_FAILED",
    } : {}),
  });
};

export const rmaDiagnosticInfo = (event: string, context: DiagnosticContext): void => {
  if (diagnosticsEnabled()) console.info(`[${event}]`, context);
};

/** Always-on, single-line JSON for production timing diagnostics. Keep context free of PII. */
export const rmaPerformanceInfo = (event: string, context: DiagnosticContext): void => {
  console.info(JSON.stringify({ ...context, event, timestamp: new Date().toISOString() }));
};
