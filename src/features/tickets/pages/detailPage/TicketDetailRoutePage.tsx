import * as React from "react";
import { Navigate, useParams } from "react-router-dom";

import type { ITicketWorkflowActionsProps } from "../../components/TicketWorkflowActions/TicketWorkflowActions";
import type { ITicket } from "../../models/ITicket";
import type { ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";
import { DetailPage } from "./DetailPage";

export interface ITicketDetailRoutePageProps {
  dataSource: ITicketDetailDataSource;
  workflowActionFactory?: (ticketId: number) => Omit<ITicketWorkflowActionsProps, "ticket" | "isExecuting" | "availableStatuses">;
  renderExtension?: (ticket: ITicket) => React.ReactNode;
  renderActionExtension?: (ticket: ITicket) => React.ReactNode;
}

export const TicketDetailRoutePage: React.FC<ITicketDetailRoutePageProps> = ({
  dataSource,
  workflowActionFactory,
  renderExtension,
  renderActionExtension,
}) => {
  const { ticketId } = useParams<{ ticketId: string }>();
  const parsedTicketId = Number(ticketId);
  if (!Number.isInteger(parsedTicketId) || parsedTicketId <= 0) return <Navigate to="/tickets" replace />;
  return <DetailPage
    ticketId={parsedTicketId}
    dataSource={dataSource}
    workflowActions={workflowActionFactory?.(parsedTicketId)}
    renderExtension={renderExtension}
    renderActionExtension={renderActionExtension}
  />;
};
