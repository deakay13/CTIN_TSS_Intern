import type { IReportDataScopeGrant } from "../domain/models/ReportAuthorization";
import type { IReportSavedViewShareOption } from "../domain/models/ReportSavedView";
import ReportSharedScopeToken from "./ReportSharedScopeToken";

export class ReportSharedScopeOptionFactory {
  public constructor(
    private readonly tokenFactory = new ReportSharedScopeToken()
  ) {}

  public async createMany(
    grants: readonly IReportDataScopeGrant[]
  ): Promise<readonly IReportSavedViewShareOption[]> {
    const options = await Promise.all(
      grants.map(async (grant) => ({
        key: await this.tokenFactory.create(grant),
        text: this.formatLabel(grant),
      }))
    );

    const byToken = new Map<string, IReportSavedViewShareOption>();

    options.forEach((option) => {
      if (!byToken.has(option.key)) {
        byToken.set(option.key, option);
      }
    });

    return Array.from(byToken.values()).sort(
      (left, right) =>
        left.text.localeCompare(right.text, "vi") ||
        left.key.localeCompare(right.key)
    );
  }

  private normalizeDisplayKeys(keys: readonly string[]): readonly string[] {
    const uniqueKeys = new Map<string, string>();
    keys.forEach(key => {
      if (typeof key === "string") {
        const trimmed = key.trim();
        if (trimmed.length > 0) {
          const lower = trimmed.toLowerCase();
          if (!uniqueKeys.has(lower)) {
            uniqueKeys.set(lower, trimmed);
          }
        }
      }
    });
    return Array.from(uniqueKeys.values()).sort((a, b) => a.localeCompare(b, "vi"));
  }

  private formatRegionKey(key: string): string {
    const lowerKey = key.toLowerCase();
    switch (lowerKey) {
      case "north":
        return "Miền Bắc";
      case "central":
        return "Miền Trung";
      case "south":
        return "Miền Nam";
      default:
        return key;
    }
  }

  private formatScope(grant: IReportDataScopeGrant): string {
    const { scopeType, keys = [] } = grant;
    const displayKeys = this.normalizeDisplayKeys(keys);

    switch (scopeType) {
      case "All":
        return "Toàn hệ thống";
      case "Region":
        return displayKeys.length > 0
          ? `Khu vực: ${displayKeys.map(k => this.formatRegionKey(k)).join(", ")}`
          : "Khu vực: Không có dữ liệu phạm vi";
      case "Customer":
        return displayKeys.length > 0
          ? `Khách hàng: ${displayKeys.join(", ")}`
          : "Khách hàng: Không có dữ liệu phạm vi";
      case "Project":
        return displayKeys.length > 0
          ? `Dự án: ${displayKeys.join(", ")}`
          : "Dự án: Không có dữ liệu phạm vi";
      case "Team":
        return displayKeys.length > 0
          ? `Đội HTKT: ${displayKeys.join(", ")}`
          : "Đội HTKT: Không có dữ liệu phạm vi";
      case "Own":
        return "Ticket do tôi tạo";
      case "Assigned":
        return "Ticket được giao cho tôi";
      case "Participating":
        return "Ticket tôi tham gia";
      default:
        return `${scopeType}: Không có dữ liệu phạm vi`;
    }
  }

  private formatLabel(grant: IReportDataScopeGrant): string {
    const scopeText = this.formatScope(grant);
    return `${scopeText} · Tập quyền ${grant.permissionSetCode}`;
  }
}

export default ReportSharedScopeOptionFactory;
