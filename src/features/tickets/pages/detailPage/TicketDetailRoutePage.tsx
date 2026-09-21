import * as React from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";

import type { ITicketWorkflowActionsProps } from "../../components/TicketWorkflowActions/TicketWorkflowActions";
import type { ITicket } from "../../models/ITicket";
import type { ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";
import { DetailPage } from "./DetailPage";

export interface ITicketDetailRoutePageProps {
  dataSource: ITicketDetailDataSource;
  workflowActionFactory?: (ticketId: number) => Omit<ITicketWorkflowActionsProps, "ticket" | "isExecuting" | "availableStatuses">;
  renderExtension?: (ticket: ITicket) => React.ReactNode;
  renderActionExtension?: (ticket: ITicket) => React.ReactNode;
  onBack?: () => void;
}

export const TicketDetailRoutePage: React.FC<ITicketDetailRoutePageProps> = ({
  dataSource,
  workflowActionFactory,
  renderExtension,
  renderActionExtension,
  onBack,
}) => {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();

  const handleBack = React.useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    if (window.history.state && typeof window.history.state.idx === "number" && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      navigate("/tickets");
    }
  }, [navigate, onBack]);

  const parsedTicketId = Number(ticketId);
  if (!Number.isInteger(parsedTicketId) || parsedTicketId <= 0) return <Navigate to="/tickets" replace />;
  return <DetailPage
    ticketId={parsedTicketId}
    dataSource={dataSource}
    workflowActions={workflowActionFactory?.(parsedTicketId)}
    renderExtension={renderExtension}
    renderActionExtension={renderActionExtension}
    onBack={handleBack}
  />;
};
