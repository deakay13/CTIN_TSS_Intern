export interface IActivityEntry {
  t: string;
  type: "navigation" | "click" | "api_error" | "js_error" | "console_error";
  detail: string;
}

const MAX_ENTRIES = 30;

class ActivityLogger {
  private static instance: ActivityLogger;
  private entries: IActivityEntry[] = [];
  private installed = false;
  private originalConsoleError: ((...args: any[]) => void) | null = null;

  private constructor() {}

  public static getInstance(): ActivityLogger {
    if (!ActivityLogger.instance) {
      ActivityLogger.instance = new ActivityLogger();
    }
    return ActivityLogger.instance;
  }

  private handleError = (event: ErrorEvent): void => {
    const detail = event.message
      ? `${event.message} at ${event.filename ?? ""}:${event.lineno ?? ""}:${event.colno ?? ""}`
      : "Unknown error";
    this.log("js_error", detail);
  };

  private handleUnhandledRejection = (event: PromiseRejectionEvent): void => {
    const reason = event.reason;
    const detail =
      reason instanceof Error
        ? `${reason.message}`
        : String(reason ?? "Unhandled rejection");
    this.log("js_error", detail);
  };

  private handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target.closest("#srm-feedback-fab, #srm-feedback-portal")) return;

    const clickable = target.closest(
      'button, a, [role="button"], [role="tab"], [role="menuitem"], input[type="submit"]',
    );
    if (!clickable) return;

    const raw =
      (clickable as HTMLElement).getAttribute("aria-label") ||
      (clickable as HTMLElement).innerText?.substring(0, 80) ||
      (clickable as HTMLElement).getAttribute("title") ||
      clickable.tagName.toLowerCase();

    const label = raw
      .replace(
        /[\u0000-\u001F\u007F-\u009F\uE000-\uF8FF\uFFF0-\uFFFF]/g,
        "",
      )
      .replace(/\s+/g, " ")
      .trim();
    if (!label) return;

    this.log("click", label);
  };

  public install(): void {
    if (this.installed) return;
    this.installed = true;

    window.addEventListener("error", this.handleError);
    window.addEventListener("unhandledrejection", this.handleUnhandledRejection);

    this.originalConsoleError = console.error;
    console.error = (...args: any[]) => {
      const detail = args
        .map((a) => {
          if (a instanceof Error) return a.message;
          if (typeof a === "string") return a;
          try {
            return JSON.stringify(a);
          } catch {
            return String(a);
          }
        })
        .join(" ");

      if (detail.length > 0 && detail.length <= 500) {
        this.log("console_error", detail);
      }

      this.originalConsoleError?.apply(console, args);
    };

    document.addEventListener("click", this.handleClick, true);
  }

  public uninstall(): void {
    if (!this.installed) return;
    this.installed = false;

    window.removeEventListener("error", this.handleError);
    window.removeEventListener("unhandledrejection", this.handleUnhandledRejection);
    document.removeEventListener("click", this.handleClick, true);

    if (this.originalConsoleError) {
      console.error = this.originalConsoleError;
      this.originalConsoleError = null;
    }
  }

  public log(type: IActivityEntry["type"], detail: string): void {
    const entry: IActivityEntry = {
      t: new Date().toISOString(),
      type,
      detail: detail.substring(0, 300),
    };

    this.entries.push(entry);
    if (this.entries.length > MAX_ENTRIES) {
      this.entries.shift();
    }
  }

  public logNavigation(from: string, to: string): void {
    if (from === to) return;
    this.log("navigation", `${from} → ${to}`);
  }

  public getEntries(): IActivityEntry[] {
    return [...this.entries];
  }

  public buildLogsPayload(): string {
    return JSON.stringify(
      {
        url: window.location.href,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString(),
        activities: this.getEntries(),
      },
      null,
      2,
    );
  }
}

export const activityLogger = ActivityLogger.getInstance();
export default ActivityLogger;
