import { ITicketRoutingContext, ITeamRoutingResult } from '../../domain/models/RoutingContext';
import { RoutingService } from '../../services/RoutingService';
import { MockTeamScopeRepository } from '../../repositories/MockTeamScopeRepository';
import { ISupportTeamRepository } from '../../repositories/ISupportTeamRepository';

export class RoutingSimulatorViewModel {
  public context: ITicketRoutingContext = {};
  public result: ITeamRoutingResult | null = null;
  public isLoading: boolean = false;
  public errorMessage: string | undefined = undefined;

  private routingService: RoutingService;

  constructor(routingService?: RoutingService) {
    if (routingService) {
      this.routingService = routingService;
    } else {
      const mockScopeRepo = new MockTeamScopeRepository();
      const mockTeamRepo: ISupportTeamRepository = {
        getAllTeams: async () => [],
        getTeamById: async () => null,
        getTeamByCode: async () => null,
        addTeam: async (t: any) => t,
        updateTeam: async (id: string, u: any) => u,
        getTeamMembers: async () => [],
        updateTeamMembers: async (_teamId: string, members: any[]) => members,
        getAllMembers: async () => [],
      };
      this.routingService = new RoutingService(mockScopeRepo, mockTeamRepo);
    }
  }

  public setContext(patch: Partial<ITicketRoutingContext>): void {
    this.context = { ...this.context, ...patch };
  }

  public resetContext(): void {
    this.context = {};
    this.result = null;
    this.errorMessage = undefined;
  }

  public async runSimulation(): Promise<ITeamRoutingResult | null> {
    this.isLoading = true;
    this.errorMessage = undefined;
    try {
      this.result = await this.routingService.suggestTeamForTicket(this.context);
      return this.result;
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.result = null;
      return null;
    } finally {
      this.isLoading = false;
    }
  }
}
