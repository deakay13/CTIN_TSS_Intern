import { createLogger } from "@core/helper";
import type { IAPCProject, IAPCProjectCode } from "../models/IApcProject";
import type { IProject } from "../models/IProject";
import type SyncRepository from "../repositories/SyncRepository";
import { resolveProjectCodeSyncState } from "../utils/projectCodeSync";

const logger = createLogger("SyncService");

export type SyncStepStatus = "done" | "pending" | "failed" | "skipped";

export interface ISyncTimelineStep {
  key: string;
  label: string;
  date?: string;
  status: SyncStepStatus;
}

const TRACKING_HISTORY_ACTIONS = new Set([
  "Bật theo dõi đồng bộ",
  "Bật theo dõi dự án",
  "Bật theo dõi mã Công Ty",
  "Chọn lại dự án theo dõi",
  "Chọn lại dự án APC theo dõi",
]);

export default class SyncService {
  constructor(private readonly syncRepo: SyncRepository) {}

  public getResolveYear(project: IProject): number {
    if (project.startDate) {
      const parsedDate = new Date(project.startDate);
      if (!isNaN(parsedDate.getTime())) {
        return parsedDate.getFullYear();
      }
    }

    return new Date().getFullYear();
  }

  public async findCandidates(project: IProject): Promise<IAPCProject[]> {
    if (!project.businessUnitCode) {
      throw new Error("Dự án chưa có Business Unit. Vui lòng cập nhật thông tin dự án trước khi bật theo dõi.");
    }

    const year = this.getResolveYear(project);
    return this.syncRepo.searchCandidates(
      project.am || "",
      project.businessUnitCode,
      project.customer || "",
      year,
    );
  }

  public async getProjectCodeStatus(project: IProject): Promise<IAPCProjectCode | null> {
    if (!project.syncReference) return null;

    const year = this.getResolveYear(project);
    return this.syncRepo.getProjectCodeStatus(project.syncReference, year);
  }

  public async getApcProject(
    project: IProject,
    codeStatus?: IAPCProjectCode | null,
  ): Promise<IAPCProject | null> {
    const projectId = codeStatus?.projectId || project.syncReference;
    if (!projectId || !project.businessUnitCode) {
      return null;
    }

    const year = this.getResolveYear(project);
    return this.syncRepo.getProjectByProjectId(projectId, project.businessUnitCode, year);
  }

  public buildTimeline(
    project: IProject,
    apcProject: IAPCProject | null,
    codeStatus: IAPCProjectCode | null,
  ): ISyncTimelineStep[] {
    const resolvedState = resolveProjectCodeSyncState(
      project.syncReference,
      codeStatus,
    );
    const isTracking = !!project.syncReference;
    const isPending =
      resolvedState.normalizedStatus === "PendingBUApproval" ||
      resolvedState.normalizedStatus === "PendingBODApproval";
    const hasApprovedCode =
      resolvedState.normalizedStatus === "Approved" && !!codeStatus?.code?.trim();
    const hasSyncFailure =
      isTracking &&
      (resolvedState.hasSyncFailure || codeStatus?.status === "Rejected");
    const trackingDate = this.getTrackingTimestamp(project);

    const steps: ISyncTimelineStep[] = [
      {
        key: "tracking",
        label: "Theo dõi dự án",
        date: trackingDate,
        status: isTracking ? "done" : "pending",
      },
      {
        key: "am_initiated",
        label: "AM khởi tạo",
        date: apcProject?.created || codeStatus?.created,
        status: apcProject || codeStatus ? "done" : isTracking ? "pending" : "skipped",
      },
      {
        key: "code_assigned",
        label: "Dự án được cấp mã",
        date: codeStatus?.created,
        status: codeStatus ? "done" : isTracking ? "pending" : "skipped",
      },
      {
        key: "sync_started",
        label: "Bắt đầu đồng bộ",
        date: codeStatus?.created,
        status: codeStatus ? "done" : isTracking ? "pending" : "skipped",
      },
    ];

    if (isPending) {
      steps.push({
        key: "waiting_confirmation",
        label: "Chờ xác nhận",
        date: codeStatus?.modified,
        status: "pending",
      });
    }

    if (hasSyncFailure) {
      steps.push({
        key: "sync_success",
        label: "Đồng bộ thất bại",
        date: codeStatus?.modified || trackingDate,
        status: "failed",
      });
    } else {
      steps.push({
        key: "sync_success",
        label: "Đồng bộ thành công",
        date: hasApprovedCode ? codeStatus?.modified : undefined,
        status: hasApprovedCode ? "done" : isTracking ? "pending" : "skipped",
      });
    }

    return steps;
  }

  private getTrackingTimestamp(project: IProject): string | undefined {
    const histories = project.histories || [];
    for (let index = histories.length - 1; index >= 0; index -= 1) {
      const event = histories[index];
      if (TRACKING_HISTORY_ACTIONS.has(event.action)) {
        return event.timestamp;
      }
    }

    return project.lastSyncAt;
  }
}
