import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_PROJECT_TARGET_SITE_URL } from "@config/EnvConfig";
import { createLogger } from "@core/helper";

const logger = createLogger("SyncRepository");

// ── APC data shapes (read-only, không import model của APC module) ────────────

export interface IAPCProject {
  id: number;
  projectId: string;  // Mã PMS — đây là giá trị cần gán vào PRJ.projectCode
  projectName: string;
  investor: string;    // Khách hàng
  bu: string;
  amEmail?: string;
  amName?: string;
  sccCode?: string;
  description?: string;
  created?: string;
}

export interface IAPCProjectCode {
  id: number;
  projectId: string;
  status: string;     // Draft | Submitted | PendingBUApproval | PendingBODApproval | Approved | Rejected
  code?: string;
  created?: string;
  modified?: string;
}

const DETAIL_LIST_PREFIX = "LST_Projects";
const CODE_LIST_PREFIX = "LST_ProjectCode";

function buildDetailListTitle(year: number, bu: string): string {
  return `${DETAIL_LIST_PREFIX}_${year}_${bu}`;
}

function buildCodeListTitle(year: number): string {
  return `${CODE_LIST_PREFIX}_${year}`;
}

// ── Repository ────────────────────────────────────────────────────────────────

export default class SyncRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_PROJECT_TARGET_SITE_URL);
  }

  /**
   * Tìm các dự án APC theo AM email + BU + customer name (lọc khách hàng gần đúng).
   * Dùng để hiển thị Confirm Dialog cho Manager chọn dự án cần liên kết.
   */
  public async searchCandidates(
    amEmail: string,
    bu: string,
    customer: string,
    year: number,
  ): Promise<IAPCProject[]> {
    const listTitle = buildDetailListTitle(year, bu);
    try {
      const items = await this.getAllItems<any>(listTitle, {
        filter: `IsDeleted ne 1`,
        select: [
          "Id",
          "Title",
          "ProjectName",
          "Investor",
          "Description",
          "ProjectId",
          "SCCCode",
          "AM/EMail",
          "AM/Title",
          "Created",
        ],
        expand: ["AM"],
      });

      const normalizedAm = amEmail.toLowerCase();
      const normalizedCustomer = customer.toLowerCase().trim();

      // Filter client-side: AM email match + customer name contains (gần đúng)
      return items
        .filter((item: any) => {
          const itemAmEmail = (item.AM?.EMail || item.AM?.Email || "").toLowerCase();
          const itemCustomer = (item.Investor || "").toLowerCase();
          const amMatch = !amEmail || itemAmEmail === normalizedAm;
          const customerMatch = !customer || itemCustomer.includes(normalizedCustomer) ||
            normalizedCustomer.includes(itemCustomer);
          return amMatch && customerMatch;
        })
        .map((item: any): IAPCProject => ({
          id: item.Id || item.ID || 0,
          projectId: item.ProjectId || "",
          projectName: item.ProjectName || item.Title || "",
          investor: item.Investor || "",
          bu,
          amEmail: item.AM?.EMail || item.AM?.Email || undefined,
          amName: item.AM?.Title || undefined,
          sccCode: item.SCCCode || undefined,
          description: item.Description || undefined,
          created: item.Created || undefined,
        }));
    } catch (err) {
      logger.error(`searchCandidates(year=${year}, bu=${bu}) error:`, err);
      return [];
    }
  }

  /**
   * Lấy trạng thái cấp mã của một dự án theo projectId.
   * Dùng để hiển thị timeline tiến trình đồng bộ.
   */
  public async getProjectCodeStatus(
    identifier: string,
    year: number,
  ): Promise<IAPCProjectCode | null> {
    if (!identifier) return null;
    const listTitle = buildCodeListTitle(year);
    try {
      // Tìm bằng ProjectId hoặc Code
      let items = await this.getAllItems<any>(listTitle, {
        filter: `ProjectId eq '${identifier}'`,
        select: ["Id", "ProjectId", "Status", "Code", "Created", "Modified"],
        orderBy: [{ field: "Created", ascending: false }],
      });

      if (!items || items.length === 0) {
        items = await this.getAllItems<any>(listTitle, {
          filter: `Code eq '${identifier}'`,
          select: ["Id", "ProjectId", "Status", "Code", "Created", "Modified"],
          orderBy: [{ field: "Created", ascending: false }],
        });
      }

      if (!items || items.length === 0) return null;
      const item = items[0];
      return {
        id: item.Id || 0,
        projectId: item.ProjectId || "",
        status: item.Status || "Draft",
        code: item.Code || undefined,
        created: item.Created || undefined,
        modified: item.Modified || undefined,
      };
    } catch (err) {
      logger.error(`getProjectCodeStatus(identifier=${identifier}, year=${year}) error:`, err);
      return null;
    }
  }

  /**
   * Lấy thông tin dự án APC theo projectId để xác nhận liên kết.
   */
  public async getProjectByProjectId(
    projectId: string,
    bu: string,
    year: number,
  ): Promise<IAPCProject | null> {
    if (!projectId) return null;
    const listTitle = buildDetailListTitle(year, bu);
    try {
      const items = await this.getAllItems<any>(listTitle, {
        filter: `ProjectId eq '${projectId}'`,
        select: ["Id", "Title", "ProjectName", "Investor", "ProjectId", "SCCCode", "AM/EMail", "AM/Title"],
        expand: ["AM"],
      });
      if (!items || items.length === 0) return null;
      const item = items[0];
      return {
        id: item.Id || 0,
        projectId: item.ProjectId || "",
        projectName: item.ProjectName || item.Title || "",
        investor: item.Investor || "",
        bu,
        amEmail: item.AM?.EMail || item.AM?.Email || undefined,
        amName: item.AM?.Title || undefined,
        sccCode: item.SCCCode || undefined,
      };
    } catch (err) {
      logger.error(`getProjectByProjectId(${projectId}) error:`, err);
      return null;
    }
  }
}
