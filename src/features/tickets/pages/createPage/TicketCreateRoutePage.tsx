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

  // Map Intake data before mounting TicketForm. The form treats initialValues as
  // an initializer, so applying mapped values later would leave its local state
  // holding the manual-create defaults.
  const intakeRequest = location.state?.intakeRequest;
  const initializationKey = intakeRequest ? `intake-${intakeRequest.id}` : "manual";
  const mappedInitialValues = React.useMemo(
    () => intakeRequest
      ? { ...props.initialValues, ...mapIntakeToTicketForm(intakeRequest) }
      : props.initialValues,
    [props.initialValues, intakeRequest],
  );
  const hasLinkedAttachments = Boolean(
    mappedInitialValues.attachments?.some((attachment) => attachment.linkUrl),
  );
  const [preparedInitialValues, setPreparedInitialValues] = React.useState<{
    key: string;
    values: ITicketCreatePageProps["initialValues"];
  }>();

  React.useEffect(() => {
    let disposed = false;

    async function prepareLinkedAttachments(): Promise<void> {
      if (!hasLinkedAttachments) return;

      try {
        const processedAttachments = await Promise.all(
          (mappedInitialValues.attachments || []).map(async (attachment) => {
            if (attachment.linkUrl) {
              try {
                const response = await fetch(attachment.linkUrl);
                if (response.ok) {
                  const blob = await response.blob();
                  const file = new File([blob], attachment.name, { type: blob.type });
                  return { ...attachment, file, linkUrl: undefined, size: file.size };
                }
              } catch (error) {
                console.warn("Failed to fetch attachment blob", error);
              }
            }
            return attachment;
          }),
        );

        if (!disposed) {
          setPreparedInitialValues({
            key: initializationKey,
            values: { ...mappedInitialValues, attachments: processedAttachments },
          });
        }
      } catch (error) {
        console.warn("Failed to prepare Intake attachments", error);
        if (!disposed) {
          setPreparedInitialValues({ key: initializationKey, values: mappedInitialValues });
        }
      }
    }

    void prepareLinkedAttachments();
    return () => { disposed = true; };
  }, [hasLinkedAttachments, initializationKey, mappedInitialValues]);

  if (hasLinkedAttachments && preparedInitialValues?.key !== initializationKey) {
    return <div>Đang tải dữ liệu đính kèm...</div>;
  }

  const initialValues = hasLinkedAttachments
    ? preparedInitialValues?.values || mappedInitialValues
    : mappedInitialValues;

  return (
    <TicketCreatePage
      key={initializationKey}
      {...props}
      initialValues={initialValues}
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
