import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";

import { TicketCreatePage, type ITicketCreatePageProps } from "./TicketCreatePage";
import { mapIntakeToTicketForm } from "../../../intakeRequest/helpers/intakeToTicketMapper";

/** Owns navigation after a manually created ticket is persisted. */
export const TicketCreateRoutePage: React.FC<Omit<ITicketCreatePageProps, "onCreated">> = (props) => {
  const navigate = useNavigate();
  const location = useLocation();

  // If we navigated here from Intake Request details with state, pre-fill the form
  const intakeRequest = location.state?.intakeRequest;
  const mergedInitialValues = React.useMemo(() => {
    if (intakeRequest) {
      return { ...props.initialValues, ...mapIntakeToTicketForm(intakeRequest) };
    }
    return props.initialValues;
  }, [props.initialValues, intakeRequest]);

  return (
    <TicketCreatePage
      {...props}
      initialValues={mergedInitialValues}
      onCreated={(ticket) => navigate(`/tickets/${ticket.id}`)}
    />
  );
};

export default TicketCreateRoutePage;
