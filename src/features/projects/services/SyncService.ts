import type SyncRepository from "../repositories/SyncRepository";
import type { IProject } from "../models/IProject";
import type { IApcProjectCandidate, IApcCodeStatusResult } from "../models/IApcProject";
import { createLogger } from "@core/helper";

const logger = createLogger("SyncService");

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ISyncTimeline {
  step: "linked" | "pendingBU" | "pendingBOD" | "approved" | "failed";
  label: string;
  isActive: boolean;
  isCompleted: boolean;
}

// ── SyncService ───────────────────────────────────────────────────────────────

export default class SyncService {
  constructor(private readonly syncRepo: SyncRepository) {}

  /** Tìm APC candidates phù hợp với project local */
  public async findCandidates(project: IProject): Promise<IApcProjectCandidate[]> {
    if (!project.startDate) return [];
    const year = new Date(project.startDate).getFullYear();
    return this.syncRepo.findCandidates({
      year,
      bu: project.businessUnitCode,
      am: project.am,
      customer: project.customer,
    });
  }

  /** Lấy live APC status cho project đang theo dõi */
  public async getLiveStatus(project: IProject): Promise<IApcCodeStatusResult | null> {
    const token = project.projectCode;
    if (!token) return null;
    const year = project.startDate
      ? new Date(project.startDate).getFullYear()
      : new Date().getFullYear();
    try {
      return await this.syncRepo.getCodeStatus(token, year);
    } catch (err) {
      logger.error("getLiveStatus error:", err);
      return null;
    }
  }

  /** Build timeline để hiển thị tab "Tiến trình đồng bộ" */
  public buildTimeline(liveStatus: IApcCodeStatusResult | null): ISyncTimeline[] {
    const status = liveStatus?.status ?? "Unknown";

    const timeline: ISyncTimeline[] = [
      {
        step: "linked",
        label: "Đã liên kết với dự án APC",
        isActive: true,
        isCompleted: true,
      },
      {
        step: "pendingBU",
        label: "Đang chờ BU phê duyệt",
        isActive: status === "PendingBUApproval",
        isCompleted: ["PendingBODApproval", "Approved"].includes(status),
      },
      {
        step: "pendingBOD",
        label: "Đang chờ BOD phê duyệt",
        isActive: status === "PendingBODApproval",
        isCompleted: status === "Approved",
      },
      {
        step: "approved",
        label: "Đã cấp mã dự án chính thức",
        isActive: status === "Approved",
        isCompleted: status === "Approved",
      },
    ];

    if (status === "Rejected" || status === "Unknown") {
      timeline.push({
        step: "failed",
        label: status === "Rejected"
          ? "Yêu cầu bị từ chối"
          : "Không tìm thấy trạng thái phê duyệt",
        isActive: true,
        isCompleted: false,
      });
    }

    return timeline;
  }
}
