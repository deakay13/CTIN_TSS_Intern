import * as React from "react";
import { useNavigate } from "react-router-dom";

import { TicketIntakePage, type ITicketIntakePageProps } from "./TicketIntakePage";

/** Owns route navigation after the intake page persists a new ticket. */
export const TicketIntakeRoutePage: React.FC<Omit<ITicketIntakePageProps, "onCreated">> = (props) => {
  const navigate = useNavigate();
  return <TicketIntakePage
    {...props}
    onCreated={(ticket) => navigate(`/tickets/${ticket.id}`)}
  />;
};
