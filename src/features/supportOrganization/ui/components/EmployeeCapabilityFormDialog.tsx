import * as React from "react";
import {
  Checkbox,
  Dropdown,
  type IDropdownOption,
  MessageBar,
  MessageBarType,
  Stack,
  TextField,
} from "@fluentui/react";
import { Modal, ModalPrimaryButton, ModalSecondaryButton } from "@core/ui";

import {
  EMPLOYEE_CAPABILITY_LEVELS,
  EMPLOYEE_CAPABILITY_REGIONS,
  EMPLOYEE_CAPABILITY_ROLES,
  type EmployeeCapabilityLevel,
  type EmployeeCapabilityRegion,
  type EmployeeCapabilityRole,
  type IEmployeeCapability,
  type IEmployeeCapabilityDraft,
  type IEmployeeCapabilitySnapshot,
} from "../../domain/models/EmployeeCapability";

type FieldErrors = Record<"employee" | "domain" | "specialization" | "region" | "level" | "role" | "effectiveFrom" | "effectiveTo", string | undefined>;

const emptyErrors = (): FieldErrors => ({
  employee: undefined,
  domain: undefined,
  specialization: undefined,
  region: undefined,
  level: undefined,
  role: undefined,
  effectiveFrom: undefined,
  effectiveTo: undefined,
});

const dateInputValue = (value?: string): string => value ? value.slice(0, 10) : "";
const toIsoDate = (value: string): string => `${value}T00:00:00.000Z`;
const displayProject = (code: string, title: string): string => code === title ? title : `${code} — ${title}`;
const ROLE_LABELS: Record<EmployeeCapabilityRole, string> = {
  Engineer: "Kỹ sư",
  SeniorEngineer: "Kỹ sư cao cấp",
  Support: "Hỗ trợ",
  DomainLead: "Phụ trách lĩnh vực",
};

export interface IEmployeeCapabilityFormDialogProps {
  readonly isOpen: boolean;
  readonly snapshot: IEmployeeCapabilitySnapshot;
  readonly item?: IEmployeeCapability;
  readonly isSaving: boolean;
  readonly errorMessage?: string;
  onDismiss(): void;
  onSave(draft: IEmployeeCapabilityDraft): Promise<boolean>;
}

