import * as React from "react";

import { ConfirmDialog } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { PageLayout } from "@core/ui/page/PageLayout";
import { useToast } from "@core/ui/Toast";

import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import {
  TicketForm,
  type ITicketCustomerOption,
  type ITicketDeviceOption,
  type ITicketFormValues,
  type ITicketPriorityOption,
  type ITicketSeverityOption,
  type ITicketScopeError,
  type ITicketSupportProjectOption,
  type ITicketTypeOption,
} from "../../components/TicketForm/TicketForm";
import type { ITicket } from "../../models/ITicket";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import type { ITicketCommandErrorContext } from "../../contracts/ITicketContracts";

export interface ITicketCreationDataSource { createTicket(values: ITicketFormValues): Promise<ITicket>; }

export interface ITicketCreatePageProps {
  dataSource: ITicketCreationDataSource;
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  initialValues: ITicketFormValues;
  supportProjects?: readonly ITicketSupportProjectOption[];
  supportCustomers?: readonly ITicketCustomerOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  onCreated(ticket: ITicket): void | Promise<void>;
  onCancel?(): void;
}

/** Route-level submit presentation. Persistence remains behind the injected TKT data source. */
export const TicketCreatePage: React.FC<ITicketCreatePageProps> = ({
  dataSource,
  catalogAdapter,
  routingAdapter,
  initialValues,
  supportProjects,
  supportCustomers,
  supportDevices,
  severityOptions,
  priorityOptions,
  ticketTypeOptions,
  onCreated,
  onCancel,
}) => {
  const toast = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const submitLockRef = React.useRef(false);
  const [error, setError] = React.useState<string>();
  const [scopeError, setScopeError] = React.useState<ITicketScopeError>();
  const [isCancelDialogOpen, setIsCancelDialogOpen] = React.useState(false);

  const submit = async (values: ITicketFormValues): Promise<void> => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setError(undefined);
    setScopeError(undefined);
    try {
      const ticket = await dataSource.createTicket(values);
      await onCreated(ticket);
      const code = ticket.ticketNumber || `#${ticket.id}`;
      if (ticket.creationWarning) {
        toast.warning(`Phiếu ${code} đã được tạo nhưng cần kiểm tra: ${ticket.creationWarning}`);
      } else {
        toast.success(`Tạo và phân loại phiếu yêu cầu thành công (Mã phiếu: ${code}).`);
      }
    } catch (submissionError) {
      const message = toTicketUserMessage(submissionError, "Không thể tạo phiếu yêu cầu.");
      setError(message);
      const context = submissionError && typeof submissionError === "object"
        ? (submissionError as { ticketContext?: ITicketCommandErrorContext }).ticketContext
        : undefined;
      setScopeError(context ? { message, context } : undefined);
      toast.error(message);
      // Always logged (not gated behind tssDebug) — this is the last catch
      // before the error is reduced to a generic user-facing message, so it
      // is the only place the real cause is still available for support.
      const code = submissionError && typeof submissionError === "object"
        ? (submissionError as { code?: unknown }).code
        : undefined;
      // eslint-disable-next-line no-console
      console.error("[TKT_CREATE_FAILED]", JSON.stringify({
        userMessage: message,
        rawMessage: submissionError instanceof Error ? submissionError.message : String(submissionError),
        name: submissionError instanceof Error ? submissionError.name : undefined,
        code,
        context,
        stack: submissionError instanceof Error ? submissionError.stack : undefined,
      }, null, 2));
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCancel = (): void => {
    if (!isSubmitting) setIsCancelDialogOpen(true);
  };

  const confirmCancel = (): void => {
    setIsCancelDialogOpen(false);
    if (onCancel) onCancel();
    else window.history.back();
  };

  return (
    <PageLayout title="Tạo phiếu yêu cầu" description="Ghi nhận và phân loại yêu cầu HTKT mới trước khi chuyển sang bước phân công.">
      <InlineAlert type="error" message={error} />
      


      <TicketForm
        catalogAdapter={catalogAdapter}
        routingAdapter={routingAdapter}
        initialValues={initialValues}
        isSubmitting={isSubmitting}
        onSubmit={submit}
        onCancel={handleCancel}
        priorityOptions={priorityOptions}
        severityOptions={severityOptions}
        supportCustomers={supportCustomers}
        scopeError={scopeError}
        supportDevices={supportDevices}
        supportProjects={supportProjects}
        ticketTypeOptions={ticketTypeOptions}
      />

      <ConfirmDialog
        open={isCancelDialogOpen}
        title="Hủy tạo phiếu yêu cầu?"
        subText="Các thông tin chưa được lưu sẽ bị mất. Bạn có chắc muốn rời khỏi trang tạo phiếu?"
        confirmLabel="Hủy tạo phiếu"
        cancelLabel="Tiếp tục chỉnh sửa"
        confirmDisabled={isSubmitting}
        cancelDisabled={isSubmitting}
        onCancel={() => setIsCancelDialogOpen(false)}
        onConfirm={confirmCancel}
      />
    </PageLayout>
  );
};

export default TicketCreatePage;
