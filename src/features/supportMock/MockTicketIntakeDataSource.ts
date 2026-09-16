import type { ITicketCreationDataSource } from "@features/tickets/pages/createPage/TicketCreatePage";
import type { ITicketFormValues } from "@features/tickets/components/TicketForm/TicketForm";
import TicketNumberService from "@features/tickets/services/TicketNumberService";
import TicketCatalogValidationService from "@features/tickets/services/TicketCatalogValidationService";
import type { ISupportCatalogManagement } from "@features/supportCatalog";
import type { TicketSource } from "@features/supportCore";

import MockTicketDataSource from "./MockTicketDataSource";

export interface IMockTicketIntakeOptions {
  numberPrefix: string;
}

export default class MockTicketIntakeDataSource implements ITicketCreationDataSource {
  public constructor(
    private readonly tickets: MockTicketDataSource,
    catalog: ISupportCatalogManagement,
    private readonly options: IMockTicketIntakeOptions,
  ) {
    this.catalogValidation = new TicketCatalogValidationService(catalog);
  }

  private readonly catalogValidation: TicketCatalogValidationService;

  public async createTicket(values: ITicketFormValues) {
    if (values.supportProjectId === undefined) {
      throw new Error("Support project is required.");
    }

    const supportProject = await this.catalogValidation.getActiveProject(values.supportProjectId);

    const createdAt = new Date();
    const ticketNumber = await new TicketNumberService(this.tickets).allocate({
      prefix: this.options.numberPrefix,
      occurredAt: createdAt,
      initialSequence: 1,
    });
    return this.tickets.create({
      ticketNumber,
      source: values.source as TicketSource,
      status: "New",
      region: "All",
      summary: values.summary.trim(),
      requesterEmail: values.requesterEmail.trim().toLowerCase(),
      severity: values.severity,
      supportProjectId: supportProject.id,
      slaState: "OnTrack",
      slaElapsedPercent: 0,
    });
  }
}
