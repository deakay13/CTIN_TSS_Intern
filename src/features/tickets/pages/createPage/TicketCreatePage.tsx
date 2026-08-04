import * as React from "react";

import { InlineAlert } from "@core/ui/InlineAlert";
import { PageLayout } from "@core/ui/page/PageLayout";
import { useToast } from "@core/ui/Toast";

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

export interface ITicketCreationDataSource { createTicket(values: ITicketFormValues): Promise<ITicket>; }

export interface ITicketCreatePageProps {
  dataSource: ITicketCreationDataSource;
  initialValues: ITicketFormValues;
  supportProjects: readonly ITicketSupportProjectOption[];
  supportCustomers?: readonly ITicketCustomerOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  onCreated(ticket: ITicket): void;
}

<<<<<<< HEAD:src/features/tickets/pages/intakePage/TicketIntakePage.tsx
/** Route-level submit presentation. Persistence remains behind the injected TKT data source. */
export const TicketIntakePage: React.FC<ITicketIntakePageProps> = ({
=======
export const TicketCreatePage: React.FC<ITicketCreatePageProps> = ({
>>>>>>> bac3e33e478563b7b73996dc3db1429450bc7df2:src/features/tickets/pages/createPage/TicketCreatePage.tsx
  dataSource,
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
  const [error, setError] = React.useState<string>();

  const submit = async (values: ITicketFormValues): Promise<void> => {
    setIsSubmitting(true);
    setError(undefined);
    try {
      const ticket = await dataSource.createTicket(values);
      toast.success("Đã tạo phiếu yêu cầu.");
      onCreated(ticket);
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : "Không thể tạo phiếu yêu cầu.";
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageLayout title="Tạo phiếu yêu cầu" description="Ghi nhận yêu cầu HTKT mới để đội vận hành phân loại.">
      <InlineAlert type="error" message={error} />
      <TicketForm
        initialValues={initialValues}
        isSubmitting={isSubmitting}
        onSubmit={submit}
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
