import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { createLogger } from "@core/helper";
import SyncRepository, { type IAPCProject, type IAPCProjectCode } from "../repositories/SyncRepository";
import type { IProject } from "../models/IProject";

const logger = createLogger("SyncService");

// ── Timeline step definitions ────────────────────────────────────────────────

export type SyncStepStatus = "done" | "pending" | "failed" | "skipped";

export interface ISyncTimelineStep {
  key: string;
  label: string;
  date?: string;   // ISO timestamp khi bước này xảy ra
  status: SyncStepStatus;
}

// ── Service ───────────────────────────────────────────────────────────────────

export default class SyncService {
  private readonly repo: SyncRepository;

  constructor(context: WebPartContext) {
    this.repo = new SyncRepository(context);
  }

  /**
   * Lấy năm để build tên list APC.
   * Ưu tiên startDate của PRJ project, fallback về năm hiện tại.
   */
  public getResolveYear(project: IProject): number {
    if (project.startDate) {
      const d = new Date(project.startDate);
      if (!isNaN(d.getTime())) return d.getFullYear();
    }
    return new Date().getFullYear();
  }

  /**
   * Tìm danh sách dự án APC tương ứng theo AM + BU + khách hàng của PRJ.
   * Kết quả dùng cho Confirm Dialog.
   */
  public async findCandidates(project: IProject): Promise<IAPCProject[]> {
    if (!project.businessUnitCode) {
      logger.warn("findCandidates: project missing businessUnitCode");
      return [];
    }
    const year = this.getResolveYear(project);
    logger.log(`Searching candidates for year=${year}, bu=${project.businessUnitCode}, am=${project.am}, customer=${project.customer}`);
    return this.repo.searchCandidates(
      project.am || "",
      project.businessUnitCode,
      project.customer || "",
      year,
    );
  }

  /**
   * Lấy trạng thái cấp mã để hiển thị timeline.
   * Trả về null nếu chưa đồng bộ hoặc không tìm thấy.
   */
  public async getProjectCodeStatus(project: IProject): Promise<IAPCProjectCode | null> {
    if (!project.syncedProjectId) return null;
    const year = this.getResolveYear(project);
    return this.repo.getProjectCodeStatus(project.syncedProjectId, year);
  }

  /**
   * Build timeline steps dựa trên trạng thái hiện tại của dự án.
   */
  public buildTimeline(
    project: IProject,
    apcProject: IAPCProject | null,
    codeStatus: IAPCProjectCode | null,
  ): ISyncTimelineStep[] {
    const isTracking = project.isSyncedFromPMS || !!project.syncedProjectId;

    const steps: ISyncTimelineStep[] = [
      {
        key: "tracking",
        label: "Theo dõi dự án",
        date: isTracking ? project.modifiedAt : undefined,
        status: isTracking ? "done" : "pending",
      },
      {
        key: "am_initiated",
        label: "AM khởi tạo",
        date: apcProject?.created || codeStatus?.created,
        status: (apcProject || codeStatus) ? "done" : (isTracking ? "pending" : "skipped"),
      },
      {
        key: "code_assigned",
        label: "Dự án được cấp mã",
        date: codeStatus?.created,
        status: codeStatus
          ? (["Approved", "PendingBODApproval", "PendingBUApproval", "Submitted"].includes(codeStatus.status) ? "done" : "pending")
          : (isTracking ? "pending" : "skipped"),
      },
      {
        key: "sync_started",
        label: "Sẵn sàng đồng bộ",
        date: codeStatus?.modified,
        // Chỉ "done" khi APC đã sinh mã
        status: codeStatus?.status === "Approved" ? "done" : (codeStatus?.status === "Rejected" ? "failed" : "pending"),
      },
      {
        key: "result",
        label: codeStatus?.status === "Rejected" ? "Đồng bộ thất bại" : "Đồng bộ thành công",
        date: codeStatus?.modified,
        // BUỘC "done" khi projectCode của dự án TRÙNG khớp với Code chính thức của APC
        status: (codeStatus?.status === "Approved" && project.projectCode === codeStatus?.code)
          ? "done"
          : codeStatus?.status === "Rejected"
            ? "failed"
            : "pending",
      },
    ];

    return steps;
  }
}
