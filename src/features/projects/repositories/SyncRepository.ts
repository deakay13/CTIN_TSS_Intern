import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_PROJECT_TARGET_SITE_URL, ENV_PROJECT_CODE_LIST_PREFIX } from "@config/EnvConfig";
import { createLogger } from "@core/helper";
import type { IApcProjectCandidate, IApcCodeStatusResult } from "../models/IApcProject";

const logger = createLogger("SyncRepository");

// Danh sách các dự án đã được cấp mã (trên site APC)
const APC_LIST = ENV_PROJECT_CODE_LIST_PREFIX || "LST_ProjectCode";

// ── SyncRepository ────────────────────────────────────────────────────────────

export default class SyncRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_PROJECT_TARGET_SITE_URL);
  }

  /**
   * Tìm dự án APC phù hợp theo year + BU (server-side) + AM/customer (client-side fuzzy).
   */
  public async findCandidates(params: {
    year: number;
    bu: string;
    am: string;
    customer: string;
  }): Promise<IApcProjectCandidate[]> {
    try {
      const filter = `Year eq ${params.year} and BusinessUnit eq '${params.bu}'`;
      const items = await this.getAllItems<any>(APC_LIST, {
        select: ["Id", "ProjectId", "ProjectName", "BusinessUnit", "AM", "Customer", "Year"],
        filter,
      });

      return items
        .filter((item) => {
          const amMatch = item.AM?.toLowerCase().includes(params.am.toLowerCase());
          const customerMatch = item.Customer?.toLowerCase().includes(
            params.customer.toLowerCase()
          );
          return amMatch || customerMatch;
        })
        .map((item) => ({
          projectId: String(item.ProjectId || item.Id),
          title: item.ProjectName || "",
          bu: item.BusinessUnit || "",
          am: item.AM || "",
          customer: item.Customer || "",
          year: item.Year || params.year,
        }));
    } catch (err) {
      logger.error("findCandidates error:", err);
      return [];
    }
  }

  /**
   * Lấy trạng thái cấp mã APC cho một token (projectId hoặc code).
   * Trả về null nếu lỗi mạng.
   */
  public async getCodeStatus(
    tokenOrCode: string,
    year: number
  ): Promise<IApcCodeStatusResult | null> {
    try {
      const filter = `(ProjectId eq '${tokenOrCode}' or ProjectCode eq '${tokenOrCode}') and Year eq ${year}`;
      const items = await this.getItems<any>(APC_LIST, {
        select: ["ProjectId", "ProjectCode", "Status"],
        filter,
        top: 1,
      });
      const item = items.items[0];
      if (!item) {
        return { projectId: tokenOrCode, status: "Unknown" };
      }
      return {
        projectId: item.ProjectId || tokenOrCode,
        code: item.ProjectCode || undefined,
        status: item.Status as any || "Unknown",
      };
    } catch (err) {
      logger.error("getCodeStatus error:", err);
      return null;
    }
  }
}
