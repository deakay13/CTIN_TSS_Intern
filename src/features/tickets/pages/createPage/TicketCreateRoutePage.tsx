import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { TicketCreatePage, type ITicketCreatePageProps } from "./TicketCreatePage";

/** Wrapper điều hướng sau khi khởi tạo ticket thành công tại /tickets/new, tự động điền thông tin từ Intake Request nếu có. */
export const TicketCreateRoutePage: React.FC<Omit<ITicketCreatePageProps, "onCreated">> = (props) => {
  const navigate = useNavigate();
  const location = useLocation();
  const intakeRequest = (location.state as { intakeRequest?: IIntakeRequest })?.intakeRequest;

  const mergedInitialValues = React.useMemo(() => {
    if (!intakeRequest) return props.initialValues;
    return {
      ...props.initialValues,
      summary: intakeRequest.subject || props.initialValues.summary,
      requesterEmail: intakeRequest.senderEmail || props.initialValues.requesterEmail,
      source: intakeRequest.source || props.initialValues.source,
      severity: intakeRequest.severity || props.initialValues.severity,
    };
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
