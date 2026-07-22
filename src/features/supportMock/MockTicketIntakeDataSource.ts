import type { ITicketCreationDataSource } from "@features/tickets/pages/intakePage/TicketIntakePage";
import type { ITicketFormValues } from "@features/tickets/components/TicketForm/TicketForm";
import TicketNumberService from "@features/tickets/services/TicketNumberService";
import type { ISupportProject } from "@features/supportCatalog";

import MockTicketDataSource from "./MockTicketDataSource";

export interface IMockTicketIntakeOptions {
  numberPrefix: string;
  supportProjects: readonly ISupportProject[];
}

export default class MockTicketIntakeDataSource implements ITicketCreationDataSource {
  public constructor(
    private readonly tickets: MockTicketDataSource,
    private readonly options: IMockTicketIntakeOptions,
  ) {}

  public async createTicket(values: ITicketFormValues) {
    if (values.supportProjectId === undefined) {
      throw new Error("Support project is required.");
    }

    const supportProject = this.options.supportProjects.find(
      (project) => project.id === values.supportProjectId && project.isActive,
    );
    if (!supportProject) throw new Error("Selected support project is unavailable.");

    const createdAt = new Date();
    const ticketNumber = await new TicketNumberService(this.tickets).allocate({
      prefix: this.options.numberPrefix,
      occurredAt: createdAt,
      initialSequence: 1,
    });
    return this.tickets.create({
      ticketNumber,
      source: values.source,
      status: "New",
      region: supportProject.owningRegion,
      summary: values.summary.trim(),
      requesterEmail: values.requesterEmail.trim().toLowerCase(),
      severity: values.severity,
      supportProjectId: supportProject.id,
      slaState: "OnTrack",
      slaElapsedPercent: 0,
    });
  }
}
