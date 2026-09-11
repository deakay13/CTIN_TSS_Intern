import * as React from "react";
import { ActionButton } from "@core/ui/buttons";

import type { IRmaActor } from "../domain/RmaCommands";
import type { RmaAccessService } from "../access/RmaAccessService";
import type { RmaCaseService } from "../services/RmaCaseService";
import type { RmaWorkflowService } from "../services/RmaWorkflowService";
import { RmaCreatePanel } from "./RmaCreatePanel";

export interface ITicketRmaExtensionProps {
  readonly ticketId: number;
  readonly runtime: {
    readonly actor: IRmaActor;
    readonly accessService: RmaAccessService;
    readonly caseService: RmaCaseService;
    readonly workflowService: RmaWorkflowService;
  };
}

const eligibilityText: Readonly<Record<string, string>> = {
  RMA_TICKET_TYPE_NOT_SUPPORTED: "RMA không áp dụng cho Ticket Phần mềm/Dịch vụ.",
  RMA_TICKET_TERMINAL: "Ticket đã kết thúc",
  RMA_TICKET_NOT_IN_PROGRESS: "Ticket chưa bắt đầu xử lý nên chưa thể tạo RMA.",
  RMA_TICKET_SCOPE_INCOMPLETE: "Ticket chưa đủ phạm vi Khách hàng/Dự án",
  RMA_ACTIVE_CASE_EXISTS: "Thiết bị đã có RMA đang hoạt động",
  RMA_DEVICE_PROJECT_MISMATCH: "Thiết bị không thuộc đúng dự án",
  RMA_OPERATION_FAILED: "Không tải được dữ liệu tạo RMA. Vui lòng tải lại trang.",
};

export const TicketRmaExtension: React.FC<ITicketRmaExtensionProps> = ({ ticketId, runtime }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [canCreate, setCanCreate] = React.useState<boolean>();
  const [canCorrect, setCanCorrect] = React.useState(false);
  const [disabledReason, setDisabledReason] = React.useState<string>();
  const [eligibilityState, setEligibilityState] = React.useState<"loading" | "ready">("loading");

  React.useEffect(() => {
    let active = true;
    setEligibilityState("loading");
    void runtime.accessService.resolve(runtime.actor.email).then(async (access) => {
      if (!active) return;
      const allowed = access.can("rma.create");
      setCanCreate(allowed);
      setCanCorrect(access.can("rma.correct"));
      if (!allowed) {
        setEligibilityState("ready");
        return;
      }
      try {
        const result = await runtime.caseService.prepareCreate(ticketId, runtime.actor);
        if (active) {
          setDisabledReason(result.eligible ? undefined : result.disabledReason);
          setEligibilityState("ready");
        }
      } catch {
        if (active) {
          setDisabledReason("RMA_OPERATION_FAILED");
          setEligibilityState("ready");
        }
      }
    });
    return () => { active = false; };
  }, [runtime, ticketId]);

  if (canCreate !== true || eligibilityState !== "ready") return null;
  const reason = disabledReason ? eligibilityText[disabledReason] || "Chưa đủ điều kiện tạo RMA" : undefined;
  if (disabledReason === "RMA_TICKET_TERMINAL") {
    return <span role="status" title={reason}>RMA không khả dụng: {reason}</span>;
  }
  return (
    <React.Fragment>
      <ActionButton
        disabled={Boolean(reason)}
        iconName="Repair"
        label="Tạo RMA"
        onClick={() => setIsOpen(true)}
        title={reason}
        variant="full"
      />
      <RmaCreatePanel
        isOpen={isOpen}
        ticketId={ticketId}
        actor={runtime.actor}
        service={runtime.caseService}
        workflow={runtime.workflowService}
        canCorrect={canCorrect}
        onDismiss={() => setIsOpen(false)}
        onOpenDetail={(rmaCaseId) => { window.location.hash = `/assets?section=rma&rmaId=${rmaCaseId}`; }}
      />
    </React.Fragment>
  );
};
