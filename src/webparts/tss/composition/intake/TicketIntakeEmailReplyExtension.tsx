import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import {
  IntakeEmailReplyModal,
  type IIntakeEmailReplyContext,
  type IIntakeEmailReplyRuntime,
} from "@features/intakeRequest";
import type { ITicket } from "@features/tickets/models/ITicket";

export interface ITicketIntakeEmailReplyExtensionProps {
  readonly ticket: ITicket;
  readonly runtime: IIntakeEmailReplyRuntime;
}

const parseIntakeId = (value: string): number | undefined => {
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

const createTicketReplyContext = (
  ticket: ITicket,
  intakeId?: number,
): IIntakeEmailReplyContext => ({
  intakeId,
  ticketId: ticket.id,
  referenceCode: ticket.ticketNumber,
  recipientEmail: ticket.requesterEmail || "",
  recipientName: ticket.requesterName || "",
  customerKey: ticket.customerSnapshot?.code,
  projectKey: ticket.projectSnapshot?.code,
  ticketTypeKey: ticket.ticketType,
  severityCode: ticket.severityCode,
  statusKey: String(ticket.status),
  summary: ticket.summary,
  issueDescription: ticket.description,
  assigneeName: undefined,
  assigneeEmail: ticket.assigneeEmail,
  rootCause: ticket.rootCause,
  workaround: ticket.workaround,
  resolution: ticket.resolution,
});

export const TicketIntakeEmailReplyExtension: React.FC<
  ITicketIntakeEmailReplyExtensionProps
> = ({ ticket, runtime }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isOpen, setIsOpen] = React.useState(false);
  const [intakeId, setIntakeId] = React.useState<number>();

  React.useEffect(() => {
    const raw = searchParams.get("autoReplyFromIntake");
    if (!raw) return;
    setIntakeId(parseIntakeId(raw));
    setIsOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("autoReplyFromIntake");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const context = React.useMemo(
    () => createTicketReplyContext(ticket, intakeId),
    [intakeId, ticket],
  );

  return (
    <IntakeEmailReplyModal
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      context={context}
      runtime={runtime}
      onSent={() => navigate("/intake")}
    />
  );
};
