import * as React from "react";

import { InlineAlert } from "@core/ui/InlineAlert";
import { PageLayout } from "@core/ui/page/PageLayout";

import {
  TicketForm,
  type ITicketFormValues,
  type ITicketSupportProjectOption,
} from "../../components/TicketForm/TicketForm";
import type { ITicket } from "../../models/ITicket";

export interface ITicketCreationDataSource {
  createTicket(values: ITicketFormValues): Promise<ITicket>;
}

export interface ITicketIntakePageProps {
  dataSource: ITicketCreationDataSource;
  initialValues: ITicketFormValues;
  supportProjects: readonly ITicketSupportProjectOption[];
  onCreated(ticket: ITicket): void;
}

export const TicketIntakePage: React.FC<ITicketIntakePageProps> = ({
  dataSource,
  initialValues,
  supportProjects,
  onCreated,
}) => {
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string>();

  const submit = async (values: ITicketFormValues): Promise<void> => {
    setIsSubmitting(true);
    setError(undefined);
    try {
      const ticket = await dataSource.createTicket(values);
      onCreated(ticket);
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Không thể tạo yêu cầu hỗ trợ.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageLayout title="Tạo yêu cầu hỗ trợ" description="Ghi nhận yêu cầu HTKT mới để đội vận hành phân loại.">
      <InlineAlert type="error" message={error} />
      <TicketForm
        initialValues={initialValues}
        supportProjects={supportProjects}
        isSubmitting={isSubmitting}
        onSubmit={submit}
      />
    </PageLayout>
  );
};
