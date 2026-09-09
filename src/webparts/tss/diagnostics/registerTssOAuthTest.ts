import { AadHttpClient } from "@microsoft/sp-http";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { readIdentityProbe, runOAuthIdentityProbe } from "./TssOAuthIdentityProbe";
import type { ITssOAuthIdentityTestResult, ITssOAuthTestResult, OAuthIdentityScenario } from "./TssOAuthIdentityProbe";

export type { ITssOAuthIdentityProbe, ITssOAuthIdentityTestResult, ITssOAuthTestResult } from "./TssOAuthIdentityProbe";

// Isolated response-only flow. Never accept a caller-supplied URL or payload here.
const TEST_ENDPOINT = "https://defaulta50e5e0b65fa493898ec4c47e44559.d2.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/28/workflows/d963c7bd13204994a245af572fe68d79/triggers/manual/paths/invoke?api-version=1";
const TEST_RESOURCE = "https://service.flow.microsoft.com/";
const TEST_ACCOUNT = "minhnv@ctin.vn";

interface IOAuthTestHost {
  location: Pick<Location, "origin" | "pathname">;
  tssTestOAuth?: () => Promise<ITssOAuthTestResult>;
  tssTestOAuthIdentity?: () => Promise<ITssOAuthIdentityTestResult>;
}

/** Registers await window.tssTestOAuth() only on the test site's hosted Workbench. */
export function registerTssOAuthTest(
  context: Pick<WebPartContext, "aadHttpClientFactory" | "pageContext">,
  host: IOAuthTestHost = window,
): () => void {
  const isTestWorkbench = (): boolean => host.location.origin === "https://ctinhn.sharepoint.com"
    && /^\/sites\/testsite\/_layouts\/(?:15\/)?workbench\.aspx$/i.test(host.location.pathname);

  if (!isTestWorkbench() || host.tssTestOAuth !== undefined || host.tssTestOAuthIdentity !== undefined) return () => undefined;

  let disposed = false;
  let pending: Promise<ITssOAuthTestResult> | undefined;
  let identityPending: Promise<ITssOAuthIdentityTestResult> | undefined;

  const execute = async (scenario: OAuthIdentityScenario = "baseline"): Promise<ITssOAuthTestResult> => {
    // The real SPFx identity is independent of TSS's mock-user mode.
    const account = (context.pageContext.user.email || "").trim().toLowerCase();
    const failure = (message: string): ITssOAuthTestResult => ({
      ok: false, account, stage: "context", message,
    });
    if (disposed || !isTestWorkbench()) {
      return failure("Hãy mở lại TSS trong Workbench của TestSite để kiểm tra.");
    }
    if (account !== TEST_ACCOUNT) {
      return failure(`Flow thử đang cho phép ${TEST_ACCOUNT}. Hãy đăng nhập SharePoint bằng tài khoản này.`);
    }

    let stage: ITssOAuthTestResult["stage"] = "client";
    try {
      const client = await context.aadHttpClientFactory.getClient(TEST_RESOURCE);
      if (disposed || !isTestWorkbench()) return failure("TSS đã đóng; chưa gọi flow thử.");

      stage = "request";
      const diagnosticHeaders: Record<string, string> = {};
      if (scenario !== "baseline") {
        // Fixed, nonexistent probe identity. No caller-supplied headers, URL, token or payload.
        const idKey = scenario === "spoofHeaders" ? "x-ms-user-id" : "X-Ms-User-Id";
        const emailKey = scenario === "spoofHeaders" ? "x-ms-user-email" : "X-Ms-User-Email";
        diagnosticHeaders[idKey] = "00000000-0000-0000-0000-000000000001";
        diagnosticHeaders[emailKey] = "tss-oauth-probe@example.invalid";
      }
      const response = await client.post(TEST_ENDPOINT, AadHttpClient.configurations.v1, {
        headers: { Accept: "application/json", "Content-Type": "application/json", ...diagnosticHeaders },
        body: "{}",
      });
      stage = "response";
      const status = response.status;
      if (status !== 200) {
        return {
          ok: false, account, stage, status,
          message: status === 401 || status === 403
            ? "Power Automate từ chối xác thực hoặc quyền gọi flow; cần kiểm tra cấu hình OAuth và người được phép."
            : `Flow thử trả HTTP ${status}; cần xem lịch sử chạy của flow.`,
        };
      }

      let body: unknown;
      try {
        body = await response.json();
      } catch {
        return { ok: false, account, stage, status, message: "HTTP 200 nhưng phản hồi không phải JSON hợp lệ." };
      }
      const result = body as { ok?: unknown; test?: unknown; identityProbe?: unknown } | null;
      const ok = result !== null && typeof result === "object" && !Array.isArray(result)
        && result.ok === true && result.test === "tss-oauth";
      const identityProbe = ok ? readIdentityProbe(result?.identityProbe) : undefined;
      return {
        ok, account, stage, status,
        ...(identityProbe ? { identityProbe } : {}),
        message: ok
          ? "TSS gọi flow thử bằng OAuth thành công. HTTP 200 và nội dung phản hồi đúng."
          : "HTTP 200 nhưng nội dung không khớp flow thử tss-oauth.",
      };
    } catch (error) {
      // Return only an Entra error identifier, never raw SDK errors, tokens or response bodies.
      const errorCode = error instanceof Error ? error.message.match(/\bAADSTS\d+\b/)?.[0] : undefined;
      return {
        ok: false, account, stage, ...(errorCode ? { errorCode } : {}),
        message: errorCode || stage === "client"
          ? "Chưa khởi tạo được kết nối OAuth. Cần kiểm tra đăng nhập và quyền API đã được cấp cho SPFx."
          : "Chưa đọc được phản hồi. Cần xem Console/Network để phân biệt lỗi OAuth, CORS hoặc mạng; chưa kết luận kết nối thành công.",
      };
    }
  };

  const run = (): Promise<ITssOAuthTestResult> => {
    if (identityPending) return identityPending.then((result) => result.checks[0].result);
    if (!pending) {
      pending = execute().finally(() => { pending = undefined; });
    }
    return pending;
  };
  const runIdentity = (): Promise<ITssOAuthIdentityTestResult> => {
    if (!identityPending) {
      identityPending = runOAuthIdentityProbe(pending || execute(), execute)
        .finally(() => { identityPending = undefined; });
    }
    return identityPending;
  };
  host.tssTestOAuth = run;
  host.tssTestOAuthIdentity = runIdentity;

  return () => {
    disposed = true;
    if (host.tssTestOAuth === run) delete host.tssTestOAuth;
    if (host.tssTestOAuthIdentity === runIdentity) delete host.tssTestOAuthIdentity;
  };
}
