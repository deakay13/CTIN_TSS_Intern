import * as React from "react";
import { Navigate, useParams } from "react-router-dom";

import type { ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";
import { DetailPage } from "./DetailPage";

export const TicketDetailRoutePage: React.FC<{ dataSource: ITicketDetailDataSource }> = ({ dataSource }) => {
  const { ticketId } = useParams<{ ticketId: string }>();
  const parsedTicketId = Number(ticketId);
  if (!Number.isInteger(parsedTicketId) || parsedTicketId <= 0) return <Navigate to="/tickets" replace />;
  return <DetailPage ticketId={parsedTicketId} dataSource={dataSource} />;
};
