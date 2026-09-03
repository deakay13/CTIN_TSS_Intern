import * as React from "react";
import { DefaultButton, MessageBar, MessageBarType } from "@fluentui/react";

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
  RMA_TICKET_TERMINAL: "Ticket đã kết thúc",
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

  React.useEffect(() => {
    let active = true;
    void runtime.accessService.resolve(runtime.actor.email).then(async (access) => {
      if (!active) return;
      const allowed = access.can("rma.create");
      setCanCreate(allowed);
      setCanCorrect(access.can("rma.correct"));
      if (!allowed) return;
      try {
        const result = await runtime.caseService.prepareCreate(ticketId, runtime.actor);
        if (active) setDisabledReason(result.eligible ? undefined : result.disabledReason);
      } catch {
        if (active) setDisabledReason("RMA_OPERATION_FAILED");
      }
    });
    return () => { active = false; };
  }, [runtime, ticketId]);

  if (canCreate !== true) return null;
  const reason = disabledReason ? eligibilityText[disabledReason] || "Chưa đủ điều kiện tạo RMA" : undefined;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
      <DefaultButton
        iconProps={{ iconName: "Repair" }}
        text="Tạo RMA"
        onClick={() => setIsOpen(true)}
        disabled={Boolean(reason)}
        title={reason}
      />
      {reason && <MessageBar messageBarType={MessageBarType.info}>{reason}</MessageBar>}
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
    </div>
  );
};
