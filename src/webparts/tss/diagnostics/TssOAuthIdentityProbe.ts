export interface ITssOAuthIdentityProbe {
  version: 1 | 2;
  authorizationPresent: boolean;
  clientPrincipalIdPresent: boolean;
  clientPrincipalNamePresent: boolean;
  clientObjectIdPresent: boolean;
  userIdPresent: boolean;
  userEmailPresent: boolean;
  userIdMatchesExpected?: boolean;
  userEmailMatchesExpected?: boolean;
}

export interface ITssOAuthTestResult {
  ok: boolean;
  account: string;
  stage: "context" | "client" | "request" | "response";
  message: string;
  status?: number;
  errorCode?: string;
  /** Diagnostic evidence only; this does not establish ticket RBAC. */
  identityProbe?: ITssOAuthIdentityProbe;
}

export type OAuthIdentityScenario = "baseline" | "spoofHeaders" | "spoofMixedCase";

export interface ITssOAuthIdentityTestResult {
  ok: boolean;
  message: string;
  checks: Array<{ scenario: OAuthIdentityScenario; result: ITssOAuthTestResult }>;
}

export function readIdentityProbe(value: unknown): ITssOAuthIdentityProbe | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const probe = value as Record<string, unknown>;
  if ((probe.version !== 1 && probe.version !== 2)
    || typeof probe.authorizationPresent !== "boolean"
    || typeof probe.clientPrincipalIdPresent !== "boolean"
    || typeof probe.clientPrincipalNamePresent !== "boolean"
    || typeof probe.clientObjectIdPresent !== "boolean"
    || typeof probe.userIdPresent !== "boolean"
    || typeof probe.userEmailPresent !== "boolean") return undefined;
  if (probe.version === 2 && (typeof probe.userIdMatchesExpected !== "boolean"
    || typeof probe.userEmailMatchesExpected !== "boolean")) return undefined;

  // Explicit copy prevents accidental disclosure if the flow returns sensitive extra fields.
  return {
    version: probe.version,
    authorizationPresent: probe.authorizationPresent,
    clientPrincipalIdPresent: probe.clientPrincipalIdPresent,
    clientPrincipalNamePresent: probe.clientPrincipalNamePresent,
    clientObjectIdPresent: probe.clientObjectIdPresent,
    userIdPresent: probe.userIdPresent,
    userEmailPresent: probe.userEmailPresent,
    ...(probe.version === 2 ? {
      userIdMatchesExpected: probe.userIdMatchesExpected as boolean,
      userEmailMatchesExpected: probe.userEmailMatchesExpected as boolean,
    } : {}),
  };
}

function matchesExpectedIdentity(result: ITssOAuthTestResult): boolean {
  const probe = result.identityProbe;
  return result.ok && result.status === 200 && probe?.version === 2
    && probe.userIdPresent && probe.userEmailPresent
    && probe.userIdMatchesExpected === true && probe.userEmailMatchesExpected === true;
}

export async function runOAuthIdentityProbe(
  baseline: Promise<ITssOAuthTestResult>,
  execute: (scenario: OAuthIdentityScenario) => Promise<ITssOAuthTestResult>,
): Promise<ITssOAuthIdentityTestResult> {
  const checks: ITssOAuthIdentityTestResult["checks"] = [{ scenario: "baseline", result: await baseline }];
  if (!matchesExpectedIdentity(checks[0].result)) {
    return { ok: false, checks, message: "Chưa xác nhận được danh tính gốc bằng phản hồi chẩn đoán phiên bản 2; đã dừng phép thử header giả." };
  }
  const scenarios: OAuthIdentityScenario[] = ["spoofHeaders", "spoofMixedCase"];
  for (const scenario of scenarios) {
    const result = await execute(scenario);
    checks.push({ scenario, result });
    if (!matchesExpectedIdentity(result)) {
      return { ok: false, checks, message: "Chưa xác nhận danh tính được giữ nguyên khi gửi header giả. Không dùng kết quả này để cấp quyền gửi email." };
    }
  }
  return { ok: true, checks, message: "Danh tính vẫn khớp minhnv trong cả 3 lần gọi, gồm 2 lần thử header giả. Chưa kiểm tra quyền trên phiếu hoặc gửi email." };
}
