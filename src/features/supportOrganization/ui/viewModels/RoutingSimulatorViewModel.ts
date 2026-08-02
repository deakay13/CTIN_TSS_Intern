import { ITicketRoutingContext, ITeamRoutingResult } from '../../domain/models/RoutingContext';
import { ITeamScope, ScopeType, SCOPE_TYPE_LABELS } from '../../domain/models/TeamScope';
import { RoutingService } from '../../services/RoutingService';
import { MockTeamScopeRepository } from '../../repositories/MockTeamScopeRepository';
import { ISupportTeamRepository } from '../../repositories/ISupportTeamRepository';

const NO_MATCH_PROJECT_KEY = 'ADM_SIMULATOR_NO_MATCH';

export type RoutingSimulationPresetKind = 'empty' | 'noMatch' | 'scope';

export interface IRoutingSimulationPreset {
  key: string;
  text: string;
  kind: RoutingSimulationPresetKind;
  context: ITicketRoutingContext;
}

const CONTEXT_KEY_BY_SCOPE_TYPE: Record<Exclude<ScopeType, 'Default'>, keyof ITicketRoutingContext> = {
  Project: 'projectKey',
  Customer: 'customerKey',
  Technology: 'technologyKey',
  Region: 'region',
  SLA: 'slaKey',
  Severity: 'severity',
};

export class RoutingSimulatorViewModel {
  public context: ITicketRoutingContext = {};
  public result: ITeamRoutingResult | null = null;
  public isLoading: boolean = false;
  public errorMessage: string | undefined = undefined;
  public presets: IRoutingSimulationPreset[] = this.createSystemPresets();
  public selectedPresetKey: string | undefined = undefined;
  public isPresetLoading: boolean = false;
  public presetErrorMessage: string | undefined = undefined;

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
        getActiveTeamsByMemberEmail: async () => [],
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
    this.selectedPresetKey = undefined;
  }

  public async loadPresets(): Promise<void> {
    this.presets = this.createSystemPresets();
    this.presetErrorMessage = undefined;
    this.isPresetLoading = true;

    try {
      const activeScopes = await this.routingService.getActiveTeamScopes();
      const scopePresets = activeScopes
        .filter(scope => scope.isActive)
        .map(scope => this.createScopePreset(scope))
        .filter((preset): preset is IRoutingSimulationPreset => preset !== null);

      this.presets = [...this.presets, ...scopePresets];
    } catch (_error) {
      this.presetErrorMessage = 'Không thể tải mẫu kiểm thử từ Routing Scope.';
    } finally {
      this.isPresetLoading = false;
    }
  }

  public applyPreset(key: string): void {
    const preset = this.presets.find(item => item.key === key);
    if (!preset) {
      return;
    }

    this.selectedPresetKey = preset.key;
    this.context = { ...preset.context };
    this.result = null;
    this.errorMessage = undefined;

    console.log(
      '[ROUTING_SIMULATOR_PRESET_APPLIED]',
      JSON.stringify(
        {
          selectedPresetKey: preset.key,
          presetLabel: preset.text,
          appliedContext: this.context,
          timestamp: new Date().toISOString(),
        },
        null,
        2
      )
    );
  }

  public async runSimulation(): Promise<ITeamRoutingResult | null> {
    this.isLoading = true;
    this.errorMessage = undefined;
    try {
      console.log(
        '[ROUTING_SIMULATOR_INPUT_CONTEXT]',
        JSON.stringify(
          {
            context: this.context,
            timestamp: new Date().toISOString(),
          },
          null,
          2
        )
      );

      this.result = await this.routingService.suggestTeamForTicket(this.context);

      console.log(
        '[ROUTING_SIMULATOR_RESULT]',
        JSON.stringify(
          {
            context: this.context,
            suggestedTeam: this.result.suggestedTeam,
            isConflict: this.result.isConflict,
            requiresManualDispatch: this.result.requiresManualDispatch,
            rankedTeams: this.result.rankedTeams,
            timestamp: new Date().toISOString(),
          },
          null,
          2
        )
      );

      return this.result;
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.result = null;
      console.error(
        '[ROUTING_SIMULATOR_ERROR]',
        JSON.stringify(
          {
            context: this.context,
            error: this.errorMessage,
            timestamp: new Date().toISOString(),
          },
          null,
          2
        )
      );
      return null;
    } finally {
      this.isLoading = false;
    }
  }

  private createSystemPresets(): IRoutingSimulationPreset[] {
    return [
      {
        key: 'preset-empty',
        text: 'Không nhập điều kiện',
        kind: 'empty',
        context: {},
      },
      {
        key: 'preset-no-match',
        text: 'Không khớp',
        kind: 'noMatch',
        context: { projectKey: NO_MATCH_PROJECT_KEY },
      },
    ];
  }

  private createScopePreset(scope: ITeamScope): IRoutingSimulationPreset | null {
    const context = this.mapScopeToContext(scope);
    if (!context) {
      return null;
    }

    const teamLabel = scope.teamName || scope.teamCode || (scope.teamId ? `Đội #${scope.teamId}` : '');
    const prefix = teamLabel ? `[${teamLabel}] · ` : '';

    return {
      key: `scope-${scope.id}`,
      text: `${prefix}${SCOPE_TYPE_LABELS[scope.scopeType]}: ${scope.scopeValueKey}`,
      kind: 'scope',
      context,
    };
  }

  private mapScopeToContext(scope: ITeamScope): ITicketRoutingContext | null {
    const scopeValueKey = scope.scopeValueKey?.trim();
    if (scope.scopeType === 'Default' || !scopeValueKey) {
      return null;
    }

    const contextKey = CONTEXT_KEY_BY_SCOPE_TYPE[scope.scopeType];
    return { [contextKey]: scopeValueKey } as ITicketRoutingContext;
  }
}
