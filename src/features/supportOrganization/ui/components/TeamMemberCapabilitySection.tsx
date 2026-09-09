import * as React from "react";
import {
  DefaultButton,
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

import type {
  EmployeeCapabilityRole,
  IEmployeeCapabilitySnapshot,
} from "../../domain/models/EmployeeCapability";
import { TeamMemberEligibilityPolicy } from "../../domain/policies/TeamMemberEligibilityPolicy";
import type { EmployeeCapabilityService } from "../../services/EmployeeCapabilityService";
import type { SupportTeamViewModel } from "../viewModels/SupportTeamViewModel";
import { EmployeeCapabilityQuickCreateDialog } from "./EmployeeCapabilityQuickCreateDialog";

export interface ITeamMemberCapabilitySectionProps {
  readonly viewModel: SupportTeamViewModel;
  readonly employeeCapabilityService?: EmployeeCapabilityService;
  readonly canManageCapabilities: boolean;
  onChanged(): void;
}

interface IAssignedTeamMember {
  readonly employeeId: string;
  readonly teamRoleLabel: string;
}

const CAPABILITY_ROLE_LABELS: Record<EmployeeCapabilityRole, string> = {
  Engineer: "Kỹ sư",
  SeniorEngineer: "Kỹ sư cao cấp",
  Support: "Hỗ trợ",
  DomainLead: "Phụ trách lĩnh vực",
  Specialist: "Chuyên viên",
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
): string[] => {
  const titles = TeamMemberEligibilityPolicy
    .getMatchingCapabilities(employee, snapshot, {})
    .map((capability) => capability.specializationTitle).filter(Boolean);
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
  employeeCapabilityService,
  canManageCapabilities,
  onChanged,
}) => {
  const isMobile = useIsMobile();
  const [isQuickCreateOpen, setIsQuickCreateOpen] = React.useState(false);

  React.useEffect(() => {
    setIsQuickCreateOpen(false);
  }, [viewModel.isEditing, viewModel.selectedTeamId]);

  const eligibleEmployees = viewModel.getEligibleEmployees();

  const leaderOptions: SearchableOption[] = eligibleEmployees.map((employee) => {
    const specializations = uniqueSpecializationTitles(
      employee,
      viewModel.capabilitySnapshot,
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
      subtitle: "Đang được chọn · Không còn đủ điều kiện năng lực",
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

  const retryCapabilities = async (): Promise<void> => {
    const request = viewModel.refreshCapabilities();
    onChanged();
    await request;
    onChanged();
  };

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
      <Stack
        horizontal
        horizontalAlign="space-between"
        verticalAlign="center"
        wrap
        tokens={{ childrenGap: 8 }}
      >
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
            : eligibleEmployees.length + " nhân sự đủ điều kiện"}
        </span>
        {employeeCapabilityService && canManageCapabilities && (
          <DefaultButton
            text="Bổ sung năng lực"
            iconProps={{ iconName: "PeopleAdd" }}
            disabled={!viewModel.isEditing || viewModel.isCapabilityLoading}
            onClick={() => setIsQuickCreateOpen(true)}
            styles={OUTLINE_ACTION_STYLES}
          />
        )}
      </Stack>

      {viewModel.capabilityErrorMessage && (
        <MessageBar
          messageBarType={MessageBarType.warning}
          role="status"
          aria-live="polite"
        >
          <Stack horizontal wrap verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <span>
              Chưa tải được ma trận năng lực. Danh sách nhân sự được khóa để tránh phân bổ sai.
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

      {!viewModel.isCapabilityLoading
        && viewModel.capabilitySnapshot
        && eligibleEmployees.length === 0 && (
          <MessageBar messageBarType={MessageBarType.warning} role="status">
            Không có nhân sự đang hoạt động với năng lực còn hiệu lực.
          </MessageBar>
        )}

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
              {},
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
                    Không còn năng lực đang hiệu lực phù hợp.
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
                    <span>Lĩnh vực: {capability.domainTitle}</span>
                    <span>Chuyên môn: {capability.specializationTitle || "Chưa khai báo"}</span>
                    <span>Công nghệ: {capability.technologyTitle || "Chưa khai báo"}</span>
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
