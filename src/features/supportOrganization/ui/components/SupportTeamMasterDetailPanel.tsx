import * as React from 'react';
import {
  SearchBox,
  ISearchBoxStyles,
  Dropdown,
  IDropdownOption,
  PrimaryButton,
  DefaultButton,
  TextField,
  MessageBar,
  MessageBarType,
  Spinner,
  SpinnerSize,
  ProgressIndicator,
  Stack,
  TagPicker,
  ITag,
  IBasePickerSuggestionsProps,
  Pivot,
  PivotItem,
  type IPivotStyles,
  CommandBar,
  ICommandBarItemProps,
  IconButton,
  Icon,
} from '@fluentui/react';
import { SupportTeamViewModel } from '../viewModels/SupportTeamViewModel';
import { TssEmployeeViewModel } from '../viewModels/TssEmployeeViewModel';
import { RoutingSimulatorViewModel } from '../viewModels/RoutingSimulatorViewModel';
import { TeamScopeListPanel } from './TeamScopeListPanel';
import { TeamRoutingCoveragePanel } from './TeamRoutingCoveragePanel';
import { RoutingSimulatorPanel } from './RoutingSimulatorPanel';
import { HrmSyncPanel } from './HrmSyncPanel';
import { ISupportTeam } from '../../domain/models';
import { TEAM_REGIONS, TeamRegion, formatTeamRegionText } from '../../constants';
import { AuditHistoryPanel, AuditHistoryViewModel } from '@core/ui/AuditHistoryPanel';
import { SearchableDropdown, SearchableOption } from '@core/ui/SearchableDropdown';
import { MembersPicker } from '@core/ui/fields';
import { IUserInfo } from '@core/models';
import { useToast } from '@core/ui/Toast';
import { useIsMobile } from '@core/hooks';
import type { WebPartContext } from '@microsoft/sp-webpart-base';
import { AuditService } from '../../../../core/audit/services/AuditService';
import { MockAuditRepository } from '../../../../core/audit/repositories/mock/MockAuditRepository';
import { SharePointAuditRepository } from '../../../../core/audit/repositories/sharepoint/SharePointAuditRepository';
import type { TeamScopeReferenceService } from '../../services/TeamScopeReferenceService';
import type { IEmployeeCapabilitySnapshot } from '../../domain/models/EmployeeCapability';
import type { ITeamScopeTaxonomySnapshot } from '../../domain/models/TeamScopeReference';
import type { ITeamMemberEligibilityFilter } from '../../domain/policies/TeamMemberEligibilityPolicy';

export interface ISupportTeamMasterDetailPanelProps {
  context?: WebPartContext;
  scopeReferenceService?: TeamScopeReferenceService;
  canManageRouting?: boolean;
  viewModel: SupportTeamViewModel;
  employeeViewModel?: TssEmployeeViewModel;
  permissionSets?: any[]; // using any[] to avoid importing PermissionSet if not already imported
}

const REGION_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả khu vực' },
  { key: TEAM_REGIONS.NORTH, text: 'Miền Bắc' },
  { key: TEAM_REGIONS.CENTRAL, text: 'Miền Trung' },
  { key: TEAM_REGIONS.SOUTH, text: 'Miền Nam' },
  { key: TEAM_REGIONS.ALL, text: 'Toàn quốc' },
];

const FORM_REGION_OPTIONS: IDropdownOption[] = [
  { key: TEAM_REGIONS.NORTH, text: 'Miền Bắc' },
  { key: TEAM_REGIONS.CENTRAL, text: 'Miền Trung' },
  { key: TEAM_REGIONS.SOUTH, text: 'Miền Nam' },
  { key: TEAM_REGIONS.ALL, text: 'Toàn quốc' },
];

const STATUS_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả trạng thái' },
  { key: 'Active', text: 'Hoạt động' },
  { key: 'Inactive', text: 'Ngừng hoạt động' },
];

const FORM_STATUS_OPTIONS: IDropdownOption[] = [
  { key: 'Active', text: 'Hoạt động' },
  { key: 'Inactive', text: 'Ngừng hoạt động' },
];

const EMPTY_TEAM_SCOPE_TAXONOMY: ITeamScopeTaxonomySnapshot = {
  domains: [],
  specializations: [],
  technologies: [],
};

interface ISupportTeamMemberFilter extends ITeamMemberEligibilityFilter {
  technologyKey?: string;
}

function getActiveSpecializations(
  employee: { id: string; employeeId: string; displayName: string },
  snapshot: IEmployeeCapabilitySnapshot | undefined,
): string[] {
  if (!snapshot) return [];

  const employeeId = Number(employee.id);
  let capabilities = snapshot.capabilities.filter((capability) => capability.employeeId === employeeId);
  if (capabilities.length === 0) {
    const reference = snapshot.employees.find((item) =>
      item.id === employeeId
      || Boolean(item.employeeCode && item.employeeCode.toLocaleLowerCase() === employee.employeeId.toLocaleLowerCase())
      || item.title.toLocaleLowerCase() === employee.displayName.toLocaleLowerCase(),
    );
    if (reference) capabilities = snapshot.capabilities.filter((capability) => capability.employeeId === reference.id);
  }

  const now = Date.now();
  return Array.from(new Set(capabilities
    .filter((capability) => {
      if (!capability.isActive) return false;
      const from = Date.parse(capability.effectiveFrom);
      if (!Number.isNaN(from) && from > now) return false;
      if (capability.effectiveTo) {
        const to = Date.parse(capability.effectiveTo);
        if (!Number.isNaN(to) && to < now) return false;
      }
      return true;
    })
    .map((capability) => `${capability.specializationCode} · ${capability.specializationTitle}`)
    .filter(Boolean)));
}

const pickerSuggestionsProps: IBasePickerSuggestionsProps = {
  suggestionsHeaderText: 'Gợi ý nhân sự TSS',
  noResultsFoundText: 'Không tìm thấy nhân sự phù hợp',
};

const SEARCH_BOX_STYLES: ISearchBoxStyles = {
  root: {
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    height: '36px',
    backgroundColor: '#ffffff',
    boxShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        boxShadow: '0 2px 4px -1px rgba(0, 120, 212, 0.1)',
      },
      ':focus-within': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 3px rgba(0, 120, 212, 0.16)',
      },
      '::after': {
        display: 'none',
      },
    },
  },
  field: {
    fontSize: '13.5px',
    color: '#1e293b',
    selectors: {
      '::placeholder': {
        color: '#94a3b8',
        opacity: 1,
      },
    },
  },
  iconContainer: {
    color: '#0078d4',
    fontSize: '15px',
  },
  clearButton: {
    selectors: {
      '.ms-Button': {
        color: '#94a3b8',
      },
      '.ms-Button:hover': {
        color: '#e11d48',
        backgroundColor: '#ffe4e6',
        borderRadius: '4px',
      },
    },
  },
};

