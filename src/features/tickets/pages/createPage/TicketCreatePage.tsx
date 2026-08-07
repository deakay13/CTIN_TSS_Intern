import * as React from "react";

import { InlineAlert } from "@core/ui/InlineAlert";
import { PageLayout } from "@core/ui/page/PageLayout";
import { useToast } from "@core/ui/Toast";

import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import {
  TicketForm,
  type ITicketCustomerOption,
  type ITicketDeviceOption,
  type ITicketFormValues,
  type ITicketPriorityOption,
  type ITicketSeverityOption,
  type ITicketSupportProjectOption,
  type ITicketTypeOption,
} from "../../components/TicketForm/TicketForm";
import type { ITicket } from "../../models/ITicket";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

export interface ITicketCreationDataSource { createTicket(values: ITicketFormValues): Promise<ITicket>; }

export interface ITicketCreatePageProps {
  dataSource: ITicketCreationDataSource;
  catalogAdapter?: TicketCatalogAdapter;
  initialValues: ITicketFormValues;
  supportProjects?: readonly ITicketSupportProjectOption[];
  supportCustomers?: readonly ITicketCustomerOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  onCreated(ticket: ITicket): void;
}

/** Route-level submit presentation. Persistence remains behind the injected TKT data source. */
export const TicketCreatePage: React.FC<ITicketCreatePageProps> = ({
  dataSource,
  catalogAdapter,
  initialValues,
  supportProjects,
  supportCustomers,
  supportDevices,
  severityOptions,
  priorityOptions,
  ticketTypeOptions,
  onCreated,
}) => {
  const toast = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const submitLockRef = React.useRef(false);
  const [error, setError] = React.useState<string>();

  const submit = async (values: ITicketFormValues): Promise<void> => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setError(undefined);
    try {
      const ticket = await dataSource.createTicket(values);
      const code = ticket.ticketNumber || `#${ticket.id}`;
      toast.success(`Tạo phiếu yêu cầu thành công (Mã phiếu: ${code}).`);
      onCreated(ticket);
    } catch (submissionError) {
      const message = toTicketUserMessage(submissionError, "Không thể tạo phiếu yêu cầu.");
      setError(message);
      toast.error(message);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    if (window.confirm("Bạn có thay đổi chưa được lưu. Bạn có chắc muốn rời khỏi trang tạo phiếu?")) {
      window.history.back();
    }
  };

  const imageAttachments = React.useMemo(() => {
    return (initialValues.attachments || []).filter(
      (a) => a.linkUrl && /\.(jpeg|jpg|gif|png)$/i.test(a.linkUrl)
    );
  }, [initialValues.attachments]);

  return (
    <PageLayout title="Tạo phiếu yêu cầu" description="Ghi nhận yêu cầu HTKT mới để Đội vận hành phân loại.">
      <InlineAlert type="error" message={error} />
      
      {imageAttachments.length > 0 && (
        <div style={{ marginBottom: "20px", padding: "16px", backgroundColor: "#f3f2f1", borderRadius: "4px" }}>
          <h4 style={{ margin: "0 0 12px 0", fontSize: "14px" }}>Hình ảnh đính kèm từ Intake</h4>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            {imageAttachments.map((img) => (
              <img
                key={img.id}
                src={img.linkUrl}
                alt={img.name}
                style={{
                  maxWidth: "200px",
                  maxHeight: "150px",
                  objectFit: "contain",
                  border: "1px solid #ccc",
                  borderRadius: "4px",
                  backgroundColor: "#fff",
                }}
              />
            ))}
          </div>
        </div>
      )}

      <TicketForm
        catalogAdapter={catalogAdapter}
        initialValues={initialValues}
        isSubmitting={isSubmitting}
        onSubmit={submit}
        onCancel={handleCancel}
        priorityOptions={priorityOptions}
        severityOptions={severityOptions}
        supportCustomers={supportCustomers}
        supportDevices={supportDevices}
        supportProjects={supportProjects}
        ticketTypeOptions={ticketTypeOptions}
      />
    </PageLayout>
  );
};

export default TicketCreatePage;
