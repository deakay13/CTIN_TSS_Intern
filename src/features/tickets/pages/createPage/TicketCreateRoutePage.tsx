import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";

import { TicketCreatePage, type ITicketCreatePageProps } from "./TicketCreatePage";
import { mapIntakeToTicketForm } from "../../../intakeRequest/helpers/intakeToTicketMapper";

/** Owns navigation after a manually created ticket is persisted. */
export const TicketCreateRoutePage: React.FC<
  Omit<ITicketCreatePageProps, "onCreated"> & {
    onIntakeConverted?: (intakeId: number, ticketId: number) => Promise<void>;
  }
> = (props) => {
  const navigate = useNavigate();
  const location = useLocation();

  // If we navigated here from Intake Request details with state, pre-fill the form
  const intakeRequest = location.state?.intakeRequest;
  const [mergedInitialValues, setMergedInitialValues] = React.useState(props.initialValues);
  const [isInitializing, setIsInitializing] = React.useState(!!intakeRequest);

  React.useEffect(() => {
    let disposed = false;
    
    async function initForm() {
      if (!intakeRequest) {
        if (!disposed) setMergedInitialValues(props.initialValues);
        return;
      }

      setIsInitializing(true);
      try {
        const mapped = mapIntakeToTicketForm(intakeRequest);
        if (mapped.attachments && mapped.attachments.length > 0) {
          const processedAttachments = await Promise.all(
            mapped.attachments.map(async (att) => {
              if (att.linkUrl) {
                try {
                  const res = await fetch(att.linkUrl);
                  if (res.ok) {
                    const blob = await res.blob();
                    const file = new File([blob], att.name, { type: blob.type });
                    return { ...att, file, linkUrl: undefined, size: file.size };
                  }
                } catch (e) {
                  console.warn("Failed to fetch attachment blob", e);
                }
              }
              return att;
            })
          );
          mapped.attachments = processedAttachments;
        }
        if (!disposed) {
          setMergedInitialValues({ ...props.initialValues, ...mapped });
        }
      } finally {
        if (!disposed) setIsInitializing(false);
      }
    }

    void initForm();
    return () => { disposed = true; };
  }, [props.initialValues, intakeRequest]);

  if (isInitializing) {
    return <div>Đang tải dữ liệu đính kèm...</div>;
  }

  return (
    <TicketCreatePage
      {...props}
      initialValues={mergedInitialValues}
      onCreated={async (ticket) => {
        if (intakeRequest && props.onIntakeConverted) {
          await props.onIntakeConverted(intakeRequest.id, ticket.id);
        }
        navigate(`/tickets/${ticket.id}`);
      }}
    />
  );
};

export default TicketCreateRoutePage;
