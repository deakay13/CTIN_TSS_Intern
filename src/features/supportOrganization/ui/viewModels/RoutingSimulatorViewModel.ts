import { ITicketRoutingContext, ITeamRoutingResult } from '../../domain/models/RoutingContext';
import { ITeamScope, ScopeType, SCOPE_TYPE_LABELS } from '../../domain/models/TeamScope';
import { RoutingService } from '../../services/RoutingService';
import { MockTeamScopeRepository } from '../../repositories/MockTeamScopeRepository';
import { ISupportTeamRepository } from '../../repositories/ISupportTeamRepository';
import { PERMISSION_ACTION_CODES } from '../../../supportAccess/constants';
import type { IAdmActionAuthorizer } from '../../../supportAccess/services/AdmAccessService';
import type {
  ITeamScopeDomainOption,
  ITeamScopeReferenceOption,
  ITeamScopeSpecializationOption,
} from '../../domain/models/TeamScopeReference';
import type { TeamScopeReferenceService } from '../../services/TeamScopeReferenceService';
import {
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from '@features/supportCore';

const NO_MATCH_PROJECT_KEY = 'ADM_SIMULATOR_NO_MATCH';
export const MANUAL_ROUTING_PRESET_KEY = 'preset-manual';

export type RoutingSimulationMode = 'singleScope' | 'fullContext';
export type RoutingSimulationPresetKind = 'defaultFallback' | 'noMatch' | 'scope' | 'manual';
export type ManualRoutingScopeType = Exclude<ScopeType, 'Default'>;

export interface IRoutingSimulationPresetSummary {
  teamId: string;
  teamCode?: string;
  teamName?: string;
  scopeType: ScopeType;
  scopeValueKey: string;
  priority: number;
}

export interface IRoutingSimulationPreset {
  key: string;
  text: string;
  kind: RoutingSimulationPresetKind;
  context: ITicketRoutingContext;
  summary?: IRoutingSimulationPresetSummary;
}

const CONTEXT_KEY_BY_SCOPE_TYPE: Record<ManualRoutingScopeType, keyof ITicketRoutingContext> = {
  Project: 'projectKey',
  Customer: 'customerKey',
  Region: 'region',
  SLA: 'slaKey',
  Severity: 'severity',
  Technology: 'technologyKey',
  Specialization: 'specializationKey',
  Domain: 'domainKey',
  DomainRouting: 'domainKey',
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
  public simulationMode: RoutingSimulationMode = 'singleScope';
  public manualScopeType: ManualRoutingScopeType = 'Project';
  public manualScopeValue: string = '';
  public specializationOptions: ReadonlyArray<ITeamScopeReferenceOption> = [];
  public domainOptions: ReadonlyArray<ITeamScopeDomainOption> = [];
  public specializationTaxonomy: ReadonlyArray<ITeamScopeSpecializationOption> = [];
  public technologyOptions: ReadonlyArray<ITeamScopeReferenceOption> = [];
  public isReferenceLoading: boolean = false;
  public referenceErrorMessage: string | undefined = undefined;

  private routingService: RoutingService;

  constructor(
    routingService?: RoutingService,
    private readonly authorizer?: IAdmActionAuthorizer,
    private readonly referenceService?: TeamScopeReferenceService,
  ) {
    if (routingService) {
      this.routingService = routingService;
    } else {
      const mockScopeRepo = new MockTeamScopeRepository();
      const mockTeamRepo: ISupportTeamRepository = {
        getAllTeams: async () => [],
        getTeamById: async () => null,
        getTeamByCode: async () => null,
        addTeam: async (t: any) => t,
        updateTeam: async (_id: string, u: any) => u,
        getTeamMembers: async () => [],
        updateTeamMembers: async (_teamId: string, members: any[]) => members,
        getAllMembers: async () => [],
        getActiveTeamsByMemberEmail: async () => [],
      };
      this.routingService = new RoutingService(mockScopeRepo, mockTeamRepo);
    }
  }

  public get isManualSingleScope(): boolean {
    return this.selectedPresetKey === MANUAL_ROUTING_PRESET_KEY;
  }

  public get canRunSimulation(): boolean {
    if (this.simulationMode === 'fullContext') {
      return Boolean(
        this.context.region?.trim()
        && this.context.domainKey?.trim()
        && this.context.specializationKey?.trim(),
      );
    }

    if (!this.selectedPresetKey) {
      return false;
    }

    return !this.isManualSingleScope || Boolean(this.manualScopeValue.trim());
  }

  public beginSimulationSession(): void {
    this.simulationMode = 'singleScope';
    this.resetContext();
  }

  public setSimulationMode(mode: RoutingSimulationMode): void {
    if (this.simulationMode === mode) {
      return;
    }

    this.simulationMode = mode;
    this.clearSimulationResult();

    if (mode === 'singleScope') {
      this.resetContext();
    }
  }

  public setContext(patch: Partial<ITicketRoutingContext>): void {
    const nextContext = { ...this.context, ...patch };
    if (
      patch.domainKey !== undefined
      && patch.domainKey !== this.context.domainKey
      && patch.specializationKey === undefined
    ) {
      nextContext.specializationKey = undefined;
    }
    this.context = nextContext;
    this.clearSimulationResult();
  }

  public setManualScopeType(scopeType: ManualRoutingScopeType): void {
    this.manualScopeType = scopeType;
    this.manualScopeValue = '';
    this.context = {};
    this.selectedPresetKey = MANUAL_ROUTING_PRESET_KEY;
    this.clearSimulationResult();
  }

  public setManualScopeValue(value: string): void {
    this.manualScopeValue = value;
    this.context = this.createContextForManualScope(this.manualScopeType, value);
    this.selectedPresetKey = MANUAL_ROUTING_PRESET_KEY;
    this.clearSimulationResult();
  }

  public resetContext(): void {
    this.context = {};
    this.selectedPresetKey = undefined;
    this.manualScopeType = 'Project';
    this.manualScopeValue = '';
    this.clearSimulationResult();
  }

  public async loadPresets(): Promise<void> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE);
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
    } catch (error) {
      this.presetErrorMessage = isSupportDataAccessError(error)
        ? toSupportDataAccessMessage(error, 'Không thể tải mẫu kiểm tra từ phạm vi nhận Ticket.', 'Mô phỏng định tuyến')
        : 'Không thể tải mẫu kiểm tra từ phạm vi nhận Ticket.';
    } finally {
      this.isPresetLoading = false;
    }

    await this.loadReferenceOptions();
  }

  public getOptionsForManualScope(scopeType: ManualRoutingScopeType): ReadonlyArray<ITeamScopeReferenceOption> {
    if (scopeType === 'Domain') return this.domainOptions;
    if (scopeType === 'Specialization') return this.specializationOptions;
    if (scopeType === 'Technology') return this.technologyOptions;
    return [];
  }

  public async loadReferenceOptions(): Promise<void> {
    if (!this.referenceService) {
      return;
    }

    this.isReferenceLoading = true;
    this.referenceErrorMessage = undefined;
    try {
      const taxonomy = await this.referenceService.loadTaxonomy();
      this.domainOptions = taxonomy.domains;
      this.specializationTaxonomy = taxonomy.specializations;
      this.specializationOptions = taxonomy.specializations;
      this.technologyOptions = taxonomy.technologies;
    } catch (error) {
      this.specializationOptions = [];
      this.domainOptions = [];
      this.specializationTaxonomy = [];
      this.technologyOptions = [];
      this.referenceErrorMessage = isSupportDataAccessError(error)
        ? toSupportDataAccessMessage(error, 'Không thể tải danh mục Lĩnh vực/Chuyên môn/Công nghệ đang hoạt động.', 'Danh mục chuyên môn')
        : 'Không thể tải danh mục Lĩnh vực/Chuyên môn/Công nghệ đang hoạt động.';
    } finally {
      this.isReferenceLoading = false;
    }
  }

  public applyPreset(key: string): void {
    const preset = this.presets.find(item => item.key === key);
    if (!preset) {
      return;
    }

    this.selectedPresetKey = preset.key;
    this.context = { ...preset.context };
    this.manualScopeValue = '';
    this.clearSimulationResult();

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
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE);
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
      this.errorMessage = toSupportDataAccessMessage(err, 'Không thể mô phỏng định tuyến.', 'Mô phỏng định tuyến');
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

  private clearSimulationResult(): void {
    this.result = null;
    this.errorMessage = undefined;
  }

  private createSystemPresets(): IRoutingSimulationPreset[] {
    return [
      {
        key: 'preset-default-fallback',
        text: 'Kiểm tra quy tắc dự phòng',
        kind: 'defaultFallback',
        context: {},
      },
      {
        key: 'preset-no-match',
        text: 'Kiểm tra không có quy tắc cụ thể khớp',
        kind: 'noMatch',
        context: { projectKey: NO_MATCH_PROJECT_KEY },
      },
      {
        key: MANUAL_ROUTING_PRESET_KEY,
        text: 'Tự nhập quy tắc',
        kind: 'manual',
        context: {},
      },
    ];
  }

  private createScopePreset(scope: ITeamScope): IRoutingSimulationPreset | null {
    const scopeValueKey = scope.scopeValueKey?.trim();
    if (scope.scopeType === 'Default' || !scopeValueKey) {
      return null;
    }
    const scopeType: ManualRoutingScopeType = scope.scopeType;
    const context = this.createContextForManualScope(scopeType, scopeValueKey);

    const teamLabel = scope.teamName || scope.teamCode || (scope.teamId ? `Nhóm #${scope.teamId}` : '');
    const prefix = teamLabel ? `[${teamLabel}] · ` : '';

    return {
      key: `scope-${scope.id}`,
      text: `${prefix}${SCOPE_TYPE_LABELS[scopeType]}: ${scopeValueKey}`,
      kind: 'scope',
      context,
      summary: {
        teamId: scope.teamId,
        teamCode: scope.teamCode,
        teamName: scope.teamName,
        scopeType,
        scopeValueKey,
        priority: scope.priority,
      },
    };
  }

  private createContextForManualScope(
    scopeType: ManualRoutingScopeType,
    value: string
  ): ITicketRoutingContext {
    const scopeValueKey = value.trim();
    if (!scopeValueKey) {
      return {};
    }

    const contextKey = CONTEXT_KEY_BY_SCOPE_TYPE[scopeType];
    return { [contextKey]: scopeValueKey } as ITicketRoutingContext;
  }

}