const DROPDOWN_STYLES = {
  root: {
    flex: 1,
  },
  title: {
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    height: '36px',
    lineHeight: '34px',
    backgroundColor: '#ffffff',
    fontSize: '13.5px',
    color: '#1e293b',
    boxShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        backgroundColor: '#f8fafc',
      },
      ':focus': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 3px rgba(0, 120, 212, 0.16)',
      },
    },
  },
  caretDownWrapper: {
    height: '34px',
    lineHeight: '34px',
    color: '#0078d4',
  },
  dropdownOptionText: {
    fontSize: '13.5px',
  },
};

const SIMULATOR_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '12px',
    width: '100%',
    backgroundColor: '#f0f7ff',
    borderColor: '#bae6fd',
    color: '#0284c7',
    fontWeight: 500 as const,
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        backgroundColor: '#e0f2fe',
        borderColor: '#7dd3fc',
        color: '#0369a1',
      },
    },
  },
  icon: {
    color: '#0284c7',
    fontSize: '14px',
  },
};

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '13px',
    whiteSpace: 'nowrap',
    minWidth: 'auto',
    padding: '0 16px',
    boxShadow: '0 2px 4px rgba(0, 120, 212, 0.2)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        boxShadow: '0 4px 8px rgba(0, 120, 212, 0.3)',
      },
      ':disabled': {
        backgroundColor: '#0078d4',
        borderColor: '#0078d4',
        color: '#ffffff',
        opacity: 0.85,
        boxShadow: 'none',
      },
    },
  },
};

const FORM_TEXT_FIELD_STYLES = {
  fieldGroup: {
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    minHeight: '36px',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#9ca3af',
      },
      ':focus-within': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 2px rgba(0, 120, 212, 0.15)',
      },
      '::after': {
        borderRadius: '6px',
        borderWidth: '2px',
      },
    },
  },
  field: {
    fontSize: '13px',
    color: '#1f2937',
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: '13px',
        fontWeight: '600' as const,
        color: '#374151',
      },
    },
  },
};

const FORM_DROPDOWN_STYLES = {
  root: {
    width: '100%',
  },
  title: {
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    height: '36px',
    lineHeight: '34px',
    backgroundColor: '#ffffff',
    fontSize: '13px',
    color: '#374151',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        backgroundColor: '#f8fafc',
      },
      ':focus': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 2px rgba(0, 120, 212, 0.15)',
      },
    },
  },
  caretDownWrapper: {
    height: '34px',
    lineHeight: '34px',
    color: '#6b7280',
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: '13px',
        fontWeight: '600' as const,
        color: '#374151',
      },
    },
  },
  dropdownOptionText: {
    fontSize: '13px',
  },
};

const CANCEL_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '13px',
    borderColor: '#d1d5db',
    color: '#374151',
    fontWeight: 500 as const,
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        backgroundColor: '#f3f4f6',
        borderColor: '#9ca3af',
        color: '#111827',
      },
    },
  },
};

const DANGER_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '13px',
    borderColor: '#fca5a5',
    color: '#dc2626',
    fontWeight: 500 as const,
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        backgroundColor: '#fef2f2',
        borderColor: '#ef4444',
        color: '#b91c1c',
      },
      ':disabled': {
        backgroundColor: '#fef2f2',
        borderColor: '#fca5a5',
        color: '#dc2626',
        opacity: 0.7,
      },
    },
  },
};

const PANEL_PIVOT_STYLES: Partial<IPivotStyles> = {
  root: {
    borderBottom: '1px solid #e2e8f0',
    width: '100%',
    boxSizing: 'border-box',
    display: 'flex',
    position: 'relative',
  },
  link: {
    height: '44px',
    lineHeight: '44px',
    marginBottom: '-1px',
    borderBottom: '3px solid transparent',
    boxSizing: 'border-box',
    selectors: {
      ':hover': {
        backgroundColor: '#f8fafc',
        color: '#0078d4',
      },
      ':before': {
        display: 'none',
      },
    },
  },
  linkIsSelected: {
    height: '44px',
    lineHeight: '44px',
    marginBottom: '-1px',
    borderBottom: '3px solid #0078d4 !important',
    color: '#0078d4',
    fontWeight: 600,
    boxSizing: 'border-box',
    selectors: {
      ':before': {
        display: 'none !important',
      },
      ':hover': {
        backgroundColor: '#f8fafc',
        color: '#0078d4',
      },
    },
  },
};

