import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  MessageBar,
  MessageBarType,
  Spinner,
  SpinnerSize,
  Stack,
} from "@fluentui/react";
import { MembersPicker } from "@core/ui/fields";
import {
  SearchableDropdown,
  type SearchableOption,
} from "@core/ui/SearchableDropdown";
import type { IUserInfo } from "@core/models";
import { useIsMobile } from "@core/hooks";

import { formatTeamRegionText } from "../../constants";
import type {
  EmployeeCapabilityRole,
  IEmployeeCapabilitySnapshot,
} from "../../domain/models/EmployeeCapability";
import type { ITeamScopeTaxonomySnapshot } from "../../domain/models/TeamScopeReference";
import {
  TeamMemberEligibilityPolicy,
  type ITeamMemberEligibilityFilter,
} from "../../domain/policies/TeamMemberEligibilityPolicy";
import type { EmployeeCapabilityService } from "../../services/EmployeeCapabilityService";
import type { TeamScopeReferenceService } from "../../services/TeamScopeReferenceService";
import type { SupportTeamViewModel } from "../viewModels/SupportTeamViewModel";
import { EmployeeCapabilityQuickCreateDialog } from "./EmployeeCapabilityQuickCreateDialog";

export interface ITeamMemberCapabilitySectionProps {
  readonly viewModel: SupportTeamViewModel;
  readonly scopeReferenceService?: TeamScopeReferenceService;
  readonly employeeCapabilityService?: EmployeeCapabilityService;
  readonly canManageCapabilities: boolean;
  onChanged(): void;
}

interface ISupportTeamMemberFilter extends ITeamMemberEligibilityFilter {
  readonly technologyKey?: string;
}

interface IAssignedTeamMember {
  readonly employeeId: string;
  readonly teamRoleLabel: string;
}

const EMPTY_TEAM_SCOPE_TAXONOMY: ITeamScopeTaxonomySnapshot = {
  domains: [],
  specializations: [],
  technologies: [],
};

const CAPABILITY_ROLE_LABELS: Record<EmployeeCapabilityRole, string> = {
  Engineer: "Kỹ sư",
  SeniorEngineer: "Kỹ sư cao cấp",
  Support: "Hỗ trợ",
  DomainLead: "Phụ trách lĩnh vực",
  Specialist: "Chuyên viên",
};

const FORM_DROPDOWN_STYLES = {
  root: { width: "100%" },
  title: {
    borderRadius: "6px",
    border: "1px solid #d1d5db",
    height: "36px",
    lineHeight: "34px",
    backgroundColor: "#ffffff",
    fontSize: "13px",
    color: "#374151",
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: "13px",
        fontWeight: 600 as const,
        color: "#374151",
      },
    },
  },
};

const OUTLINE_ACTION_STYLES = {
  root: {
    minHeight: "44px",
    borderRadius: "6px",
    border: "1px solid #0078d4",
    backgroundColor: "#ffffff",
    color: "#005a9e",
    fontWeight: 600 as const,
    boxShadow: "0 1px 2px rgba(0, 120, 212, 0.12)",
  },
  rootHovered: {
    borderColor: "#005a9e",
    backgroundColor: "#f3f8fd",
    color: "#004578",
    boxShadow: "0 2px 4px rgba(0, 120, 212, 0.2)",
  },
};

const uniqueSpecializationTitles = (
  employee: Parameters<typeof TeamMemberEligibilityPolicy.getMatchingCapabilities>[0],
  snapshot: IEmployeeCapabilitySnapshot | undefined,
  filter: ITeamMemberEligibilityFilter,
): string[] => {
  const titles = TeamMemberEligibilityPolicy
    .getMatchingCapabilities(employee, snapshot, filter)
    .map((capability) => capability.specializationTitle);
  return Array.from(new Set(titles));
};

