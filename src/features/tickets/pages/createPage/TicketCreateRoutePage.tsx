import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";

import { TicketCreatePage, type ITicketCreatePageProps } from "./TicketCreatePage";
import { mapIntakeToTicketForm } from "../../../intakeRequest/helpers/intakeToTicketMapper";

/** Owns navigation after a manually created ticket is persisted. */
export const TicketCreateRoutePage: React.FC<
  Omit<ITicketCreatePageProps, "onCreated"> & {
    onIntakeConverted?: (intakeId: number, ticketId: number) => Promise<void>;
    intakeLoader?: (intakeId: number) => Promise<import("../../../intakeRequest/models/IIntakeRequest").IIntakeRequest | undefined>;
  }
> = (props) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [intakeRequest, setIntakeRequest] = React.useState<import("../../../intakeRequest/models/IIntakeRequest").IIntakeRequest | undefined>(location.state?.intakeRequest);
  const [isFetchingIntake, setIsFetchingIntake] = React.useState<boolean>(false);
  const [fetchError, setFetchError] = React.useState<string>();

  // Fetch intake if intakeId is in URL but location.state is empty
  React.useEffect(() => {
    if (intakeRequest) return;
    const urlParams = new URLSearchParams(window.location.search);
    const idStr = urlParams.get("intakeId");
    if (idStr && props.intakeLoader) {
      const id = Number(idStr);
      if (!isNaN(id)) {
        setIsFetchingIntake(true);
        props.intakeLoader(id).then(item => {
          if (item) setIntakeRequest(item);
          else setFetchError("Không tìm thấy yêu cầu tiếp nhận này.");
        }).catch(err => {
          setFetchError(err.message || "Lỗi khi tải yêu cầu tiếp nhận.");
        }).finally(() => {
          setIsFetchingIntake(false);
        });
      }
    }
  }, [intakeRequest, props.intakeLoader]);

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

  if (isFetchingIntake) {
    return <div>Đang tải dữ liệu yêu cầu...</div>;
  }
  if (fetchError) {
    return <div style={{ padding: 20, color: "red" }}>{fetchError}</div>;
  }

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
