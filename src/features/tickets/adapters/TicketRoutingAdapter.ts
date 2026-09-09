import type {
  ITicketRoutingContext,
  ITicketRoutingGateway,
  ITicketRoutingRecommendation,
  ITicketRoutingTaxonomy,
} from "../contracts/ITicketDependencyGateways";

/** UI-facing routing adapter; business matching remains owned by ADM. */
export class TicketRoutingAdapter {
  public constructor(private readonly gateway: ITicketRoutingGateway) {}

  public suggestTeam(context: ITicketRoutingContext): Promise<ITicketRoutingRecommendation> {
    return this.gateway.suggestTeam(context);
  }

  public async loadAssignmentCandidates(context: ITicketRoutingContext) {
    if (!this.gateway.getAssignmentCandidates) return undefined;
    return this.gateway.getAssignmentCandidates(context);
  }

  public listActiveRoutingScopes() {
    return this.gateway.listActiveRoutingScopes();
  }

  public async loadRoutingTaxonomy(): Promise<ITicketRoutingTaxonomy | undefined> {
    if (!this.gateway.getRoutingTaxonomy) return undefined;
    return this.gateway.getRoutingTaxonomy();
  }
}
