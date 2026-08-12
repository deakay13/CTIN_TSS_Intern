import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_SEVERITY_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { ITicketActor, ITicketQueryInput, ITicketQueryService, ITicketReadModel } from "@features/tickets/contracts/ITicketContracts";
import type {
  IFrmTicketSample,
  ITicketSampleQueryInput,
  ITicketSampleQueryPort,
} from "@features/dynamicForms";

/** Read-only bridge from the real TKT query service to FRM management screens. */
export default class SharePointFrmTicketSampleQueryAdapter implements ITicketSampleQueryPort {
  public constructor(
    private readonly tickets: ITicketQueryService,
    private readonly actor: ITicketActor,
    context: WebPartContext,
  ) {
    this.severities = new ListRepository(context, ENV_TSS_TARGET_SITE_URL);
  }

  private readonly severities: ListRepository;
  private severityCodesPromise: Promise<ReadonlyMap<number, string>> | undefined;

  public async listSamples(
    input?: ITicketSampleQueryInput,
  ): Promise<readonly IFrmTicketSample[]> {
    const query: ITicketQueryInput = {
      search: input?.search?.trim() || undefined,
      page: input?.page || 1,
      pageSize: Math.min(Math.max(input?.pageSize || 25, 1), 100),
    };
    const page = await this.tickets.getTeamQueue(this.actor, undefined, query);
    return Promise.all(page.items.map((ticket) => this.mapTicketSample(ticket)));
  }

  public async getSample(ticketId: number): Promise<IFrmTicketSample | undefined> {
    const ticket = await this.tickets.getDetail(ticketId, this.actor);
    return ticket ? this.mapTicketSample(ticket) : undefined;
  }

  private async mapTicketSample(ticket: ITicketReadModel): Promise<IFrmTicketSample> {
    const severityCodes = await this.getSeverityCodes();
    return mapTicketSample(ticket, severityCodes.get(ticket.severityId || 0));
  }

  private getSeverityCodes(): Promise<ReadonlyMap<number, string>> {
    if (!this.severityCodesPromise) {
      this.severityCodesPromise = this.loadSeverityCodes();
    }
    return this.severityCodesPromise;
  }

  private async loadSeverityCodes(): Promise<ReadonlyMap<number, string>> {
    const items = await this.severities.getAllItems<Record<string, unknown>>(ENV_TSS_SEVERITY_LIST_TITLE, {
      select: ["Id", "SeverityCode"],
      top: 100,
    });
    return new Map(
      items
        .map((item) => {
          const id = Number(item.Id ?? item.ID);
          const code = typeof item.SeverityCode === "string" ? item.SeverityCode.trim() : "";
          return Number.isFinite(id) && code ? [id, code] as const : undefined;
        })
        .filter((entry): entry is readonly [number, string] => Boolean(entry)),
    );
  }
}

const mapTicketSample = (ticket: ITicketReadModel, severityCode?: string): IFrmTicketSample => ({
  id: ticket.id,
  ticketCode: ticket.ticketCode,
  subject: ticket.subject,
  description: ticket.description,
  customerKey: ticket.customerSnapshot?.code,
  customerLabel: ticket.customerSnapshot?.name || ticket.customerSnapshot?.code,
  projectKey: ticket.projectSnapshot?.code,
  projectLabel: ticket.projectSnapshot?.name || ticket.projectSnapshot?.code,
  ticketTypeKey: ticket.ticketType,
  severityCode,
  statusKey: ticket.status,
  requesterName: ticket.requesterName,
  requesterEmail: ticket.requesterEmail,
  assigneeName: ticket.primaryAssigneeName,
  assigneeEmail: ticket.primaryAssigneeId,
  rootCause: ticket.rootCause,
  workaround: ticket.workaround,
  resolution: ticket.resolution,
});