export const SupportTeamMasterDetailPanel: React.FC<ISupportTeamMasterDetailPanelProps> = ({
  context,
  scopeReferenceService,
  canManageRouting = false,
  viewModel,
  employeeViewModel,
  permissionSets,
}) => {
  const isMobile = useIsMobile();
  const [mobileView, setMobileView] = React.useState<'master' | 'detail'>('master');
  const [isInitialLoading, setIsInitialLoading] = React.useState<boolean>(true);
  const toast = useToast();
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);
  const [isSimulatorOpen, setIsSimulatorOpen] = React.useState<boolean>(false);
  const [isHrmSyncPanelOpen, setIsHrmSyncPanelOpen] = React.useState<boolean>(false);
  const [memberFilter, setMemberFilter] = React.useState<ISupportTeamMemberFilter>({});
  const [taxonomy, setTaxonomy] = React.useState<ITeamScopeTaxonomySnapshot>(EMPTY_TEAM_SCOPE_TAXONOMY);
  const [isTaxonomyLoading, setIsTaxonomyLoading] = React.useState<boolean>(false);
  const [taxonomyError, setTaxonomyError] = React.useState<string | undefined>(undefined);
  const [taxonomyReloadVersion, setTaxonomyReloadVersion] = React.useState<number>(0);

  const tssEmployeeVM = React.useMemo(
    () => employeeViewModel || new TssEmployeeViewModel(viewModel.service),
    [employeeViewModel, viewModel.service]
  );

  const simulatorViewModel = React.useMemo(
    () => new RoutingSimulatorViewModel(viewModel.routingService),
    [viewModel.routingService]
  );

  const auditRepo = React.useMemo(() => {
    return context ? new SharePointAuditRepository(context) : new MockAuditRepository();
  }, [context]);

  const auditVM = React.useMemo(() => {
    const auditService = new AuditService(auditRepo);
    return new AuditHistoryViewModel(auditService);
  }, [auditRepo]);

  React.useEffect(() => {
    setIsInitialLoading(true);
    void viewModel.loadData().finally(() => {
      setIsInitialLoading(false);
      forceUpdate();
    });
  }, [viewModel]);

  React.useEffect(() => {
    let isMounted = true;

    if (!scopeReferenceService) {
      setTaxonomy(EMPTY_TEAM_SCOPE_TAXONOMY);
      setTaxonomyError(undefined);
      setIsTaxonomyLoading(false);
      return () => {
        isMounted = false;
      };
    }

    setIsTaxonomyLoading(true);
    setTaxonomyError(undefined);
    void scopeReferenceService.loadTaxonomy()
      .then((snapshot) => {
        if (isMounted) setTaxonomy(snapshot);
      })
      .catch((error) => {
        if (isMounted) {
          setTaxonomyError(error instanceof Error ? error.message : String(error));
        }
      })
      .finally(() => {
        if (isMounted) setIsTaxonomyLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [scopeReferenceService, taxonomyReloadVersion]);

  React.useEffect(() => {
    setMemberFilter({});
  }, [viewModel.selectedTeamId, viewModel.isEditing]);

  const allEmployeeTags: ITag[] = React.useMemo(() => {
    return viewModel.availableEmployees.map((e) => ({
      key: e.employeeId,
      name: `${e.displayName} (${e.employeeId})`,
    }));
  }, [viewModel.availableEmployees]);

  const handleSelectTeam = async (teamId: string) => {
    await viewModel.selectTeam(teamId);
    setMobileView('detail');
    forceUpdate();
  };

  const handleCreateNew = () => {
    viewModel.createNewTeam();
    setMobileView('detail');
    forceUpdate();
  };

  const handleSearchChange = (_: unknown, newValue?: string) => {
    viewModel.setSearchQuery(newValue || '');
    forceUpdate();
  };

  const handleRegionFilterChange = (_: unknown, option?: IDropdownOption) => {
    if (option) {
      viewModel.setRegionFilter(String(option.key));
      forceUpdate();
    }
  };

  const handleStatusFilterChange = (_: unknown, option?: IDropdownOption) => {
    if (option) {
      viewModel.setStatusFilter(String(option.key));
      forceUpdate();
    }
  };

  const handleDeactivate = async (e: React.MouseEvent<any>, teamId: string) => {
    e.stopPropagation();
    const deactPromise = viewModel.deactivateTeam(teamId);
    forceUpdate();
    await deactPromise;
    if (viewModel.successMessage) {
      toast.success(viewModel.successMessage, { title: 'Thành công' });
    } else if (viewModel.errorMessage) {
      toast.error(viewModel.errorMessage, { title: 'Lỗi' });
    }
    forceUpdate();
  };

  const handleSave = async () => {
    const savePromise = viewModel.saveTeam();
    forceUpdate();
    const success = await savePromise;

    if (success && viewModel.successMessage) {
      toast.success(viewModel.successMessage, { title: 'Thành công' });
    }
    forceUpdate();
  };

  const handleCancel = async () => {
    if (viewModel.selectedTeamId) {
      await viewModel.selectTeam(viewModel.selectedTeamId);
    } else {
      await viewModel.selectTeam(null);
    }
    forceUpdate();
  };

  const onResolveEmployeeTags = (filterText: string, currentTags?: ITag[]): ITag[] => {
    if (!filterText) return [];
    const selectedKeys = new Set((currentTags || []).map((t) => t.key));
    return allEmployeeTags.filter(
      (tag) => !selectedKeys.has(tag.key) && tag.name.toLowerCase().includes(filterText.toLowerCase())
    );
  };

  const selectedDomain = taxonomy.domains.find((domain) => domain.id === memberFilter.domainId);
  const selectedSpecialization = taxonomy.specializations.find(
    (specialization) => specialization.id === memberFilter.specializationId
  );
  const selectedTechnology = taxonomy.technologies.find(
    (technology) => technology.key === memberFilter.technologyKey
  );

  const domainOptions: IDropdownOption[] = [
    { key: 'ALL', text: 'Tất cả lĩnh vực' },
    ...taxonomy.domains.map((domain) => ({ key: domain.id, text: `${domain.key} · ${domain.text}` })),
  ];

  const specializationOptions: IDropdownOption[] = [
    { key: 'ALL', text: 'Tất cả chuyên môn' },
    ...taxonomy.specializations
      .filter((specialization) => memberFilter.domainId === undefined || specialization.domainId === memberFilter.domainId)
      .map((specialization) => ({ key: specialization.id, text: `${specialization.key} · ${specialization.text}` })),
  ];

  const technologyOptions: IDropdownOption[] = [
    { key: 'ALL', text: 'Tất cả công nghệ' },
    ...taxonomy.technologies
      .filter((technology) => memberFilter.specializationId !== undefined && technology.specializationId === memberFilter.specializationId)
      .map((technology) => ({ key: technology.key, text: `${technology.key} · ${technology.text}` })),
  ];

  const handleMemberFilterChange = (patch: Partial<ISupportTeamMemberFilter>): void => {
    const next = { ...memberFilter, ...patch };

    if (Object.prototype.hasOwnProperty.call(patch, 'domainId')) {
      next.specializationId = undefined;
      next.technologyKey = undefined;
    }

    if (Object.prototype.hasOwnProperty.call(patch, 'specializationId')) {
      const specializationId = patch.specializationId;
      if (specializationId === undefined) {
        next.technologyKey = undefined;
      } else if (next.technologyKey) {
        const technology = taxonomy.technologies.find((item) => item.key === next.technologyKey);
        if (!technology || technology.specializationId !== specializationId) next.technologyKey = undefined;
      }
    }

    if (Object.prototype.hasOwnProperty.call(patch, 'technologyKey')) {
      const technology = patch.technologyKey
        ? taxonomy.technologies.find((item) => item.key === patch.technologyKey)
        : undefined;
      if (technology) {
        next.specializationId = technology.specializationId;
        const specialization = taxonomy.specializations.find((item) => item.id === technology.specializationId);
        next.domainId = specialization?.domainId;
      }
    }

    setMemberFilter(next);
  };

  const eligibleEmployees = React.useMemo(
    () => viewModel.getEligibleEmployees(memberFilter),
    [
      memberFilter.domainId,
      memberFilter.specializationId,
      memberFilter.technologyKey,
      viewModel.availableEmployees,
      viewModel.capabilitySnapshot,
      viewModel.formData.region,
    ]
  );

  const activeFilterLabels: string[] = [
    `Khu vực: ${formatTeamRegionText(viewModel.formData.region)}`,
    selectedDomain ? `Lĩnh vực: ${selectedDomain.text}` : undefined,
    selectedSpecialization ? `Chuyên môn: ${selectedSpecialization.text}` : undefined,
    selectedTechnology ? `Công nghệ: ${selectedTechnology.text}` : undefined,
  ].filter((item): item is string => Boolean(item));

  const leaderOptions: SearchableOption[] = eligibleEmployees.map((e) => {
    const specializations = getActiveSpecializations(e, viewModel.capabilitySnapshot);
    return {
      value: e.employeeId,
      label: `${e.displayName} (${e.employeeId})`,
      subtitle: [
        e.jobTitle || 'TSS',
        specializations.length > 0 ? `Chuyên môn: ${specializations.join(', ')}` : undefined,
      ].filter(Boolean).join(' · '),
      email: e.email,
    };
  });

  const memberSuggestions: IUserInfo[] = React.useMemo(() => {
    const leaderId = viewModel.formData.primaryLeaderId;
    const backupIds = new Set(viewModel.formData.backupIds || []);
    return eligibleEmployees
      .filter((e) => e.employeeId !== leaderId && !backupIds.has(e.employeeId))
      .map((e) => {
        const specializations = getActiveSpecializations(e, viewModel.capabilitySnapshot);
        return {
          id: e.employeeId,
          title: `${e.displayName} (${e.employeeId})${specializations.length > 0 ? ` · ${specializations.join(', ')}` : ''}`,
          displayName: e.displayName,
          email: e.email,
          loginName: e.upn || e.email || e.employeeId,
        };
      });
  }, [eligibleEmployees, viewModel.capabilitySnapshot, viewModel.formData.primaryLeaderId, viewModel.formData.backupIds]);

  const backupSuggestions: IUserInfo[] = React.useMemo(() => {
    const leaderId = viewModel.formData.primaryLeaderId;
    const memberIds = new Set(viewModel.formData.memberIds || []);
    return eligibleEmployees
      .filter((e) => e.employeeId !== leaderId && !memberIds.has(e.employeeId))
      .map((e) => {
        const specializations = getActiveSpecializations(e, viewModel.capabilitySnapshot);
        return {
          id: e.employeeId,
          title: `${e.displayName} (${e.employeeId})${specializations.length > 0 ? ` · ${specializations.join(', ')}` : ''}`,
          displayName: e.displayName,
          email: e.email,
          loginName: e.upn || e.email || e.employeeId,
        };
      });
  }, [eligibleEmployees, viewModel.capabilitySnapshot, viewModel.formData.primaryLeaderId, viewModel.formData.memberIds]);

  const selectedMembersInfo: IUserInfo[] = React.useMemo(() => {
    return (viewModel.formData.memberIds || []).map((id) => {
      const emp = viewModel.availableEmployees.find((e) => e.employeeId === id || e.id === id);
      const specializations = emp
        ? getActiveSpecializations(emp, viewModel.capabilitySnapshot)
        : [];
      return {
        id: emp ? emp.employeeId : id,
        title: emp
          ? `${emp.displayName} (${emp.employeeId})${specializations.length > 0 ? ` · ${specializations.join(', ')}` : ''}`
          : id,
        displayName: emp ? emp.displayName : id,
        email: emp ? emp.email : undefined,
        loginName: emp ? emp.upn || emp.email || emp.employeeId : id,
      };
    });
  }, [viewModel.capabilitySnapshot, viewModel.formData.memberIds, viewModel.availableEmployees]);

  const selectedBackupsInfo: IUserInfo[] = React.useMemo(() => {
    return (viewModel.formData.backupIds || []).map((id) => {
      const emp = viewModel.availableEmployees.find((e) => e.employeeId === id || e.id === id);
      const specializations = emp
        ? getActiveSpecializations(emp, viewModel.capabilitySnapshot)
        : [];
      return {
        id: emp ? emp.employeeId : id,
        title: emp
          ? `${emp.displayName} (${emp.employeeId})${specializations.length > 0 ? ` · ${specializations.join(', ')}` : ''}`
          : id,
        displayName: emp ? emp.displayName : id,
        email: emp ? emp.email : undefined,
        loginName: emp ? emp.upn || emp.email || emp.employeeId : id,
      };
    });
  }, [viewModel.capabilitySnapshot, viewModel.formData.backupIds, viewModel.availableEmployees]);

  return (
    <div
      className="support-team-container"
      style={{
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        gap: isMobile ? '12px' : '20px',
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        overflowX: 'hidden',
        minHeight: isMobile ? 'auto' : '600px',
      }}
    >
      <style>{`
        /* Custom Modern Scrollbar Standard (Scroll Dọc & Scroll Ngang) */
        .custom-scrollbar::-webkit-scrollbar,
        .custom-scrollbar *::-webkit-scrollbar {
          width: 5px !important;
          height: 5px !important;
        }
        .custom-scrollbar::-webkit-scrollbar-track,
        .custom-scrollbar *::-webkit-scrollbar-track {
          background: transparent !important;
          border-radius: 4px !important;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb,
        .custom-scrollbar *::-webkit-scrollbar-thumb {
          background: #cbd5e1 !important;
          border-radius: 4px !important;
          transition: background 0.2s ease !important;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover,
        .custom-scrollbar *::-webkit-scrollbar-thumb:hover {
          background: #0078d4 !important;
        }
        .custom-scrollbar,
        .custom-scrollbar * {
          scrollbar-width: thin !important;
          scrollbar-color: #cbd5e1 transparent !important;
        }

        @keyframes fadeInUpStagger {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes detailFadeIn {
          from {
            opacity: 0.5;
            transform: scale(0.995);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
        .support-team-card-item {
          transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1),
                      box-shadow 0.18s cubic-bezier(0.16, 1, 0.3, 1),
                      border-color 0.18s ease,
                      background-color 0.18s ease !important;
          animation: fadeInUpStagger 0.22s cubic-bezier(0.16, 1, 0.3, 1) backwards;
        }
        .support-team-card-item:hover {
          transform: translateY(-2px) !important;
          box-shadow: 0 4px 12px rgba(0, 120, 212, 0.15) !important;
          border-color: #0078d4 !important;
        }
        .support-team-card-item:active {
          transform: scale(0.985) !important;
        }
        .support-team-detail-content {
          animation: detailFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
          max-width: 100% !important;
          overflow-x: hidden !important;
          box-sizing: border-box !important;
        }
        .ms-BasePicker-text {
          border-radius: 6px !important;
          border: 1px solid #d1d5db !important;
          min-height: 36px !important;
          padding: 2px 8px !important;
          transition: all 0.15s ease-in-out !important;
        }
        .ms-BasePicker-text:hover {
          border-color: #9ca3af !important;
        }
        .ms-BasePicker-text.is-focused,
        .ms-BasePicker-text:focus-within {
          border-color: #0078d4 !important;
          box-shadow: 0 0 0 2px rgba(0, 120, 212, 0.15) !important;
        }
        .ms-BasePicker-text::after {
          border-radius: 6px !important;
        }
        .ms-TagItem {
          border-radius: 12px !important;
          background-color: #eff6fc !important;
          color: #0078d4 !important;
          font-weight: 500 !important;
          height: 26px !important;
          line-height: 24px !important;
        }
        .ms-TagItem-close {
          border-radius: 50% !important;
        }
        .ms-TextField-fieldGroup.is-disabled,
        .ms-Dropdown-title.is-disabled {
          border-radius: 6px !important;
          background-color: #f8fafc !important;
          border: 1px solid #e2e8f0 !important;
        }
        .ms-TextField-field.is-disabled {
          color: '#4b5563' !important;
        }
        .ms-Pivot {
          border-bottom: 1px solid #e2e8f0 !important;
          position: relative;
        }
        .ms-Pivot-link {
          margin-bottom: 0 !important;
        }
        .ms-Pivot-link.is-selected::before {
          bottom: -1px !important;
          height: 2px !important;
          z-index: 2 !important;
        }
        .support-team-member-filter-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
          width: 100%;
        }
        .support-team-member-filter-grid .ms-Dropdown-title {
          min-height: 44px !important;
          line-height: 42px !important;
        }
        @media (min-width: 769px) and (max-width: 1024px) {
          .support-team-member-filter-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 768px) {
          .support-team-member-filter-grid {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 768px) {
          .support-team-container {
            flex-direction: column !important;
          }
          .support-team-master {
            width: 100% !important;
          }
          .support-team-detail {
            width: 100% !important;
          }
        }
        @media (min-width: 769px) and (max-width: 1024px) {
          .support-team-master {
            flex: 4 !important;
            width: auto !important;
          }
          .support-team-detail {
            flex: 6 !important;
            width: auto !important;
          }
        }
        @media (min-width: 1025px) and (max-width: 1366px) {
          .support-team-master {
            width: 390px !important;
            flex-shrink: 0 !important;
          }
          .support-team-detail {
            flex: 1 !important;
          }
        }
        @media (min-width: 1367px) and (max-width: 1600px) {
          .support-team-master {
            width: 430px !important;
            flex-shrink: 0 !important;
          }
          .support-team-detail {
            flex: 1 !important;
          }
        }
        @media (min-width: 1601px) {
          .support-team-master {
            width: 470px !important;
            flex-shrink: 0 !important;
          }
          .support-team-detail {
            flex: 1 !important;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .support-team-card-item,
          .support-team-detail-content {
            animation: none !important;
            transition: none !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* LEFT MASTER LIST */}
      <div
        className="support-team-master"
        style={{
          display: isMobile && mobileView === 'detail' ? 'none' : 'flex',
          flexDirection: 'column',
          gap: '12px',
          padding: isMobile ? '12px 10px' : '16px',
          border: '1px solid #e5e7eb',
          borderRadius: '8px',
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: '100%',
          overflowX: 'hidden',
        }}
      >
        <Stack
          horizontal={!isMobile}
          horizontalAlign="space-between"
          verticalAlign={isMobile ? 'stretch' : 'center'}
          tokens={{ childrenGap: 8 }}
          style={{ width: '100%' }}
        >
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#1f2937' }}>
            Nhóm Hỗ trợ ({viewModel.filteredTeams.length})
          </h3>
          {!isMobile && <PrimaryButton
            text="Tạo nhóm mới"
            iconProps={{ iconName: 'Add' }}
            onClick={handleCreateNew}
            styles={{
              ...PRIMARY_BUTTON_STYLES,
              root: {
                ...PRIMARY_BUTTON_STYLES.root,
                width: isMobile ? '100%' : 'auto',
              },
            }}
          />}
        </Stack>

        <SearchBox
          placeholder="Tìm nhóm hỗ trợ..."
          value={viewModel.searchQuery}
          onChange={handleSearchChange}
          styles={SEARCH_BOX_STYLES}
        />

        <Stack horizontal={!isMobile} tokens={{ childrenGap: 8 }} style={{ width: '100%' }}>
          <Dropdown
            selectedKey={viewModel.regionFilter}
            options={REGION_OPTIONS}
            onChange={handleRegionFilterChange}
            styles={DROPDOWN_STYLES}
          />
          <Dropdown
            selectedKey={viewModel.statusFilter}
            options={STATUS_OPTIONS}
            onChange={handleStatusFilterChange}
            styles={DROPDOWN_STYLES}
          />
        </Stack>

        <DefaultButton
          text="Mô phỏng Gợi ý Team"
          iconProps={{ iconName: 'LightningBolt' }}
          onClick={() => setIsSimulatorOpen(true)}
          styles={SIMULATOR_BUTTON_STYLES}
        />

        {isInitialLoading || viewModel.isLoading ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '200px' }}>
            <Spinner label="Đang tải danh sách nhóm..." size={SpinnerSize.large} />
          </div>
        ) : (
          <div
            className="custom-scrollbar"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              overflowY: 'auto',
              overflowX: 'hidden',
              maxHeight: '520px',
              padding: '4px 6px 4px 2px',
            }}
          >
            {viewModel.filteredTeams.length === 0 ? (
              <div style={{ color: '#605e5c', padding: '16px', textAlign: 'center', fontSize: '13px' }}>
                Không tìm thấy nhóm hỗ trợ nào.
              </div>
            ) : (
              viewModel.filteredTeams.map((team: ISupportTeam, index: number) => {
                const isSelected = team.id === viewModel.selectedTeamId;

                return (
                  <div
                    key={team.id}
                    className="support-team-card-item"
                    onClick={() => handleSelectTeam(team.id)}
                    style={{
                      padding: '12px',
                      borderRadius: '6px',
                      border: isSelected ? '2px solid #0078d4' : '1px solid #e1dfdd',
                      backgroundColor: isSelected ? '#eff6fc' : '#ffffff',
                      cursor: 'pointer',
                      boxShadow: isSelected ? '0 2px 4px rgba(0,120,212,0.08)' : 'none',
                      animationDelay: `${index * 35}ms`,
                    }}
                  >
                    <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                      <span style={{ fontWeight: 600, color: '#323130', fontSize: '14px' }}>
                        {team.teamName}
                      </span>
                      <span
                        style={{
                          fontSize: '11px',
                          padding: '2px 8px',
                          borderRadius: '12px',
                          backgroundColor: team.status === 'Active' ? '#e6f4ea' : '#fce8e6',
                          color: team.status === 'Active' ? '#137333' : '#c5221f',
                          fontWeight: 600,
                        }}
                      >
                        {team.status === 'Active' ? 'Hoạt động' : 'Ngừng hoạt động'}
                      </span>
                    </Stack>

                    {(() => {
                      const leaderMember = viewModel.allMembers.find(m => m.teamId === team.id && m.roleInTeam === 'PrimaryLeader');
                      const leaderEmp = leaderMember ? viewModel.availableEmployees.find(e => e.employeeId === leaderMember.employeeId || e.id === leaderMember.employeeId) : null;
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '12px', color: '#605e5c' }}>
                            {leaderEmp && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#323130' }}>
                                <Icon iconName="ContactInfo" style={{ fontSize: '12px', color: '#0078d4' }} />
                                <span style={{ fontWeight: 500 }}>{leaderEmp.displayName}</span>
                              </div>
                            )}
                            {leaderEmp && <span style={{ color: '#c8c6c4' }}>•</span>}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                               <Icon iconName="Tag" style={{ fontSize: '12px', color: '#8b5cf6' }} />
                               <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{team.teamCode}</span>
                            </div>
                            <span style={{ color: '#c8c6c4' }}>•</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                               <Icon iconName="POI" style={{ fontSize: '12px', color: '#10b981' }} />
                               <span>{formatTeamRegionText(team.region)}</span>
                            </div>
                          </div>
                          
                          {team.description && (
                            <div style={{ fontSize: '11px', color: '#8a8886', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {team.description}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* RIGHT DETAIL PANEL */}
      <div
        className="support-team-detail"
        style={{
          display: isMobile && mobileView === 'master' ? 'none' : 'block',
          padding: '20px',
          border: '1px solid #e5e7eb',
          borderRadius: '8px',
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        }}
      >
        {isMobile && (
          <div style={{ marginBottom: '12px' }}>
            <DefaultButton
              text="Quay lại danh sách nhóm"
              iconProps={{ iconName: 'Back' }}
              onClick={() => setMobileView('master')}
              styles={{ root: { minHeight: '44px', borderRadius: '6px', fontSize: '13px' } }}
            />
          </div>
        )}
        {!viewModel.selectedTeam && !viewModel.isEditing ? (
          <Stack
            verticalAlign="center"
            horizontalAlign="center"
            tokens={{ childrenGap: 16 }}
            style={{
              padding: '60px 20px',
              textAlign: 'center',
              backgroundColor: '#f8fafc',
              borderRadius: '8px',
              border: '1px dashed #cbd5e1',
              margin: '20px 0',
            }}
          >
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                backgroundColor: '#eff6fc',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto',
              }}
            >
              <Icon iconName="Group" style={{ fontSize: '32px', color: '#0078d4' }} />
            </div>
            <Stack tokens={{ childrenGap: 6 }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>
                Chưa chọn Nhóm Hỗ trợ
              </h3>
              <p style={{ margin: 0, fontSize: '13px', color: '#6b7280', maxWidth: '420px' }}>
                Vui lòng chọn 1 nhóm từ danh sách bên trái để xem thông tin chi tiết, thành viên và phạm vi nhận Ticket, hoặc khởi tạo nhóm mới.
              </p>
            </Stack>
          </Stack>
        ) : (
          <Stack
            key={viewModel.selectedTeamId || (viewModel.isEditing ? 'new' : 'empty')}
            className="support-team-detail-content"
            tokens={{ childrenGap: 16 }}
          >
            <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
              <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
                  {viewModel.selectedTeamId
                    ? viewModel.isEditing
                      ? `Chỉnh sửa: ${viewModel.selectedTeam?.teamName}`
                      : viewModel.selectedTeam?.teamName
                    : 'Tạo Nhóm Hỗ trợ Mới'}
                </h2>
                <IconButton
                  iconProps={{ iconName: 'History' }}
                  title="Xem lịch sử thay đổi"
                  ariaLabel="Xem lịch sử thay đổi"
                  disabled={!viewModel.selectedTeamId || !viewModel.selectedTeam}
                  onClick={async () => {
                    if (viewModel.selectedTeamId && viewModel.selectedTeam) {
                      const openPromise = auditVM.open(
                        'TSS_SupportTeams',
                        Number(viewModel.selectedTeamId),
                        viewModel.selectedTeam.teamName
                      );
                      forceUpdate();
                      await openPromise;
                      forceUpdate();
                    }
                  }}
                />
              </Stack>
              {viewModel.selectedTeamId && !viewModel.isEditing && (
                <Stack horizontal tokens={{ childrenGap: 8 }}>
                  {viewModel.selectedTeam?.status === 'Active' && (
                    <DefaultButton
                      text={viewModel.isSaving ? 'Đang xử lý...' : 'Vô hiệu hóa'}
                      disabled={viewModel.isSaving}
                      onClick={(e) => handleDeactivate(e, viewModel.selectedTeamId!)}
                      styles={DANGER_BUTTON_STYLES}
                      onRenderIcon={() =>
                        viewModel.isSaving ? (
                          <Spinner size={SpinnerSize.xSmall} styles={{ circle: { borderColor: '#dc2626 #dc2626 transparent transparent' }, root: { marginRight: 6 } }} />
                        ) : (
                          <Icon iconName="DeactivateAccount" style={{ marginRight: 6 }} />
                        )
                      }
                    />
                  )}
                  <PrimaryButton
                    text="Chỉnh sửa"
                    iconProps={{ iconName: 'Edit' }}
                    onClick={() => {
                      viewModel.isEditing = true;
                      forceUpdate();
                    }}
                    styles={PRIMARY_BUTTON_STYLES}
                  />
                </Stack>
              )}
            </Stack>

            {viewModel.isSaving && (
              <ProgressIndicator styles={{ root: { padding: 0, marginBottom: '8px' }, itemName: { display: 'none' } }} />
            )}
            {viewModel.errorMessage && (
              <MessageBar messageBarType={MessageBarType.error} onDismiss={() => { viewModel.errorMessage = undefined; forceUpdate(); }} styles={{ root: { marginBottom: '12px', borderRadius: '4px' } }}>
                {viewModel.errorMessage}
              </MessageBar>
            )}

            <div style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflow: 'hidden' }}>
              <Pivot aria-label="Support Team Details" styles={PANEL_PIVOT_STYLES}>
              <PivotItem headerText="Thông tin chung" itemIcon="Info">
                <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
                  <Stack horizontal tokens={{ childrenGap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <TextField
                        label="Mã Nhóm"
                        required
                        disabled={!viewModel.isEditing || !!viewModel.selectedTeamId}
                        value={viewModel.formData.teamCode}
                        errorMessage={viewModel.teamCodeError}
                        styles={FORM_TEXT_FIELD_STYLES}
                        onChange={(_, val) => {
                          viewModel.setFormData({ teamCode: val || '' });
                          forceUpdate();
                        }}
                      />
                    </div>
                    <div style={{ flex: 2 }}>
                      <TextField
                        label="Tên Nhóm Hỗ trợ"
                        required
                        disabled={!viewModel.isEditing}
                        value={viewModel.formData.teamName}
                        errorMessage={viewModel.teamNameError}
                        styles={FORM_TEXT_FIELD_STYLES}
                        onChange={(_, val) => {
                          viewModel.setFormData({ teamName: val || '' });
                          forceUpdate();
                        }}
                      />
                    </div>
                  </Stack>

                  <Stack horizontal tokens={{ childrenGap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <Dropdown
                        label="Khu vực"
                        required
                        disabled={!viewModel.isEditing}
                        selectedKey={viewModel.formData.region}
                        options={FORM_REGION_OPTIONS}
                        styles={FORM_DROPDOWN_STYLES}
                        onChange={(_, opt) => {
                          if (opt) {
                            viewModel.setFormData({ region: opt.key as TeamRegion });
                            forceUpdate();
                          }
                        }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <Dropdown
                        label="Trạng thái"
                        required
                        disabled={!viewModel.isEditing}
                        selectedKey={viewModel.formData.status}
                        options={FORM_STATUS_OPTIONS}
                        styles={FORM_DROPDOWN_STYLES}
                        onChange={(_, opt) => {
                          if (opt) {
                            viewModel.setFormData({ status: opt.key as 'Active' | 'Inactive' });
                            forceUpdate();
                          }
                        }}
                      />
                    </div>
                  </Stack>

                  <TextField
                    label="Mô tả"
                    multiline
                    rows={2}
                    disabled={!viewModel.isEditing}
                    value={viewModel.formData.description || ''}
                    styles={FORM_TEXT_FIELD_STYLES}
                    onChange={(_, val) => {
                      viewModel.setFormData({ description: val || '' });
                      forceUpdate();
                    }}
                  />

                  <SearchableDropdown
                    label="Trưởng nhóm chính"
                    required
                    disabled={!viewModel.isEditing}
                    placeholder="Tìm hoặc chọn nhân sự làm Trưởng nhóm..."
                    value={viewModel.formData.primaryLeaderId || null}
                    options={leaderOptions}
                    noOptionsText="Không tìm thấy nhân sự phù hợp"
                    error={viewModel.primaryLeaderError}
                    onChange={(val) => {
                      const newLeaderId = val || '';
                      const currentMembers = viewModel.formData.memberIds || [];
                      const currentBackups = viewModel.formData.backupIds || [];
                      const updatedMembers = currentMembers.filter((id) => id !== newLeaderId);
                      const updatedBackups = currentBackups.filter((id) => id !== newLeaderId);
                      viewModel.setFormData({
                        primaryLeaderId: newLeaderId,
                        memberIds: updatedMembers,
                        backupIds: updatedBackups,
                      });
                      forceUpdate();
                    }}
                  />
                </Stack>
              </PivotItem>

              <PivotItem headerText="Thành viên nhóm" itemIcon="People">
                <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
                  <div
                    style={{
                      border: '1px solid #dbeafe',
                      borderRadius: '8px',
                      backgroundColor: '#f8fbff',
                      padding: isMobile ? '12px' : '16px',
                    }}
                  >
                    <Stack tokens={{ childrenGap: 12 }}>
                      <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap>
                        <Stack tokens={{ childrenGap: 3 }}>
                          <span style={{ fontSize: '14px', fontWeight: 600, color: '#1e3a8a' }}>
                            Lọc nhân sự theo phạm vi nhóm
                          </span>
                          <span style={{ fontSize: '12px', color: '#475569' }}>
                            Chọn theo cây Lĩnh vực → Chuyên môn → Công nghệ để thu hẹp danh sách gợi ý.
                          </span>
                        </Stack>
                        <span
                          role="status"
                          aria-live="polite"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#0369a1', fontSize: '12px', fontWeight: 600 }}
                        >
                          {viewModel.isCapabilityLoading && <Spinner size={SpinnerSize.xSmall} />}
                          {viewModel.isCapabilityLoading ? 'Đang tải năng lực...' : `${eligibleEmployees.length} ứng viên phù hợp`}
                        </span>
                      </Stack>

                      <div className="support-team-member-filter-grid">
                        <Dropdown
                          label="Lĩnh vực"
                          placeholder={isTaxonomyLoading ? 'Đang tải danh mục...' : 'Chọn Lĩnh vực'}
                          selectedKey={memberFilter.domainId ?? 'ALL'}
                          options={domainOptions}
                          disabled={!viewModel.isEditing || isTaxonomyLoading || taxonomy.domains.length === 0}
                          styles={FORM_DROPDOWN_STYLES}
                          onChange={(_event, option) => {
                            const domainId = option?.key && option.key !== 'ALL' ? Number(option.key) : undefined;
                            handleMemberFilterChange({ domainId });
                          }}
                        />
                        <Dropdown
                          label="Chuyên môn"
                          placeholder="Chọn Chuyên môn"
                          selectedKey={memberFilter.specializationId ?? 'ALL'}
                          options={specializationOptions}
                          disabled={!viewModel.isEditing || isTaxonomyLoading || memberFilter.domainId === undefined}
                          styles={FORM_DROPDOWN_STYLES}
                          onChange={(_event, option) => {
                            const specializationId = option?.key && option.key !== 'ALL' ? Number(option.key) : undefined;
                            handleMemberFilterChange({ specializationId });
                          }}
                        />
                        <Dropdown
                          label="Công nghệ"
                          placeholder="Chọn Công nghệ"
                          selectedKey={memberFilter.technologyKey ?? 'ALL'}
                          options={technologyOptions}
                          disabled={!viewModel.isEditing || isTaxonomyLoading || memberFilter.specializationId === undefined}
                          styles={FORM_DROPDOWN_STYLES}
                          onChange={(_event, option) => {
                            const technologyKey = option?.key && option.key !== 'ALL' ? String(option.key) : undefined;
                            handleMemberFilterChange({ technologyKey });
                          }}
                        />
                      </div>

                      <div
                        aria-label="Phạm vi lọc đang áp dụng"
                        style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}
                      >
                        <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Đang lọc:</span>
                        {activeFilterLabels.map((item) => (
                          <span
                            key={item}
                            style={{
                              border: '1px solid #bfdbfe',
                              borderRadius: '999px',
                              backgroundColor: '#eff6ff',
                              color: '#1d4ed8',
                              padding: '4px 8px',
                              fontSize: '11px',
                              fontWeight: 600,
                            }}
                          >
                            {item}
                          </span>
                        ))}
                      </div>

                      {taxonomyError && (
                        <MessageBar messageBarType={MessageBarType.error}>
                          <Stack horizontal verticalAlign="center" horizontalAlign="space-between" wrap tokens={{ childrenGap: 8 }}>
                            <span>Không thể tải danh mục Lĩnh vực/Chuyên môn/Công nghệ: {taxonomyError}</span>
                            <DefaultButton
                              text="Thử lại"
                              onClick={() => setTaxonomyReloadVersion((version) => version + 1)}
                              disabled={isTaxonomyLoading}
                              styles={{ root: { minHeight: '44px' } }}
                            />
                          </Stack>
                        </MessageBar>
                      )}

                      {viewModel.capabilityErrorMessage && (
                        <MessageBar messageBarType={MessageBarType.warning}>
                          Chưa tải được ma trận năng lực nhân sự. Hệ thống chỉ cho phép chọn nhân sự khi đã xác định được năng lực phù hợp.
                        </MessageBar>
                      )}
                      {memberFilter.technologyKey && (
                        <MessageBar messageBarType={MessageBarType.info}>
                          Công nghệ đang thu hẹp theo Chuyên môn cha. Ma trận năng lực hiện chưa lưu Công nghệ riêng cho từng nhân viên nên hệ thống chưa coi đây là chứng nhận Công nghệ.
                        </MessageBar>
                      )}
                      {!viewModel.isCapabilityLoading
                        && viewModel.capabilitySnapshot
                        && eligibleEmployees.length === 0 && (
                          <MessageBar messageBarType={MessageBarType.warning}>
                            Không tìm thấy nhân sự đang hoạt động có Chuyên môn phù hợp với Khu vực đã chọn.
                          </MessageBar>
                        )}
                    </Stack>
                  </div>

                  <MembersPicker
                    label="Thành viên chính"
                    badgeVariant="primary"
                    disabled={!viewModel.isEditing}
                    members={selectedMembersInfo}
                    suggestions={memberSuggestions}
                    placeholder="Nhập tên hoặc mã nhân viên..."
                    onChange={(members) => {
                      const ids = members.map((m) => String(m.id));
                      const currentBackups = viewModel.formData.backupIds || [];
                      const updatedBackups = currentBackups.filter((id) => !ids.includes(id));
                      viewModel.setFormData({
                        memberIds: ids,
                        backupIds: updatedBackups,
                      });
                      forceUpdate();
                    }}
                  />

                  <MembersPicker
                    label="Thành viên dự phòng"
                    badgeVariant="backup"
                    disabled={!viewModel.isEditing}
                    members={selectedBackupsInfo}
                    suggestions={backupSuggestions}
                    placeholder="Nhập tên hoặc mã nhân viên..."
                    onChange={(members) => {
                      const ids = members.map((m) => String(m.id));
                      const currentMembers = viewModel.formData.memberIds || [];
                      const updatedMembers = currentMembers.filter((id) => !ids.includes(id));
                      viewModel.setFormData({
                        backupIds: ids,
                        memberIds: updatedMembers,
                      });
                      forceUpdate();
                    }}
                  />
                </Stack>
              </PivotItem>

              {viewModel.selectedTeam && (
                <PivotItem headerText="Phạm vi nhận Ticket" itemIcon="BranchMerge">
                  <Stack tokens={{ childrenGap: 12 }} style={{ paddingTop: '12px' }}>
                    <TeamRoutingCoveragePanel
                      coverage={viewModel.getEffectiveRoutingCoverage()}
                      isLoading={viewModel.isCapabilityLoading}
                      errorMessage={viewModel.capabilityErrorMessage}
                    />
                    <TeamScopeListPanel
                      context={context}
                      referenceService={scopeReferenceService}
                      teamId={viewModel.selectedTeam.id}
                      teamCode={viewModel.selectedTeam.teamCode}
                      scopes={viewModel.currentTeamScopes}
                      onAddScope={async (scope) => {
                        await viewModel.saveTeamScope(scope);
                        forceUpdate();
                      }}
                      onDeleteScope={async (scopeId) => {
                        await viewModel.deleteTeamScope(scopeId);
                        forceUpdate();
                      }}
                    />
                  </Stack>
                </PivotItem>
              )}
            </Pivot>
            </div>

            {viewModel.isEditing && (
              <Stack
                horizontal
                tokens={{ childrenGap: 12 }}
                style={{
                  paddingTop: '20px',
                  marginTop: '16px',
                  borderTop: '1px solid #e2e8f0',
                }}
                verticalAlign="center"
              >
                <PrimaryButton
                  text={viewModel.isSaving ? 'Đang lưu dữ liệu...' : 'Lưu thay đổi'}
                  onClick={handleSave}
                  disabled={viewModel.isSaving}
                  styles={PRIMARY_BUTTON_STYLES}
                  onRenderIcon={() =>
                    viewModel.isSaving ? (
                      <Spinner size={SpinnerSize.xSmall} styles={{ circle: { borderColor: '#ffffff #ffffff transparent transparent' }, root: { marginRight: 6 } }} />
                    ) : null
                  }
                />
                <DefaultButton
                  text="Hủy bỏ"
                  onClick={handleCancel}
                  disabled={viewModel.isSaving}
                  styles={CANCEL_BUTTON_STYLES}
                />
              </Stack>
            )}
          </Stack>
        )}
      </div>

      <RoutingSimulatorPanel
        isOpen={isSimulatorOpen}
        onDismiss={() => setIsSimulatorOpen(false)}
        viewModel={simulatorViewModel}
      />

      <HrmSyncPanel
        viewModel={tssEmployeeVM}
        isOpen={isHrmSyncPanelOpen}
        onClose={() => {
          setIsHrmSyncPanelOpen(false);
          void viewModel.loadData().then(() => forceUpdate());
        }}
      />

      <AuditHistoryPanel
        state={auditVM}
        onDismiss={() => {
          auditVM.close();
          forceUpdate();
        }}
      />
    </div>
  );
};

export default SupportTeamMasterDetailPanel;
