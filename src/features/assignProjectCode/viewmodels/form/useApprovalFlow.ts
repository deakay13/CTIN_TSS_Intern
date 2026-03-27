import * as React from "react";
import type { IMergedProjectItem } from "../../models/IMergedProjectItem";
import type { IApproverInfo } from "../../services/DepartmentService";
import { formatDateTime } from "@core/helper/dateHelper";

// ── Interfaces ─────────────────────────────────────────────────────────────────

export type FlowStepState = "completed" | "current" | "pending";

export interface IFlowStep {
  label: string;
  state: FlowStepState;
  /** Tên người thực hiện (đã duyệt hoặc đang chờ) */
  info?: string;
  /** Thông tin phụ — danh sách người duyệt dự kiến */
  subInfo?: string;
  /** Thời gian thực hiện */
  date?: string;
}

export type FlowType = "am" | "leaderBU" | "tgd" | "ptgd";

export interface IApprovalFlowResult {
  flowType: FlowType;
  steps: IFlowStep[];
  statusLabel: string;
  statusVariant: "warning" | "info" | "success" | "error";
}

// ── Helpers ────────────────────────────────────────────────────────────────────

export function approverListText(
  approvers: IApproverInfo[],
): string | undefined {
  if (approvers.length === 0) return undefined;
  return approvers.map((a) => `• ${a.name}`).join("\n");
}

// ── Flow determination ─────────────────────────────────────────────────────────

function detectFlowType(item: IMergedProjectItem): FlowType {
  // Has BU approval data → AM flow (4 steps)
  if (item.approvedByBU) return "am";
  if (
    item.status === "PendingBUApproval" ||
    item.status === "Submitted"
  ) {
    return "am";
  }

  // Has BOD approval or pending BOD → LeaderBU flow (3 steps)
  if (item.approvedByBOD || item.status === "PendingBODApproval") {
    return "leaderBU";
  }

  // Approved with no BU/BOD records → auto-approved by TGĐ (2 steps)
  if (item.status === "Approved" && !item.approvedByBU && !item.approvedByBOD) {
    return "tgd";
  }

  // Rejected → detect from whichever approval data exists
  if (item.status === "Rejected") {
    if (item.approvedByBU) return "am";
    return "leaderBU";
  }

  // Draft → default to AM
  return "am";
}

// ── Status label & variant ─────────────────────────────────────────────────────

function getStatusInfo(
  status: string,
): { label: string; variant: "warning" | "info" | "success" | "error" } {
  switch (status) {
    case "PendingBUApproval":
    case "Submitted":
      return { label: "Chờ LĐBU Phê Duyệt", variant: "warning" };
    case "PendingBODApproval":
      return { label: "Chờ TGD/PTGD Phê Duyệt", variant: "info" };
    case "Approved":
      return { label: "Đã Phê Duyệt", variant: "success" };
    case "Rejected":
      return { label: "Đã Từ Chối", variant: "error" };
    case "Draft":
      return { label: "Bản nháp", variant: "warning" };
    default:
      return { label: status, variant: "info" };
  }
}

// ── Step builders ──────────────────────────────────────────────────────────────

