import type { ITicketCreationDataSource } from "@features/tickets/pages/intakePage/TicketIntakePage";
import type { ITicketFormValues } from "@features/tickets/components/TicketForm/TicketForm";
import type { SupportRegion } from "@features/supportCore";

import MockTicketDataSource from "./MockTicketDataSource";

export interface IMockTicketIntakeOptions {
  numberPrefix: string;
  region: SupportRegion;
  supportProjectId: number;
}

export default class MockTicketIntakeDataSource implements ITicketCreationDataSource {
  public constructor(
    private readonly tickets: MockTicketDataSource,
    private readonly options: IMockTicketIntakeOptions,
  ) {}

  public async createTicket(values: ITicketFormValues) {
    const createdAt = new Date();
    const ticketNumber = [
      this.options.numberPrefix,
      createdAt.getUTCFullYear(),
      String(createdAt.getUTCMonth() + 1).padStart(2, "0"),
      String(createdAt.getTime()).slice(-6),
    ].join("-");
    return this.tickets.create({
      ticketNumber,
      source: values.source,
      status: "New",
      region: this.options.region,
      summary: values.summary.trim(),
      requesterEmail: values.requesterEmail.trim().toLowerCase(),
      severity: values.severity,
      supportProjectId: this.options.supportProjectId,
      slaState: "OnTrack",
      slaElapsedPercent: 0,
    });
  }
}
