import * as React from "react";
import { useNavigate } from "react-router-dom";

import { TicketCreatePage, type ITicketCreatePageProps } from "./TicketCreatePage";

/** Owns navigation after a manually created ticket is persisted. */
export const TicketCreateRoutePage: React.FC<Omit<ITicketCreatePageProps, "onCreated">> = (props) => {
  const navigate = useNavigate();
  return (
    <TicketCreatePage
      {...props}
      onCreated={(ticket) => navigate(`/tickets/${ticket.id}`)}
    />
  );
};

export default TicketCreateRoutePage;