function buildAMSteps(
  item: IMergedProjectItem,
  step2Approvers: IApproverInfo[],
  step3Approvers: IApproverInfo[],
): IFlowStep[] {
  const steps: IFlowStep[] = [];

  // Step 1: Tạo đơn — always completed (item exists)
  steps.push({
    label: "Tạo đơn",
    state: "completed",
    info: item.authorName || item.authorEmail,
    date: formatDateTime(item.created) || undefined,
  });

  // Step 2: Gửi đơn — completed if status is past Draft
  const isDraft = item.status === "Draft";
  steps.push({
    label: "Gửi đơn",
    state: isDraft ? "current" : "completed",
    info: isDraft
      ? (item.authorName || item.authorEmail || undefined)
      : `Gửi bởi: ${item.authorName || item.authorEmail || ""}`,
    date: isDraft ? undefined : (formatDateTime(item.created) || undefined),
  });

  // Step 3: GĐBU phê duyệt
  const buApproved = !!item.approvedByBU;
  const isPendingBU =
    item.status === "PendingBUApproval" || item.status === "Submitted";
  steps.push({
    label: "GĐBU phê duyệt",
    state: buApproved ? "completed" : isPendingBU ? "current" : "pending",
    info: buApproved
      ? item.approvedByBU!.title
      : undefined,
    subInfo: !buApproved
      ? approverListText(step2Approvers)
      : undefined,
    date: buApproved ? (formatDateTime(item.approvedByBUDate) || undefined) : undefined,
  });

  // Step 4: TGĐ/PTGĐ phê duyệt
  const bodApproved = !!item.approvedByBOD;
  const isPendingBOD = item.status === "PendingBODApproval";
  steps.push({
    label: "TGĐ/PTGĐ phê duyệt",
    state: bodApproved ? "completed" : isPendingBOD ? "current" : "pending",
    info: bodApproved
      ? `Đã duyệt: ${item.approvedByBOD!.title}`
      : undefined,
    subInfo: !bodApproved
      ? approverListText(step3Approvers)
      : undefined,
    date: bodApproved ? (formatDateTime(item.approvedByBODDate) || undefined) : undefined,
  });

  return steps;
}

function buildLeaderBUSteps(
  item: IMergedProjectItem,
  step3Approvers: IApproverInfo[],
): IFlowStep[] {
  const steps: IFlowStep[] = [];

  // Step 1: Tạo đơn
  steps.push({
    label: "Tạo đơn",
    state: "completed",
    info: item.authorName || item.authorEmail,
    date: formatDateTime(item.created) || undefined,
  });

  // Step 2: Giao dự án cho AM
  const amName = item.am?.title || item.am?.email;
  const isAssigned = item.status !== "Draft";
  steps.push({
    label: "Giao dự án cho AM",
    state: isAssigned ? "completed" : "current",
    info: amName,
    date: isAssigned ? (formatDateTime(item.created) || undefined) : undefined,
  });

  // Step 3: TGĐ phê duyệt
  const bodApproved = !!item.approvedByBOD;
  const isPendingBOD = item.status === "PendingBODApproval";
  steps.push({
    label: "TGĐ phê duyệt",
    state: bodApproved ? "completed" : isPendingBOD ? "current" : "pending",
    info: bodApproved
      ? `Đã duyệt: ${item.approvedByBOD!.title}`
      : undefined,
    subInfo: !bodApproved
      ? approverListText(step3Approvers)
      : undefined,
    date: bodApproved ? (formatDateTime(item.approvedByBODDate) || undefined) : undefined,
  });

  return steps;
}

function buildTGDSteps(item: IMergedProjectItem): IFlowStep[] {
  const steps: IFlowStep[] = [];

  // Step 1: Tạo đơn
  steps.push({
    label: "Tạo đơn",
    state: "completed",
    info: item.authorName || item.authorEmail,
    date: formatDateTime(item.created) || undefined,
  });

  // Step 2: Giao dự án cho AM
  const amName = item.am?.title || item.am?.email;
  steps.push({
    label: "Giao dự án cho AM",
    state: "completed",
    info: amName,
    date: formatDateTime(item.modified || item.created) || undefined,
  });

  return steps;
}

// ── Hook ───────────────────────────────────────────────────────────────────────

export function useApprovalFlow(
  item: IMergedProjectItem | undefined,
  step2Approvers: IApproverInfo[],
  step3Approvers: IApproverInfo[],
): IApprovalFlowResult | null {
  return React.useMemo(() => {
    if (!item) return null;

    const flowType = detectFlowType(item);
    const { label: statusLabel, variant: statusVariant } = getStatusInfo(
      item.status,
    );

    let steps: IFlowStep[];
    switch (flowType) {
      case "am":
        steps = buildAMSteps(item, step2Approvers, step3Approvers);
        break;
      case "leaderBU":
        steps = buildLeaderBUSteps(item, step3Approvers);
        break;
      case "tgd":
      case "ptgd":
        steps = buildTGDSteps(item);
        break;
    }

    return { flowType, steps, statusLabel, statusVariant };
  }, [item, step2Approvers, step3Approvers]);
}
