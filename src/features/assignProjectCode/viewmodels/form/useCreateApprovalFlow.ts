import * as React from "react";
import type { IApproverInfo } from "../../services/DepartmentService";
import { UserRole, classifyBodBranch } from "../../config/constants";
import { formatDateTime } from "@core/helper/dateHelper";
import type {
  IFlowStep,
  FlowType,
  IApprovalFlowResult,
} from "./useApprovalFlow";
import { approverListText } from "./useApprovalFlow";

// ── Step builders for Create mode ──────────────────────────────────────────────

function buildCreateAMSteps(
  currentUserName: string,
  step2Approvers: IApproverInfo[],
  step3Approvers: IApproverInfo[],
  now: string,
): IFlowStep[] {
  return [
    {
      label: "Tạo đơn",
      state: "current",
      info: currentUserName,
      date: now,
    },
    {
      label: "Gửi đơn",
      state: "pending",
      info: currentUserName,
      date: now,
    },
    {
      label: "GĐBU phê duyệt",
      state: "pending",
      subInfo: approverListText(step2Approvers),
      date: now,
    },
    {
      label: "TGĐ/PTGĐ phê duyệt",
      state: "pending",
      subInfo: approverListText(step3Approvers),
      date: now,
    },
  ];
}

function buildCreateLeaderBUSteps(
  currentUserName: string,
  amName: string,
  step3Approvers: IApproverInfo[],
  now: string,
): IFlowStep[] {
  return [
    {
      label: "Tạo đơn",
      state: "current",
      info: currentUserName,
      date: now,
    },
    {
      label: "Giao dự án cho AM",
      state: "pending",
      info: amName || undefined,
      date: now,
    },
    {
      label: "TGĐ phê duyệt",
      state: "pending",
      subInfo: approverListText(step3Approvers),
      date: now,
    },
  ];
}

function buildCreateTGDSteps(
  currentUserName: string,
  amName: string,
  now: string,
): IFlowStep[] {
  return [
    {
      label: "Tạo đơn",
      state: "current",
      info: currentUserName,
      date: now,
    },
    {
      label: "Giao dự án cho AM",
      state: "pending",
      info: amName || undefined,
      date: now,
    },
  ];
}

function buildCreatePTGDSteps(
  currentUserName: string,
  amName: string,
  step3Approvers: IApproverInfo[],
  budget: number | undefined,
  now: string,
): IFlowStep[] {
  const branch = classifyBodBranch(budget);

  // Budget ≤ 50B → PTGĐ tự duyệt, 2 bước giống TGĐ
  if (branch === "ptgd") {
    return [
      {
        label: "Tạo đơn",
        state: "current",
        info: currentUserName,
        date: now,
      },
      {
        label: "Giao dự án cho AM",
        state: "pending",
        info: amName || undefined,
        date: now,
      },
    ];
  }

  // Budget > 50B → cần TGĐ duyệt, 3 bước
  return [
    {
      label: "Tạo đơn",
      state: "current",
      info: currentUserName,
      date: now,
    },
    {
      label: "Giao dự án cho AM",
      state: "pending",
      info: amName || undefined,
      date: now,
    },
    {
      label: "TGĐ phê duyệt",
      state: "pending",
      subInfo: approverListText(step3Approvers),
      date: now,
    },
  ];
}

// ── Flow type from role ────────────────────────────────────────────────────────

function detectCreateFlowType(userRole: string | null): FlowType {
  if (userRole === UserRole.TGD) return "tgd";
  if (userRole === UserRole.PTGD) return "ptgd";
  if (userRole === UserRole.LeaderBU) return "leaderBU";
  // AM or unknown → default AM flow
  return "am";
}

// ── Status label for create ────────────────────────────────────────────────────

function getCreateStatusInfo(
  userRole: string | null,
  budget?: number,
): {
  label: string;
  variant: "warning" | "info" | "success" | "error";
} {
  if (userRole === UserRole.TGD) {
    return { label: "Giao dự án cho AM", variant: "success" };
  }
  if (userRole === UserRole.PTGD) {
    const branch = classifyBodBranch(budget);
    if (branch === "ptgd") {
      return { label: "Giao dự án cho AM", variant: "success" };
    }
    return { label: "Chờ TGĐ phê duyệt", variant: "info" };
  }
  if (userRole === UserRole.LeaderBU) {
    return { label: "Chờ TGD/PTGD phê duyệt", variant: "info" };
  }
  // AM
  return { label: "Chờ LĐBU phê duyệt", variant: "warning" };
}

// ── Hook ───────────────────────────────────────────────────────────────────────

export function useCreateApprovalFlow(
  userRole: string | null,
  currentUserName: string,
  step2Approvers: IApproverInfo[],
  step3Approvers: IApproverInfo[],
  amName: string,
  budget?: number,
): IApprovalFlowResult | null {
  return React.useMemo(() => {
    if (!userRole) return null;

    const flowType = detectCreateFlowType(userRole);
    const { label: statusLabel, variant: statusVariant } =
      getCreateStatusInfo(userRole, budget);

    const now = formatDateTime(new Date().toISOString()) || "";

    let steps: IFlowStep[];
    switch (flowType) {
      case "am":
        steps = buildCreateAMSteps(
          currentUserName,
          step2Approvers,
          step3Approvers,
          now,
        );
        break;
      case "leaderBU":
        steps = buildCreateLeaderBUSteps(currentUserName, amName, step3Approvers, now);
        break;
      case "tgd":
        steps = buildCreateTGDSteps(currentUserName, amName, now);
        break;
      case "ptgd":
        steps = buildCreatePTGDSteps(currentUserName, amName, step3Approvers, budget, now);
        break;
    }

    return { flowType, steps, statusLabel, statusVariant };
  }, [userRole, currentUserName, step2Approvers, step3Approvers, amName, budget]);
}