export const EmployeeCapabilityFormDialog: React.FC<IEmployeeCapabilityFormDialogProps> = ({
  isOpen,
  snapshot,
  item,
  isSaving,
  errorMessage,
  onDismiss,
  onSave,
}) => {
  const isEdit = !!item;
  const [employeeId, setEmployeeId] = React.useState<number | undefined>();
  const [domainId, setDomainId] = React.useState<number | undefined>();
  const [specializationId, setSpecializationId] = React.useState<number | undefined>();
  const [region, setRegion] = React.useState<EmployeeCapabilityRegion | undefined>();
  const [maxSupportLevel, setMaxSupportLevel] = React.useState<EmployeeCapabilityLevel | undefined>();
  const [capabilityRole, setCapabilityRole] = React.useState<EmployeeCapabilityRole | undefined>();
  const [projectId, setProjectId] = React.useState<number | undefined>();
  const [effectiveFrom, setEffectiveFrom] = React.useState("");
  const [effectiveTo, setEffectiveTo] = React.useState("");
  const [isActive, setIsActive] = React.useState(true);
  const [errors, setErrors] = React.useState<FieldErrors>(emptyErrors);

  React.useEffect(() => {
    if (!isOpen) return;
    setEmployeeId(item?.employeeId);
    setDomainId(item?.domainId);
    setSpecializationId(item?.specializationId);
    setRegion(item?.region);
    setMaxSupportLevel(item?.maxSupportLevel);
    setCapabilityRole(item?.capabilityRole);
    setProjectId(item?.projectId);
    setEffectiveFrom(dateInputValue(item?.effectiveFrom));
    setEffectiveTo(dateInputValue(item?.effectiveTo));
    setIsActive(item?.isActive !== false);
    setErrors(emptyErrors());
  }, [isOpen, item]);

  const activeDomains = React.useMemo(
    () => snapshot.domains.filter((domain) => domain.isActive),
    [snapshot.domains],
  );
  const activeEmployees = React.useMemo(
    () => snapshot.employees.filter((employee) => employee.isActive),
    [snapshot.employees],
  );
  const employeeOptions = React.useMemo(
    () => isEdit ? snapshot.employees.filter((employee) => employee.isActive || employee.id === employeeId) : activeEmployees,
    [activeEmployees, employeeId, isEdit, snapshot.employees],
  );
  const activeSpecializations = React.useMemo(() => {
    const activeDomainIds = new Set(activeDomains.map((domain) => domain.id));
    return snapshot.specializations.filter((specialization) => specialization.isActive && activeDomainIds.has(specialization.domainId));
  }, [activeDomains, snapshot.specializations]);
  const domainOptions = React.useMemo(
    () => isEdit ? snapshot.domains.filter((domain) => domain.isActive || domain.id === domainId) : activeDomains,
    [activeDomains, domainId, isEdit, snapshot.domains],
  );
  const specializationRecords = React.useMemo(
    () => isEdit
      ? snapshot.specializations.filter((specialization) => activeSpecializations.indexOf(specialization) >= 0 || specialization.id === specializationId)
      : activeSpecializations,
    [activeSpecializations, isEdit, snapshot.specializations, specializationId],
  );
  const activeProjects = React.useMemo(
    () => snapshot.projects.filter((project) => project.isActive),
    [snapshot.projects],
  );
  const projectOptions = React.useMemo(
    () => isEdit ? snapshot.projects.filter((project) => project.isActive || project.id === projectId) : activeProjects,
    [activeProjects, isEdit, projectId, snapshot.projects],
  );
  const specializationOptions = React.useMemo<IDropdownOption[]>(
    () => specializationRecords
      .filter((specialization) => !domainId || specialization.domainId === domainId)
      .map((specialization) => ({ key: specialization.id, text: `${specialization.code} — ${specialization.title}` })),
    [domainId, specializationRecords],
  );
  const canSaveReferenceData = activeEmployees.length > 0 && activeDomains.length > 0 && activeSpecializations.length > 0;
  const canSave = isEdit || canSaveReferenceData;

  const handleSave = async (): Promise<void> => {
    const nextErrors = emptyErrors();
    if (!employeeId) nextErrors.employee = "Vui lòng chọn Nhân sự.";
    if (!domainId) nextErrors.domain = "Vui lòng chọn Lĩnh vực.";
    if (!specializationId) nextErrors.specialization = "Vui lòng chọn Chuyên môn.";
    if (!region) nextErrors.region = "Vui lòng chọn Khu vực.";
    if (!maxSupportLevel) nextErrors.level = "Vui lòng chọn Cấp hỗ trợ.";
    if (!capabilityRole) nextErrors.role = "Vui lòng chọn Vai trò.";
    if (!effectiveFrom) nextErrors.effectiveFrom = "Vui lòng chọn Ngày bắt đầu hiệu lực.";
    if (effectiveTo && effectiveFrom && effectiveTo < effectiveFrom) {
      nextErrors.effectiveTo = "Ngày kết thúc không được trước ngày bắt đầu.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).some((key) => nextErrors[key as keyof FieldErrors])) return;
    if (!canSave || !employeeId || !specializationId || !region || !maxSupportLevel || !capabilityRole || !effectiveFrom) return;

    const draft: IEmployeeCapabilityDraft = {
      employeeId,
      specializationId,
      region,
      maxSupportLevel,
      capabilityRole,
      projectId,
      effectiveFrom: toIsoDate(effectiveFrom),
      effectiveTo: effectiveTo ? toIsoDate(effectiveTo) : undefined,
      isActive,
    };
    if (await onSave(draft)) onDismiss();
  };

  const validationSummary = Object.values(errors).filter((message): message is string => !!message);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onDismiss}
      title={isEdit ? "Chỉnh sửa năng lực" : "Thêm năng lực"}
      headerIcon="PeopleAdd"
      size="medium"
      closeOnOverlayClick={!isSaving}
      closeOnEscape={!isSaving}
      footer={(
        <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }} style={{ width: "100%" }}>
          <ModalSecondaryButton disabled={isSaving} onClick={onDismiss}>Hủy bỏ</ModalSecondaryButton>
          <ModalPrimaryButton disabled={isSaving || !canSave} loading={isSaving} onClick={() => void handleSave()}>
            {isEdit ? "Lưu thay đổi" : "Thêm năng lực"}
          </ModalPrimaryButton>
        </Stack>
      )}
    >
      <Stack tokens={{ childrenGap: 14 }} style={{ paddingTop: 4 }}>
        {(errorMessage || validationSummary.length > 0) && (
          <MessageBar messageBarType={MessageBarType.error} role="alert">
            {errorMessage || validationSummary.join(" ")}
          </MessageBar>
        )}
        {!isEdit && !canSaveReferenceData && (
          <MessageBar messageBarType={MessageBarType.warning} role="alert">
            Chưa có đủ dữ liệu Nhân sự, Lĩnh vực và Chuyên môn đang hoạt động để tạo năng lực.
          </MessageBar>
        )}
        <Dropdown
          label="Nhân sự"
          required
          selectedKey={employeeId}
          options={employeeOptions.map((employee) => ({ key: employee.id, text: employee.employeeCode ? `${employee.title} — ${employee.employeeCode}` : employee.title }))}
          disabled={isEdit || isSaving || activeEmployees.length === 0}
          errorMessage={errors.employee}
          placeholder="Chọn nhân sự"
          onChange={(_, option) => setEmployeeId(Number(option?.key))}
        />
        <Dropdown
          label="Lĩnh vực"
          required
          selectedKey={domainId}
          options={domainOptions.map((domain) => ({ key: domain.id, text: domain.title }))}
          disabled={isEdit || isSaving || activeDomains.length === 0}
          errorMessage={errors.domain}
          placeholder="Chọn lĩnh vực"
          onChange={(_, option) => {
            setDomainId(Number(option?.key));
            setSpecializationId(undefined);
          }}
        />
        <Dropdown
          label="Chuyên môn"
          required
          selectedKey={specializationId}
          options={specializationOptions}
          disabled={isEdit || isSaving || !domainId || specializationOptions.length === 0}
          errorMessage={errors.specialization}
          placeholder="Chọn chuyên môn"
          onChange={(_, option) => setSpecializationId(Number(option?.key))}
        />
        <Dropdown
          label="Khu vực"
          required
          selectedKey={region}
          options={EMPLOYEE_CAPABILITY_REGIONS.map((value) => ({ key: value, text: value }))}
          disabled={isEdit || isSaving}
          errorMessage={errors.region}
          placeholder="Chọn khu vực"
          onChange={(_, option) => setRegion(option?.key as EmployeeCapabilityRegion)}
        />
        <Dropdown
          label="Cấp hỗ trợ"
          required
          selectedKey={maxSupportLevel}
          options={EMPLOYEE_CAPABILITY_LEVELS.map((value) => ({ key: value, text: value }))}
          disabled={isSaving}
          errorMessage={errors.level}
          placeholder="Chọn cấp hỗ trợ"
          onChange={(_, option) => setMaxSupportLevel(option?.key as EmployeeCapabilityLevel)}
        />
        <Dropdown
          label="Vai trò"
          required
          selectedKey={capabilityRole}
          options={EMPLOYEE_CAPABILITY_ROLES.map((value) => ({ key: value, text: ROLE_LABELS[value] }))}
          disabled={isEdit || isSaving}
          errorMessage={errors.role}
          placeholder="Chọn vai trò"
          onChange={(_, option) => setCapabilityRole(option?.key as EmployeeCapabilityRole)}
        />
        <Dropdown
          label="Dự án"
          selectedKey={projectId}
          options={([{ key: "", text: "Áp dụng cho mọi dự án" } as IDropdownOption]).concat(projectOptions.map((project) => ({ key: project.id, text: displayProject(project.code, project.title) })))}
          disabled={isEdit || isSaving}
          placeholder="Áp dụng cho mọi dự án"
          onChange={(_, option) => setProjectId(option?.key === "" ? undefined : Number(option?.key))}
        />
        <TextField
          label="Ngày bắt đầu hiệu lực"
          required
          type="date"
          value={effectiveFrom}
          disabled={isSaving}
          errorMessage={errors.effectiveFrom}
          onChange={(_, value) => setEffectiveFrom(value || "")}
        />
        <TextField
          label="Ngày kết thúc hiệu lực"
          type="date"
          value={effectiveTo}
          disabled={isSaving}
          errorMessage={errors.effectiveTo}
          onChange={(_, value) => setEffectiveTo(value || "")}
        />
        <Checkbox
          label="Đang hoạt động"
          checked={isActive}
          disabled={isSaving}
          onChange={(_, checked) => setIsActive(checked === true)}
        />
      </Stack>
    </Modal>
  );
};
