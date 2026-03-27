import * as React from "react";
import type { IMergedProjectItem } from "../../models/IMergedProjectItem";
import type { IApproverInfo } from "../../services/DepartmentService";
import type { IApprovalFlowResult } from "../form/useApprovalFlow";
import { useApprovalFlow } from "../form/useApprovalFlow";
import { UserRole } from "../../config/constants";
import type DepartmentService from "../../services/DepartmentService";

interface UseDetailPanelVMParams {
  item: IMergedProjectItem | null;
  userRole: string | null;
  isAlsoLeaderBU: boolean;
  userDepartmentCodes: string[];
  departmentService: DepartmentService;
}

interface UseDetailPanelVMReturn {
  isApprover: boolean;
  flowResult: IApprovalFlowResult | null;
  loadingApprovers: boolean;
}

export function useDetailPanelVM({
  item,
  userRole,
  isAlsoLeaderBU,
  userDepartmentCodes,
  departmentService,
}: UseDetailPanelVMParams): UseDetailPanelVMReturn {
  const [step2Approvers, setStep2Approvers] = React.useState<IApproverInfo[]>(
    [],
  );
  const [step3Approvers, setStep3Approvers] = React.useState<IApproverInfo[]>(
    [],
  );
  const [loadingApprovers, setLoadingApprovers] = React.useState(false);

  // Load approver data when item changes
  React.useEffect(() => {
    if (!item?.bu) {
      setStep2Approvers([]);
      setStep3Approvers([]);
      return;
    }
    setLoadingApprovers(true);
    void departmentService
      .getPotentialApprovers(item.bu, item.budget)
      .then((result) => {
        setStep2Approvers(result.step2);
        setStep3Approvers(result.step3);
      })
      .catch(() => {
        /* approver info is non-critical */
      })
      .finally(() => setLoadingApprovers(false));
  }, [item?.bu, item?.budget, departmentService]);

  // Compute approval flow
  const flowResult = useApprovalFlow(item ?? undefined, step2Approvers, step3Approvers);

  // Compute isApprover (extracted from EditPage.tsx logic)
  const isApprover = React.useMemo(() => {
    if (!item || !userRole) return false;

    // PendingBUApproval / Submitted: LeaderBU of same BU, or TGĐ/PTGĐ acting as LĐBU
    if (
      (item.status === "PendingBUApproval" || item.status === "Submitted") &&
      (userRole === UserRole.LeaderBU ||
        ((userRole === UserRole.TGD || userRole === UserRole.PTGD) &&
          isAlsoLeaderBU &&
          userDepartmentCodes.includes(item.bu)))
    ) {
      return true;
    }

    // PendingBODApproval: TGĐ or PTGĐ
    if (
      item.status === "PendingBODApproval" &&
      (userRole === UserRole.TGD || userRole === UserRole.PTGD)
    ) {
      return true;
    }

    return false;
  }, [item, userRole, isAlsoLeaderBU, userDepartmentCodes]);

  return { isApprover, flowResult, loadingApprovers };
}
