const isEnabled = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    const queryEnabled = new URLSearchParams(window.location.search).get("tssDebug") === "1";
    return queryEnabled || window.localStorage.getItem("tss.debug") === "1";
  } catch {
    return false;
  }
};

export const createTicketDiagnostics = (enabled: () => boolean) => ({
  info: (...args: unknown[]): void => {
    if (enabled()) console.info(...args);
  },
  warn: (...args: unknown[]): void => {
    if (enabled()) console.warn(...args);
  },
});

const diagnostics = createTicketDiagnostics(isEnabled);

export const ticketDiagnosticInfo = diagnostics.info;
export const ticketDiagnosticWarn = diagnostics.warn;
