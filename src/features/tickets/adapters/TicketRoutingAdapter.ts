import type {
  ITicketRoutingContext,
  ITicketRoutingGateway,
  ITicketRoutingRecommendation,
} from "../contracts/ITicketDependencyGateways";

/** UI-facing routing adapter; business matching remains owned by ADM. */
export class TicketRoutingAdapter {
  public constructor(private readonly gateway: ITicketRoutingGateway) {}

  public suggestTeam(context: ITicketRoutingContext): Promise<ITicketRoutingRecommendation> {
    return this.gateway.suggestTeam(context);
  }

  public listActiveRoutingScopes() {
    return this.gateway.listActiveRoutingScopes();
  }
}
