import type { IReportDataScopeGrant } from "../domain/models/ReportAuthorization";
import type { IReportHashProvider } from "./ReportQueryService";
import { BrowserSha256HashProvider } from "./ReportQueryService";

const normalizeKey = (value: string): string => value.trim().toLowerCase();

export class ReportSharedScopeToken {
  public constructor(
    private readonly hashProvider: IReportHashProvider = new BrowserSha256HashProvider(),
  ) {}

  public async create(grant: IReportDataScopeGrant): Promise<string> {
    const permissionSetCode = grant.permissionSetCode.trim();
    const scopeType = grant.scopeType.trim();
    if (!permissionSetCode || !scopeType) throw new Error("REPORT_SHARED_SCOPE_INVALID");
    const keys = Array.from(new Set(grant.keys.map(normalizeKey).filter(Boolean))).sort();
    const hash = await this.hashProvider.sha256Hex(JSON.stringify(keys));
    if (!/^[a-f0-9]{64}$/i.test(hash)) throw new Error("REPORT_SHARED_SCOPE_INVALID");
    const token = `rep:v1:${permissionSetCode}:${scopeType}:${hash.toLowerCase()}`;
    if (token.length > 255) throw new Error("REPORT_SHARED_SCOPE_INVALID");
    return token;
  }

  public async createMany(grants: readonly IReportDataScopeGrant[]): Promise<readonly string[]> {
    const tokens = await Promise.all(grants.map((grant) => this.create(grant)));
    return Array.from(new Set(tokens)).sort();
  }
}

export default ReportSharedScopeToken;
