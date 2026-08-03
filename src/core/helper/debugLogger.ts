const DEBUG_ENABLED =
  typeof window !== "undefined" &&
  window.location &&
  (window.location.hostname === "localhost" ||
    window.location.href.includes("workbench") ||
    window.location.href.includes("debug=true"));

interface ILogger {
  log: (...args: any[]) => void;
  warn: (...args: any[]) => void;
  error: (...args: any[]) => void;
  table: (data: Record<string, any>) => void;
}

export const createLogger = (module: string): ILogger => ({
  log: (...args: any[]) => {
    if (DEBUG_ENABLED) console.log(`[${module}]`, ...args);
  },
  warn: (...args: any[]) => {
    if (DEBUG_ENABLED) console.warn(`[${module}]`, ...args);
  },
  error: (...args: any[]) => {
    console.error(`[${module}]`, ...args);
  },
  table: (data: Record<string, any>) => {
    if (DEBUG_ENABLED) console.log(`[${module}]`, JSON.stringify(data, null, 2));
  },
});
