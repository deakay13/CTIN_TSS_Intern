import * as React from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";

import type { ITicketWorkflowActionsProps } from "../../components/TicketWorkflowActions/TicketWorkflowActions";
import type { TicketActionType } from "../../components/TicketActionPanel/TicketActionPanel";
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
  const [searchParams] = useSearchParams();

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
  const initialAction: TicketActionType | undefined = searchParams.get("action") === "waitApproval" ? "waitApproval" : undefined;
  return <DetailPage
    ticketId={parsedTicketId}
    dataSource={dataSource}
    workflowActions={workflowActionFactory?.(parsedTicketId)}
    initialAction={initialAction}
    renderExtension={renderExtension}
    renderActionExtension={renderActionExtension}
    onBack={handleBack}
  />;
};