const toUserInfo = (
  employeeId: string,
  viewModel: SupportTeamViewModel,
): IUserInfo => {
  const employee = viewModel.availableEmployees.find(
    (item) => item.employeeId === employeeId || item.id === employeeId,
  );
  if (!employee) {
    return {
      id: employeeId,
      title: employeeId,
      displayName: employeeId,
      loginName: employeeId,
    };
  }

  const specializations = uniqueSpecializationTitles(
    employee,
    viewModel.capabilitySnapshot,
    { region: viewModel.formData.region },
  );
  return {
    id: employee.employeeId,
    title: employee.displayName
      + " (" + employee.employeeId + ")"
      + (specializations.length > 0 ? " · " + specializations.join(", ") : ""),
    displayName: employee.displayName,
    email: employee.email,
    loginName: employee.upn || employee.email || employee.employeeId,
  };
};

export const TeamMemberCapabilitySection: React.FC<
  ITeamMemberCapabilitySectionProps
> = ({
  viewModel,
  scopeReferenceService,
  employeeCapabilityService,
  canManageCapabilities,
  onChanged,
}) => {
  const isMobile = useIsMobile();
  const isTabletOrSmaller = useIsMobile(1024);
  const [memberFilter, setMemberFilter] = React.useState<ISupportTeamMemberFilter>({});
  const [taxonomy, setTaxonomy] = React.useState<ITeamScopeTaxonomySnapshot>(
    EMPTY_TEAM_SCOPE_TAXONOMY,
  );
  const [isTaxonomyLoading, setIsTaxonomyLoading] = React.useState(false);
  const [taxonomyError, setTaxonomyError] = React.useState<string>();
  const [taxonomyReloadVersion, setTaxonomyReloadVersion] = React.useState(0);
  const [isQuickCreateOpen, setIsQuickCreateOpen] = React.useState(false);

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
    setIsQuickCreateOpen(false);
  }, [viewModel.isEditing, viewModel.selectedTeamId]);

  const selectedDomain = taxonomy.domains.find(
    (domain) => domain.id === memberFilter.domainId,
  );
  const selectedSpecialization = taxonomy.specializations.find(
    (specialization) => specialization.id === memberFilter.specializationId,
  );
  const selectedTechnology = taxonomy.technologies.find(
    (technology) => technology.key === memberFilter.technologyKey,
  );

  const domainOptions: IDropdownOption[] = [
    { key: "ALL", text: "Tất cả lĩnh vực" },
    ...taxonomy.domains.map((domain) => ({
      key: domain.id,
      text: domain.key + " · " + domain.text,
    })),
  ];
  const specializationOptions: IDropdownOption[] = [
    { key: "ALL", text: "Tất cả chuyên môn" },
    ...taxonomy.specializations
      .filter((specialization) =>
        memberFilter.domainId === undefined
        || specialization.domainId === memberFilter.domainId)
      .map((specialization) => ({
        key: specialization.id,
        text: specialization.key + " · " + specialization.text,
      })),
  ];
  const technologyOptions: IDropdownOption[] = [
    { key: "ALL", text: "Tất cả công nghệ" },
    ...taxonomy.technologies
      .filter((technology) =>
        memberFilter.specializationId !== undefined
        && technology.specializationId === memberFilter.specializationId)
      .map((technology) => ({
        key: technology.key,
        text: technology.key + " · " + technology.text,
      })),
  ];

  const handleMemberFilterChange = (
    patch: Partial<ISupportTeamMemberFilter>,
  ): void => {
    const next = { ...memberFilter, ...patch };
    if (Object.prototype.hasOwnProperty.call(patch, "domainId")) {
      next.specializationId = undefined;
      next.technologyKey = undefined;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "specializationId")) {
      if (patch.specializationId === undefined) {
        next.technologyKey = undefined;
      } else if (next.technologyKey) {
        const technology = taxonomy.technologies.find(
          (item) => item.key === next.technologyKey,
        );
        if (!technology || technology.specializationId !== patch.specializationId) {
          next.technologyKey = undefined;
        }
      }
    }
    if (Object.prototype.hasOwnProperty.call(patch, "technologyKey")) {
      const technology = patch.technologyKey
        ? taxonomy.technologies.find((item) => item.key === patch.technologyKey)
        : undefined;
      if (technology) {
        next.specializationId = technology.specializationId;
        next.domainId = taxonomy.specializations.find(
          (item) => item.id === technology.specializationId,
        )?.domainId;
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
    ],
  );

  const leaderOptions: SearchableOption[] = eligibleEmployees.map((employee) => {
    const specializations = uniqueSpecializationTitles(
      employee,
      viewModel.capabilitySnapshot,
      {
        region: viewModel.formData.region,
        domainId: memberFilter.domainId,
        specializationId: memberFilter.specializationId,
      },
    );
    return {
      value: employee.employeeId,
      label: employee.displayName + " (" + employee.employeeId + ")",
      subtitle: [
        employee.jobTitle || "TSS",
        specializations.length > 0
          ? "Chuyên môn: " + specializations.join(", ")
          : undefined,
      ].filter(Boolean).join(" · "),
      email: employee.email,
    };
  });
  const selectedLeaderId = viewModel.formData.primaryLeaderId;
  if (selectedLeaderId && !leaderOptions.some((option) => option.value === selectedLeaderId)) {
    const selectedLeader = viewModel.availableEmployees.find(
      (employee) => employee.employeeId === selectedLeaderId || employee.id === selectedLeaderId,
    );
    leaderOptions.unshift({
      value: selectedLeaderId,
      label: selectedLeader
        ? selectedLeader.displayName + " (" + selectedLeader.employeeId + ")"
        : selectedLeaderId,
      subtitle: "Đang được chọn · Ngoài bộ lọc năng lực hiện tại",
      email: selectedLeader?.email,
    });
  }

  const memberSuggestions: IUserInfo[] = eligibleEmployees
    .filter((employee) =>
      employee.employeeId !== viewModel.formData.primaryLeaderId
      && !(viewModel.formData.backupIds || []).includes(employee.employeeId))
    .map((employee) => toUserInfo(employee.employeeId, viewModel));
  const backupSuggestions: IUserInfo[] = eligibleEmployees
    .filter((employee) =>
      employee.employeeId !== viewModel.formData.primaryLeaderId
      && !(viewModel.formData.memberIds || []).includes(employee.employeeId))
    .map((employee) => toUserInfo(employee.employeeId, viewModel));
  const selectedMembersInfo = (viewModel.formData.memberIds || [])
    .map((employeeId) => toUserInfo(employeeId, viewModel));
  const selectedBackupsInfo = (viewModel.formData.backupIds || [])
    .map((employeeId) => toUserInfo(employeeId, viewModel));

  const activeFilterLabels = [
    "Khu vực: " + formatTeamRegionText(viewModel.formData.region),
    selectedDomain ? "Lĩnh vực: " + selectedDomain.text : undefined,
    selectedSpecialization ? "Chuyên môn: " + selectedSpecialization.text : undefined,
    selectedTechnology ? "Công nghệ: " + selectedTechnology.text : undefined,
  ].filter((item): item is string => Boolean(item));

  const assignedMembers = React.useMemo<IAssignedTeamMember[]>(() => {
    const assigned: IAssignedTeamMember[] = [];
    const seen = new Set<string>();
    const add = (employeeId: string | undefined, teamRoleLabel: string): void => {
      if (!employeeId || seen.has(employeeId)) return;
      seen.add(employeeId);
      assigned.push({ employeeId, teamRoleLabel });
    };
    add(viewModel.formData.primaryLeaderId, "Trưởng nhóm chính");
    (viewModel.formData.memberIds || []).forEach(
      (employeeId) => add(employeeId, "Thành viên chính"),
    );
    (viewModel.formData.backupIds || []).forEach(
      (employeeId) => add(employeeId, "Thành viên dự phòng"),
    );
    return assigned;
  }, [
    viewModel.formData.backupIds,
    viewModel.formData.memberIds,
    viewModel.formData.primaryLeaderId,
  ]);

  const quickCreateInitialValues = React.useMemo(() => ({
    specializationIds: memberFilter.specializationId === undefined
      ? []
      : [memberFilter.specializationId],
    region: viewModel.formData.region,
  }), [memberFilter.specializationId, viewModel.formData.region]);

  const retryCapabilities = async (): Promise<void> => {
    const request = viewModel.refreshCapabilities();
    onChanged();
    await request;
    onChanged();
  };

  const filterGridColumns = isMobile
    ? "minmax(0, 1fr)"
    : isTabletOrSmaller
      ? "repeat(2, minmax(0, 1fr))"
      : "repeat(3, minmax(0, 1fr))";

  return (
    <Stack
      tokens={{ childrenGap: 16 }}
      style={{
        paddingTop: "12px",
        maxWidth: "100%",
        minWidth: 0,
        overflowX: "hidden",
      }}
    >
      <div
        style={{
          border: "1px solid #dbeafe",
          borderRadius: "8px",
          backgroundColor: "#f8fbff",
          padding: isMobile ? "12px" : "16px",
        }}
      >
        <Stack tokens={{ childrenGap: 12 }}>
          <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap>
            <Stack tokens={{ childrenGap: 3 }}>
              <span style={{ fontSize: "14px", fontWeight: 600, color: "#1e3a8a" }}>
                Lọc nhân sự theo năng lực
              </span>
              <span style={{ fontSize: "12px", color: "#475569" }}>
                Lĩnh vực và Chuyên môn chỉ dùng để tìm ứng viên, không được lưu vào thành viên nhóm.
              </span>
            </Stack>
            <span
              role="status"
              aria-live="polite"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                color: "#0369a1",
                fontSize: "12px",
                fontWeight: 600,
              }}
            >
              {viewModel.isCapabilityLoading && <Spinner size={SpinnerSize.xSmall} />}
              {viewModel.isCapabilityLoading
                ? "Đang tải năng lực..."
                : eligibleEmployees.length + " ứng viên phù hợp"}
            </span>
          </Stack>

          <div
            data-testid="team-member-capability-filter-grid"
            style={{
              display: "grid",
              gridTemplateColumns: filterGridColumns,
              gap: "12px",
              minWidth: 0,
            }}
          >
            <Dropdown
              label="Lĩnh vực"
              placeholder={isTaxonomyLoading ? "Đang tải danh mục..." : "Chọn Lĩnh vực"}
              selectedKey={memberFilter.domainId === undefined ? "ALL" : memberFilter.domainId}
              options={domainOptions}
              disabled={
                !viewModel.isEditing
                || isTaxonomyLoading
                || taxonomy.domains.length === 0
              }
              styles={FORM_DROPDOWN_STYLES}
              onChange={(_event, option) => {
                handleMemberFilterChange({
                  domainId: option?.key && option.key !== "ALL"
                    ? Number(option.key)
                    : undefined,
                });
              }}
            />
            <Dropdown
              label="Chuyên môn"
              placeholder="Chọn Chuyên môn"
              selectedKey={
                memberFilter.specializationId === undefined
                  ? "ALL"
                  : memberFilter.specializationId
              }
              options={specializationOptions}
              disabled={
                !viewModel.isEditing
                || isTaxonomyLoading
                || memberFilter.domainId === undefined
              }
              styles={FORM_DROPDOWN_STYLES}
              onChange={(_event, option) => {
                handleMemberFilterChange({
                  specializationId: option?.key && option.key !== "ALL"
                    ? Number(option.key)
                    : undefined,
                });
              }}
            />
            <Dropdown
              label="Công nghệ"
              placeholder="Chọn Công nghệ"
              selectedKey={
                memberFilter.technologyKey === undefined
                  ? "ALL"
                  : memberFilter.technologyKey
              }
              options={technologyOptions}
              disabled={
                !viewModel.isEditing
                || isTaxonomyLoading
                || memberFilter.specializationId === undefined
              }
              styles={FORM_DROPDOWN_STYLES}
              onChange={(_event, option) => {
                handleMemberFilterChange({
                  technologyKey: option?.key && option.key !== "ALL"
                    ? String(option.key)
                    : undefined,
                });
              }}
            />
          </div>

          <div
            aria-label="Phạm vi lọc đang áp dụng"
            style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}
          >
            <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
              Đang lọc:
            </span>
            {activeFilterLabels.map((label) => (
              <span
                key={label}
                style={{
                  border: "1px solid #bfdbfe",
                  borderRadius: "999px",
                  backgroundColor: "#eff6ff",
                  color: "#1d4ed8",
                  padding: "4px 8px",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                {label}
              </span>
            ))}
          </div>

          {taxonomyError && (
            <MessageBar messageBarType={MessageBarType.error} role="alert">
              <Stack
                horizontal
                wrap
                verticalAlign="center"
                horizontalAlign="space-between"
                tokens={{ childrenGap: 8 }}
              >
                <span>Không thể tải danh mục chuyên môn: {taxonomyError}</span>
                <DefaultButton
                  text="Thử lại"
                  disabled={isTaxonomyLoading}
                  onClick={() => setTaxonomyReloadVersion((version) => version + 1)}
                  styles={OUTLINE_ACTION_STYLES}
                />
              </Stack>
            </MessageBar>
          )}

          {viewModel.capabilityErrorMessage && (
            <MessageBar
              messageBarType={MessageBarType.warning}
              role="status"
              aria-live="polite"
            >
              <Stack horizontal wrap verticalAlign="center" tokens={{ childrenGap: 8 }}>
                <span>
                  Chưa tải được ma trận năng lực. Danh sách ứng viên được khóa để tránh phân bổ sai.
                </span>
                <DefaultButton
                  text="Thử lại"
                  disabled={viewModel.isCapabilityLoading}
                  onClick={() => void retryCapabilities()}
                  styles={OUTLINE_ACTION_STYLES}
                />
              </Stack>
            </MessageBar>
          )}

          {memberFilter.technologyKey && (
            <MessageBar messageBarType={MessageBarType.info}>
              Công nghệ chỉ thu hẹp cây danh mục. Ma trận hiện chưa lưu Công nghệ như một chứng nhận của nhân viên.
            </MessageBar>
          )}

          {!viewModel.isCapabilityLoading
            && viewModel.capabilitySnapshot
            && memberFilter.specializationId !== undefined
            && eligibleEmployees.length === 0 && (
              <MessageBar messageBarType={MessageBarType.warning} role="status">
                Không tìm thấy nhân sự đang hoạt động có Chuyên môn phù hợp với Khu vực của nhóm.
              </MessageBar>
            )}

          {employeeCapabilityService && canManageCapabilities && (
            <DefaultButton
              text="Bổ sung năng lực"
              iconProps={{ iconName: "PeopleAdd" }}
              disabled={
                !viewModel.isEditing
                || isTaxonomyLoading
                || viewModel.isCapabilityLoading
                || memberFilter.specializationId === undefined
              }
              onClick={() => setIsQuickCreateOpen(true)}
              styles={OUTLINE_ACTION_STYLES}
            />
          )}
        </Stack>
      </div>

      <SearchableDropdown
        label="Trưởng nhóm chính"
        required
        disabled={!viewModel.isEditing}
        placeholder="Tìm hoặc chọn nhân sự làm Trưởng nhóm..."
        value={viewModel.formData.primaryLeaderId || null}
        options={leaderOptions}
        noOptionsText="Không tìm thấy nhân sự phù hợp"
        error={viewModel.primaryLeaderError}
        onChange={(value) => {
          const primaryLeaderId = value || "";
          viewModel.setFormData({
            primaryLeaderId,
            memberIds: (viewModel.formData.memberIds || [])
              .filter((employeeId) => employeeId !== primaryLeaderId),
            backupIds: (viewModel.formData.backupIds || [])
              .filter((employeeId) => employeeId !== primaryLeaderId),
          });
          onChanged();
        }}
      />

      <MembersPicker
        label="Thành viên chính"
        badgeVariant="primary"
        disabled={!viewModel.isEditing}
        members={selectedMembersInfo}
        suggestions={memberSuggestions}
        placeholder="Nhập tên hoặc mã nhân viên..."
        onChange={(members) => {
          const memberIds = members.map((member) => String(member.id));
          viewModel.setFormData({
            memberIds,
            backupIds: (viewModel.formData.backupIds || [])
              .filter((employeeId) => !memberIds.includes(employeeId)),
          });
          onChanged();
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
          const backupIds = members.map((member) => String(member.id));
          viewModel.setFormData({
            backupIds,
            memberIds: (viewModel.formData.memberIds || [])
              .filter((employeeId) => !backupIds.includes(employeeId)),
          });
          onChanged();
        }}
      />

      <Stack tokens={{ childrenGap: 8 }}>
        {assignedMembers.length === 0 ? (
          <div
            style={{
              padding: "16px",
              border: "1px dashed #cbd5e1",
              borderRadius: "8px",
              color: "#64748b",
              fontSize: "13px",
            }}
          >
            Nhóm chưa có thành viên trong bản nháp.
          </div>
        ) : assignedMembers.map((assigned) => {
          const employee = viewModel.availableEmployees.find(
            (item) =>
              item.employeeId === assigned.employeeId
              || item.id === assigned.employeeId,
          );
          const capabilities = employee
            ? TeamMemberEligibilityPolicy.getMatchingCapabilities(
              employee,
              viewModel.capabilitySnapshot,
              { region: viewModel.formData.region },
            )
            : [];
          return (
            <div
              key={assigned.employeeId}
              style={{
                padding: "12px",
                border: "1px solid #dbe4ee",
                borderRadius: "8px",
                backgroundColor: "#ffffff",
              }}
            >
              <Stack tokens={{ childrenGap: 8 }}>
                <Stack horizontal wrap verticalAlign="center" tokens={{ childrenGap: 8 }}>
                  <span style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>
                    {employee?.displayName || assigned.employeeId}
                  </span>
                  <span
                    style={{
                      border: "1px solid #bfdbfe",
                      borderRadius: "999px",
                      backgroundColor: "#eff6ff",
                      color: "#1d4ed8",
                      padding: "3px 8px",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    Vai trò trong nhóm: {assigned.teamRoleLabel}
                  </span>
                </Stack>

                {capabilities.length === 0 ? (
                  <span role="status" style={{ color: "#b45309", fontSize: "13px" }}>
                    Không còn đủ điều kiện năng lực cho Khu vực của nhóm.
                  </span>
                ) : capabilities.map((capability) => (
                  <div
                    key={capability.id}
                    data-testid="team-member-capability-summary"
                    style={{
                      display: "grid",
                      gridTemplateColumns: isMobile
                        ? "minmax(0, 1fr)"
                        : "repeat(2, minmax(0, 1fr))",
                      gap: "6px 12px",
                      padding: "10px",
                      borderRadius: "6px",
                      backgroundColor: "#f8fafc",
                      color: "#334155",
                      fontSize: "13px",
                    }}
                  >
                    <span>Chuyên môn: {capability.specializationTitle}</span>
                    <span>Cấp hỗ trợ: {capability.maxSupportLevel}</span>
                    <span>Khu vực: {capability.region}</span>
                    <span>
                      Vai trò năng lực: {CAPABILITY_ROLE_LABELS[capability.capabilityRole]}
                    </span>
                    <span>
                      Dự án: {capability.projectCode && capability.projectTitle
                        ? capability.projectCode + " — " + capability.projectTitle
                        : "Áp dụng cho mọi dự án"}
                    </span>
                  </div>
                ))}
              </Stack>
            </div>
          );
        })}
      </Stack>

      {employeeCapabilityService && (
        <EmployeeCapabilityQuickCreateDialog
          isOpen={isQuickCreateOpen}
          service={employeeCapabilityService}
          initialValues={quickCreateInitialValues}
          onDismiss={() => setIsQuickCreateOpen(false)}
          onCreated={async () => {
            await viewModel.refreshCapabilities();
            onChanged();
          }}
        />
      )}
    </Stack>
  );
};
