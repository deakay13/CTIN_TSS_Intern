import type {
  ISlaAdministrationDataSource,
  ISlaPolicyAdministrationRepository,
  ISlaProjectMappingAdministrationRepository,
  ISlaRecalculationCatalog,
  ISlaRecipientContext,
  SlaWarningRecipientTarget,
  ISlaTicketAdministrationWorkspace,
  ITicketSlaAggregate,
} from "@features/supportSla";

/**
 * Pre-merge adapter for the ports owned by Ticket/ADM/MDM.
 *
 * Ticket state and recipients remain in the standalone mock datasource. The
 * recalculation catalog can already read SLA-owned SharePoint repositories, so
 * replacing this bridge after the owning modules merge is composition-only.
 */
export default class MockSlaTicketAdministrationWorkspace
implements ISlaTicketAdministrationWorkspace {
  public constructor(
    private readonly mockDataSource: ISlaAdministrationDataSource,
    private readonly policies?: ISlaPolicyAdministrationRepository,
    private readonly mappings?: ISlaProjectMappingAdministrationRepository,
  ) {}

  public async load(): Promise<ITicketSlaAggregate> {
    return (await this.mockDataSource.load()).ticketSla;
  }

  public async loadAll(): Promise<readonly ITicketSlaAggregate[]> {
    const snapshot = await this.mockDataSource.load();
    return snapshot.ticketSlas || [snapshot.ticketSla];
  }

  public save(aggregate: ITicketSlaAggregate): Promise<ITicketSlaAggregate> {
    return this.mockDataSource.saveTicketSla(aggregate);
  }

  public async getRecalculationCatalog():
  Promise<ISlaRecalculationCatalog> {
    if (!this.policies || !this.mappings) {
      return this.mockDataSource.getRecalculationCatalog();
    }
    const [policies, mappings] = await Promise.all([
      this.policies.getAll(),
      this.mappings.getAll(),
    ]);
    return { policies, mappings };
  }

  public getNotificationRecipients(
    ticketId: number,
    targets: readonly SlaWarningRecipientTarget[],
  ): Promise<ISlaRecipientContext> {
    return this.mockDataSource.getNotificationRecipients(ticketId, targets);
  }
}
