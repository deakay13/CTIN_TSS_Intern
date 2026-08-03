import type {
  ITicketRoutingContext,
  ITeamRoutingResult,
} from '../domain/models/RoutingContext';

export interface IRoutingSuggestionProvider {
  suggestTeamForTicket(
    context: ITicketRoutingContext
  ): Promise<ITeamRoutingResult>;
}
