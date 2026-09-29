import * as React from "react";
import { ActionButton } from "@core/ui/buttons";

import type { IRmaActor } from "../domain/RmaCommands";
import type { RmaAccessService } from "../access/RmaAccessService";
import { useRmaAccess } from "../access/RmaAccessContext";
import type { RmaCaseService } from "../services/RmaCaseService";
import type { RmaBulkCreateService } from "../services/RmaBulkCreateService";
import type { RmaWorkflowService } from "../services/RmaWorkflowService";
import { RmaCreatePanel } from "./RmaCreatePanel";
import { RMA_TERMINAL_TICKET_STATUSES } from "../policies/RmaEligibilityPolicy";

export interface ITicketRmaExtensionProps {
  readonly ticketId: number;
  readonly ticketStatus: string;
  readonly runtime: {
    readonly actor: IRmaActor;
    readonly accessService: RmaAccessService;
    readonly caseService: RmaCaseService;
    readonly bulkCreateService: RmaBulkCreateService;
    readonly workflowService: RmaWorkflowService;
  };
}

const logRmaEligibility = (details: Readonly<Record<string, string | number | boolean | undefined>>): void => {
  console.log("[RMA_CREATE_ELIGIBILITY]", JSON.stringify(details));
};

export const TicketRmaExtension: React.FC<ITicketRmaExtensionProps> = ({ ticketId, ticketStatus, runtime }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const { isLoading, access } = useRmaAccess();
  const canCreate = access?.can("rma.create") === true;
  const canCorrect = access?.can("rma.correct") === true;

  React.useEffect(() => {
    if (isLoading || !access || canCreate) return;
    logRmaEligibility({
      ticketId,
      permissionGranted: false,
      status: "blocked",
      eligible: false,
      disabledReason: "RMA_PERMISSION_DENIED",
      eligibleDeviceCount: 0,
    });
  }, [access, canCreate, isLoading, ticketId]);

  if (RMA_TERMINAL_TICKET_STATUSES.some((status) => status === ticketStatus) || (!isLoading && !canCreate)) return null;
  return (
    <React.Fragment>
      <ActionButton
        disabled={isLoading}
        iconName="Repair"
        label={isLoading ? "Đang kiểm tra RMA..." : "Tạo RMA"}
        loading={isLoading}
        onClick={() => setIsOpen(true)}
        title={isLoading ? "Đang kiểm tra quyền tạo RMA" : undefined}
        variant="full"
      />
      <RmaCreatePanel
        isOpen={isOpen}
        ticketId={ticketId}
        actor={runtime.actor}
        service={runtime.caseService}
        bulkService={runtime.bulkCreateService}
        workflow={runtime.workflowService}
        canCorrect={canCorrect}
        onDismiss={() => setIsOpen(false)}
        onOpenDetail={(rmaCaseId) => { window.location.hash = `/assets?section=rma&rmaId=${rmaCaseId}`; }}
      />
    </React.Fragment>
  );
};
