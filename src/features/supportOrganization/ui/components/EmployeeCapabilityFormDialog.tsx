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
import { AdmProjectPicker } from "./AdmProjectPicker";
import { AdmEmployeePicker } from "./AdmEmployeePicker";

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

const FORM_TEXT_FIELD_STYLES = {
  fieldGroup: {
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    height: "36px",
    backgroundColor: "#ffffff",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":hover": {
        borderColor: "#94a3b8",
      },
      ":focus-within": {
        borderColor: "#0078d4",
        boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.15)",
      },
      "::after": {
        display: "none",
      },
    },
  },
  field: {
    fontSize: "13px",
    color: "#1e293b",
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: "13px",
        fontWeight: "600" as const,
        color: "#334155",
      },
    },
  },
};

const FORM_DROPDOWN_STYLES = {
  root: {
    width: "100%",
  },
  title: {
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    height: "36px",
    lineHeight: "34px",
    backgroundColor: "#ffffff",
    fontSize: "13px",
    color: "#1e293b",
    boxShadow: "0 1px 2px rgba(0, 0, 0, 0.03)",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":hover": {
        borderColor: "#0078d4",
        backgroundColor: "#f8fafc",
      },
      ":focus": {
        borderColor: "#0078d4",
        boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.15)",
      },
    },
  },
  caretDownWrapper: {
    height: "34px",
    lineHeight: "34px",
    color: "#0078d4",
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: "13px",
        fontWeight: "600" as const,
        color: "#334155",
      },
    },
  },
  dropdownOptionText: {
    fontSize: "13px",
  },
};

export interface IEmployeeCapabilityFormDialogProps {
  readonly isOpen: boolean;
  readonly snapshot: IEmployeeCapabilitySnapshot;
  readonly item?: IEmployeeCapability;
  readonly isSaving: boolean;
  readonly errorMessage?: string;
  loadProjectOptions(keyword: string, nextLink?: string): Promise<{
    readonly items: readonly { id: number; code: string; title: string }[];
    readonly nextLink?: string;
  }>;
  onDismiss(): void;
  onSave(draft: IEmployeeCapabilityDraft): Promise<boolean>;
}

export const EmployeeCapabilityFormDialog: React.FC<IEmployeeCapabilityFormDialogProps> = ({
  isOpen,
  snapshot,
  item,
  isSaving,
  errorMessage,
  loadProjectOptions,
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
  const selectedProject = React.useMemo(
    () => projectId === undefined ? undefined : snapshot.projects.find((project) => project.id === projectId),
    [projectId, snapshot.projects],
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
        <AdmEmployeePicker
          label="Nhân sự"
          required
          value={employeeId}
          employees={employeeOptions}
          disabled={isEdit || isSaving || activeEmployees.length === 0}
          errorMessage={errors.employee}
          placeholder="Chọn nhân sự"
          onChange={(id) => setEmployeeId(id)}
        />
        <Dropdown
          label="Lĩnh vực"
          required
          selectedKey={domainId}
          options={domainOptions.map((domain) => ({ key: domain.id, text: domain.title }))}
          disabled={isEdit || isSaving || activeDomains.length === 0}
          errorMessage={errors.domain}
          placeholder="Chọn lĩnh vực"
          styles={FORM_DROPDOWN_STYLES}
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
          styles={FORM_DROPDOWN_STYLES}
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
          styles={FORM_DROPDOWN_STYLES}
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
          styles={FORM_DROPDOWN_STYLES}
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
          styles={FORM_DROPDOWN_STYLES}
          onChange={(_, option) => setCapabilityRole(option?.key as EmployeeCapabilityRole)}
        />
        <AdmProjectPicker
          label="Dự án"
          value={projectId}
          selectedProject={selectedProject}
          disabled={isEdit || isSaving}
          placeholder="Áp dụng cho mọi dự án"
          loadOptions={loadProjectOptions}
          onChange={(id) => setProjectId(id)}
        />
        <TextField
          label="Ngày bắt đầu hiệu lực"
          required
          type="date"
          value={effectiveFrom}
          disabled={isSaving}
          errorMessage={errors.effectiveFrom}
          styles={FORM_TEXT_FIELD_STYLES}
          onChange={(_, value) => setEffectiveFrom(value || "")}
        />
        <TextField
          label="Ngày kết thúc hiệu lực"
          type="date"
          value={effectiveTo}
          disabled={isSaving}
          errorMessage={errors.effectiveTo}
          styles={FORM_TEXT_FIELD_STYLES}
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
