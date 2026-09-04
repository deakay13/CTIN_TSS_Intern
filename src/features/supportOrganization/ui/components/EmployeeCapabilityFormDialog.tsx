import * as React from "react";
import {
  Checkbox,
  Dropdown,
  DropdownMenuItemType,
  IconButton,
  type IDropdownOption,
  MessageBar,
  MessageBarType,
  Stack,
  TextField,
} from "@fluentui/react";
import { ModalPrimaryButton, ModalSecondaryButton, SidePanel } from "@core/ui";
import { useIsMobile } from "@core/hooks";

import {
  EMPLOYEE_CAPABILITY_REGIONS,
  EMPLOYEE_CAPABILITY_ROLES,
  type EmployeeCapabilityLevel,
  type EmployeeCapabilityRegion,
  type EmployeeCapabilityRole,
  type IEmployeeCapability,
  type IEmployeeCapabilityBatchDraft,
  type IEmployeeCapabilityBatchRowDraft,
  type IEmployeeCapabilityDraft,
  type IEmployeeCapabilitySnapshot,
} from "../../domain/models/EmployeeCapability";
import { AdmProjectPicker } from "./AdmProjectPicker";
import { AdmEmployeePicker } from "./AdmEmployeePicker";

interface ICapabilityFormRow {
  readonly id: number;
  readonly domainId?: number;
  readonly specializationId?: number;
  /** SharePoint compatibility field; intentionally not exposed in the V1 UI. */
  readonly maxSupportLevel: EmployeeCapabilityLevel;
  readonly capabilityRole?: EmployeeCapabilityRole;
}

type ICapabilityRowErrors = Partial<Record<"domain" | "specialization" | "role", string>>;

interface IFieldErrors {
  employee?: string;
  specializationSelection?: string;
  readonly rows: Record<number, ICapabilityRowErrors>;
  region?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
}

const emptyErrors = (): IFieldErrors => ({ rows: {} });
const dateInputValue = (value?: string): string => value ? value.slice(0, 10) : "";
const toIsoDate = (value: string): string => `${value}T00:00:00.000Z`;
const UI_COMPATIBILITY_SUPPORT_LEVEL: EmployeeCapabilityLevel = "L1";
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
      ":hover": { borderColor: "#94a3b8" },
      ":focus-within": {
        borderColor: "#0078d4",
        boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.15)",
      },
      "::after": { display: "none" },
    },
  },
  field: { fontSize: "13px", color: "#1e293b" },
  subComponentStyles: {
    label: {
      root: { fontSize: "13px", fontWeight: "600" as const, color: "#334155" },
    },
  },
};

const FORM_DROPDOWN_STYLES = {
  root: { width: "100%" },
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
      ":hover": { borderColor: "#0078d4", backgroundColor: "#f8fafc" },
      ":focus": { borderColor: "#0078d4", boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.15)" },
    },
  },
  caretDownWrapper: { height: "34px", lineHeight: "34px", color: "#0078d4" },
  subComponentStyles: {
    label: {
      root: { fontSize: "13px", fontWeight: "600" as const, color: "#334155" },
    },
  },
  dropdownOptionText: { fontSize: "13px" },
};

const SPECIALIZATION_DROPDOWN_STYLES = {
  ...FORM_DROPDOWN_STYLES,
  dropdownItemsWrapper: {
    maxHeight: 250,
    overflowY: "auto" as const,
  },
  callout: {
    maxHeight: 280,
    maxWidth: "calc(100vw - 24px)",
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    boxShadow: "0 10px 25px rgba(15, 23, 42, 0.16)",
    overflow: "hidden" as const,
  },
};

const REMOVE_ROW_STYLES = {
  root: {
    width: "44px",
    minWidth: "44px",
    height: "44px",
    borderRadius: "6px",
    color: "#dc2626",
  },
};

export interface IEmployeeCapabilityFormDialogProps {
  readonly isOpen: boolean;
  readonly snapshot: IEmployeeCapabilitySnapshot;
  readonly item?: IEmployeeCapability;
  readonly initialValues?: IEmployeeCapabilityFormInitialValues;
  readonly isSaving: boolean;
  readonly errorMessage?: string;
  loadProjectOptions(keyword: string, nextLink?: string): Promise<{
    readonly items: readonly { id: number; code: string; title: string }[];
    readonly nextLink?: string;
  }>;
  onDismiss(): void;
  onSave(draft: IEmployeeCapabilityDraft): Promise<boolean>;
  onSaveBatch?(draft: IEmployeeCapabilityBatchDraft): Promise<boolean>;
}

export interface IEmployeeCapabilityFormInitialValues {
  readonly employeeId?: number;
  readonly specializationIds?: readonly number[];
  readonly region?: EmployeeCapabilityRegion;
}

export const EmployeeCapabilityFormDialog: React.FC<IEmployeeCapabilityFormDialogProps> = ({
  isOpen,
  snapshot,
  item,
  initialValues,
  isSaving,
  errorMessage,
  loadProjectOptions,
  onDismiss,
  onSave,
  onSaveBatch,
}) => {
  const isEdit = !!item;
  const isMobile = useIsMobile();
  const isTabletOrSmaller = useIsMobile(1024);
  const [employeeId, setEmployeeId] = React.useState<number | undefined>();
  const [rows, setRows] = React.useState<readonly ICapabilityFormRow[]>([]);
  const [region, setRegion] = React.useState<EmployeeCapabilityRegion | undefined>();
  const [projectId, setProjectId] = React.useState<number | undefined>();
  const [effectiveFrom, setEffectiveFrom] = React.useState("");
  const [effectiveTo, setEffectiveTo] = React.useState("");
  const [isActive, setIsActive] = React.useState(true);
  const [errors, setErrors] = React.useState<IFieldErrors>(emptyErrors);

  const initialSpecializationKey = (initialValues?.specializationIds || []).join(",");
  const initialRows = React.useMemo<readonly ICapabilityFormRow[]>(() => {
    if (item || !initialSpecializationKey) return [];
    const activeDomainIds = new Set(
      snapshot.domains.filter((domain) => domain.isActive).map((domain) => domain.id),
    );
    const requestedIds = new Set(
      initialSpecializationKey.split(",").map((value) => Number(value)),
    );
    return snapshot.specializations
      .filter((specialization) =>
        requestedIds.has(specialization.id)
        && specialization.isActive
        && activeDomainIds.has(specialization.domainId))
      .map((specialization) => ({
        id: specialization.id,
        domainId: specialization.domainId,
        specializationId: specialization.id,
        maxSupportLevel: UI_COMPATIBILITY_SUPPORT_LEVEL,
      }));
  }, [initialSpecializationKey, item, snapshot.domains, snapshot.specializations]);

  React.useEffect(() => {
    if (!isOpen) return;
    setEmployeeId(item?.employeeId ?? initialValues?.employeeId);
    setRows(item
      ? [{
        id: item.specializationId,
        domainId: item.domainId,
        specializationId: item.specializationId,
        maxSupportLevel: item.maxSupportLevel,
        capabilityRole: item.capabilityRole,
      }]
      : initialRows);
    setRegion(item?.region ?? initialValues?.region);
    setProjectId(item?.projectId);
    setEffectiveFrom(dateInputValue(item?.effectiveFrom));
    setEffectiveTo(dateInputValue(item?.effectiveTo));
    setIsActive(item?.isActive !== false);
    setErrors(emptyErrors());
  }, [
    initialRows,
    initialValues?.employeeId,
    initialValues?.region,
    isOpen,
    item,
  ]);

  const activeDomains = React.useMemo(
    () => snapshot.domains.filter((domain) => domain.isActive),
    [snapshot.domains],
  );
  const activeEmployees = React.useMemo(
    () => snapshot.employees.filter((employee) => employee.isActive),
    [snapshot.employees],
  );
  const employeeOptions = React.useMemo(
    () => isEdit
      ? snapshot.employees.filter((employee) => employee.isActive || employee.id === employeeId)
      : activeEmployees,
    [activeEmployees, employeeId, isEdit, snapshot.employees],
  );
  const activeSpecializations = React.useMemo(() => {
    const activeDomainIds = new Set(activeDomains.map((domain) => domain.id));
    return snapshot.specializations.filter(
      (specialization) => specialization.isActive && activeDomainIds.has(specialization.domainId),
    );
  }, [activeDomains, snapshot.specializations]);
  const availableSpecializations = React.useMemo(() => {
    const selectedIds = new Set(rows.map((row) => row.specializationId).filter((id): id is number => id !== undefined));
    const activeIds = new Set(activeSpecializations.map((specialization) => specialization.id));
    return snapshot.specializations.filter(
      (specialization) => activeIds.has(specialization.id) || (isEdit && selectedIds.has(specialization.id)),
    );
  }, [activeSpecializations, isEdit, rows, snapshot.specializations]);
  const specializationOptions = React.useMemo<IDropdownOption[]>(() => {
    const domainIds = new Set(availableSpecializations.map((specialization) => specialization.domainId));
    const domains = snapshot.domains.filter((domain) => domainIds.has(domain.id));
    return domains.reduce<IDropdownOption[]>((options, domain) => {
      const domainSpecializations = availableSpecializations.filter(
        (specialization) => specialization.domainId === domain.id,
      );
      if (domainSpecializations.length === 0) return options;
      options.push({ key: `domain-${domain.id}`, text: domain.title, itemType: DropdownMenuItemType.Header });
      domainSpecializations.forEach((specialization) => options.push({
        key: specialization.id,
        text: `${specialization.code} — ${specialization.title}`,
      }));
      return options;
    }, []);
  }, [availableSpecializations, snapshot.domains]);
  const selectedProject = React.useMemo(
    () => projectId === undefined ? undefined : snapshot.projects.find((project) => project.id === projectId),
    [projectId, snapshot.projects],
  );
  const canSaveReferenceData = activeEmployees.length > 0 && activeDomains.length > 0 && activeSpecializations.length > 0;
  const canSave = isEdit || canSaveReferenceData;
  const selectedSpecializationCount = rows.length;

  const updateRow = (rowId: number, patch: Partial<Omit<ICapabilityFormRow, "id">>): void => {
    setRows((current) => current.map((row) => row.id === rowId ? { ...row, ...patch } : row));
  };

  const handleSpecializationChange = (_event: React.FormEvent<HTMLDivElement>, option?: IDropdownOption): void => {
    if (!option || option.itemType === DropdownMenuItemType.Header) return;
    const specializationId = Number(option.key);
    if (!Number.isInteger(specializationId) || specializationId <= 0) return;

    const selectedIds = new Set(rows.map((row) => row.specializationId).filter((id): id is number => id !== undefined));
    if (option.selected) selectedIds.add(specializationId);
    else selectedIds.delete(specializationId);

    const existingRows = new Map(rows.map((row) => [row.specializationId, row]));
    const nextRows: ICapabilityFormRow[] = [];
    specializationOptions.forEach((candidate) => {
      if (candidate.itemType === DropdownMenuItemType.Header || !selectedIds.has(Number(candidate.key))) return;
      const id = Number(candidate.key);
      const existing = existingRows.get(id);
      if (existing) {
        nextRows.push(existing);
        return;
      }
      const specialization = snapshot.specializations.find((item) => item.id === id);
      if (specialization) nextRows.push({
        id,
        domainId: specialization.domainId,
        specializationId: id,
        maxSupportLevel: UI_COMPATIBILITY_SUPPORT_LEVEL,
      });
    });
    setRows(nextRows);
    setErrors((current) => ({ ...current, specializationSelection: undefined }));
  };

  const removeRow = (rowId: number): void => {
    setRows((current) => current.filter((row) => row.id !== rowId));
    setErrors((current) => {
      const nextRows = { ...current.rows };
      delete nextRows[rowId];
      return { ...current, rows: nextRows };
    });
  };

  const handleSave = async (): Promise<void> => {
    const nextErrors = emptyErrors();
    if (!employeeId) nextErrors.employee = "Vui lòng chọn Nhân sự.";
    if (rows.length === 0) nextErrors.specializationSelection = "Vui lòng chọn ít nhất một Chuyên môn.";
    if (!region) nextErrors.region = "Vui lòng chọn Khu vực.";
    if (!effectiveFrom) nextErrors.effectiveFrom = "Vui lòng chọn Ngày bắt đầu hiệu lực.";
    if (effectiveTo && effectiveFrom && effectiveTo < effectiveFrom) {
      nextErrors.effectiveTo = "Ngày kết thúc không được trước ngày bắt đầu.";
    }

    rows.forEach((row) => {
      const rowErrors: ICapabilityRowErrors = {};
      if (!row.capabilityRole) rowErrors.role = "Vui lòng chọn Vai trò.";
      if (Object.keys(rowErrors).length > 0) nextErrors.rows[row.id] = rowErrors;
    });

    setErrors(nextErrors);
    const hasRowErrors = Object.keys(nextErrors.rows).length > 0;
    if (nextErrors.employee || nextErrors.specializationSelection || nextErrors.region || nextErrors.effectiveFrom || nextErrors.effectiveTo || hasRowErrors) return;
    if (!canSave || !employeeId || !region || !effectiveFrom) return;

    const validRows = rows.filter((row): row is ICapabilityFormRow & Required<Pick<ICapabilityFormRow, "domainId" | "specializationId" | "capabilityRole">> => (
      row.domainId !== undefined
      && row.specializationId !== undefined
      && row.capabilityRole !== undefined
    ));
    if (validRows.length !== rows.length) return;

    if (isEdit) {
      const row = validRows[0];
      if (!row) return;
      const draft: IEmployeeCapabilityDraft = {
        employeeId,
        specializationId: row.specializationId,
        region,
        maxSupportLevel: row.maxSupportLevel,
        capabilityRole: row.capabilityRole,
        projectId,
        effectiveFrom: toIsoDate(effectiveFrom),
        effectiveTo: effectiveTo ? toIsoDate(effectiveTo) : undefined,
        isActive,
      };
      if (await onSave(draft)) onDismiss();
      return;
    }

    const batchRows: readonly IEmployeeCapabilityBatchRowDraft[] = validRows.map((row) => ({
      domainId: row.domainId,
      specializationId: row.specializationId,
      maxSupportLevel: row.maxSupportLevel,
      capabilityRole: row.capabilityRole,
    }));
    const batchDraft: IEmployeeCapabilityBatchDraft = {
      employeeId,
      rows: batchRows,
      region,
      projectId,
      effectiveFrom: toIsoDate(effectiveFrom),
      effectiveTo: effectiveTo ? toIsoDate(effectiveTo) : undefined,
      isActive,
    };
    if (onSaveBatch) {
      if (await onSaveBatch(batchDraft)) onDismiss();
      return;
    }
    if (batchRows.length !== 1) return;
    const row = batchRows[0];
    if (await onSave({
      employeeId,
      specializationId: row.specializationId,
      region,
      maxSupportLevel: row.maxSupportLevel,
      capabilityRole: row.capabilityRole,
      projectId,
      effectiveFrom: batchDraft.effectiveFrom,
      effectiveTo: batchDraft.effectiveTo,
      isActive,
    })) onDismiss();
  };

  const validationSummary = [
    errors.employee,
    errors.specializationSelection,
    errors.region,
    errors.effectiveFrom,
    errors.effectiveTo,
    ...Object.keys(errors.rows).reduce<string[]>((messages, rowId) => {
      const rowErrors = errors.rows[Number(rowId)];
      return messages.concat(Object.values(rowErrors || {}).filter((message): message is string => !!message));
    }, []),
  ].filter((message): message is string => !!message);
  const submitLabel = isEdit
    ? "Lưu thay đổi"
    : selectedSpecializationCount > 0 ? `Thêm ${selectedSpecializationCount} năng lực` : "Thêm năng lực";
  const capabilityRowGridTemplate = isTabletOrSmaller
    ? isEdit ? "minmax(0, 1fr)" : "minmax(0, 1fr) 44px"
    : isEdit ? "minmax(220px, 1fr) 170px" : "minmax(220px, 1fr) 170px 44px";

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onDismiss}
      title={isEdit ? "Chỉnh sửa năng lực" : "Thêm năng lực"}
      headerIcon="PeopleAdd"
      width="wide"
      isBlocking={isSaving}
      closeOnOverlayClick={!isSaving}
      footer={(
        <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }} style={{ width: "100%" }}>
          <ModalSecondaryButton disabled={isSaving} onClick={onDismiss}>Hủy bỏ</ModalSecondaryButton>
          <ModalPrimaryButton disabled={isSaving || !canSave} loading={isSaving} onClick={() => void handleSave()}>
            {submitLabel}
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

        <div style={{
          padding: isMobile ? 10 : 12,
          border: "1px solid #e2e8f0",
          borderRadius: "8px",
          backgroundColor: "#f8fafc",
        }}>
          <Stack horizontal horizontalAlign="space-between" verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <Stack tokens={{ childrenGap: 2 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}>Chọn chuyên môn</span>
              <span style={{ fontSize: 12, color: "#64748b" }}>
                Có thể chọn nhiều chuyên môn theo từng Lĩnh vực; Vai trò được cấu hình riêng bên dưới.
              </span>
            </Stack>
          </Stack>

          <Dropdown
            label="Chuyên môn"
            required
            multiSelect
            selectedKeys={rows
              .map((row) => row.specializationId)
              .filter((id): id is number => id !== undefined)}
            options={specializationOptions}
            disabled={isEdit || isSaving || activeSpecializations.length === 0}
            errorMessage={errors.specializationSelection}
            placeholder="Chọn một hoặc nhiều chuyên môn"
            styles={SPECIALIZATION_DROPDOWN_STYLES}
            calloutProps={{
              className: "adm-dropdown-callout",
              calloutMaxHeight: 280,
              preventDismissOnScroll: true,
            }}
            onRenderTitle={(options) => options && options.length > 0
              ? <span>Đã chọn {options.length} chuyên môn</span>
              : null}
            onChange={handleSpecializationChange}
          />

          <div
            data-testid="capability-selection-list"
            role="region"
            aria-label="Danh sách chuyên môn đã chọn"
            style={{
              marginTop: 10,
              maxHeight: isMobile ? 360 : 320,
              overflowY: "auto",
              paddingRight: 2,
            }}
          >
            {rows.length === 0 ? (
              <div style={{
                padding: "12px 10px",
                border: "1px dashed #cbd5e1",
                borderRadius: "7px",
                backgroundColor: "#ffffff",
                color: "#64748b",
                fontSize: 12,
              }}>
                Chưa chọn chuyên môn nào. Hãy chọn một hoặc nhiều chuyên môn ở trên.
              </div>
            ) : rows.map((row) => {
              const rowErrors = errors.rows[row.id] || {};
              const specialization = row.specializationId === undefined
                ? undefined
                : snapshot.specializations.find((item) => item.id === row.specializationId);
              const domain = specialization
                ? snapshot.domains.find((item) => item.id === specialization.domainId)
                : undefined;
              return (
                <div
                  key={row.id}
                  data-testid="capability-selection-row"
                  style={{
                    marginBottom: 8,
                    padding: isMobile ? 10 : 12,
                    border: "1px solid #dbe4ee",
                    borderRadius: "7px",
                    backgroundColor: "#ffffff",
                  }}
                >
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: capabilityRowGridTemplate,
                    gap: 10,
                    alignItems: "end",
                  }}>
                    <div style={{
                      minWidth: 0,
                      gridColumn: isTabletOrSmaller ? "1 / -1" : undefined,
                    }}>
                      <div style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        fontSize: 13,
                        fontWeight: 600,
                        color: "#1e293b",
                      }} title={specialization ? `${specialization.code} — ${specialization.title}` : undefined}>
                        {specialization ? `${specialization.code} — ${specialization.title}` : "Chuyên môn không xác định"}
                      </div>
                      <div style={{ marginTop: 3, fontSize: 12, color: "#64748b" }}>
                        {domain?.title || "Lĩnh vực không xác định"}
                      </div>
                    </div>
                    <Dropdown
                      label="Vai trò"
                      required
                      selectedKey={row.capabilityRole}
                      options={EMPLOYEE_CAPABILITY_ROLES.map((value) => ({ key: value, text: ROLE_LABELS[value] }))}
                      disabled={isEdit || isSaving}
                      errorMessage={rowErrors.role}
                      placeholder="Chọn vai trò"
                      styles={FORM_DROPDOWN_STYLES}
                      onChange={(_, option) => updateRow(row.id, { capabilityRole: option?.key as EmployeeCapabilityRole })}
                    />
                    {!isEdit && (
                      <IconButton
                        iconProps={{ iconName: "Delete" }}
                        title="Xóa chuyên môn đã chọn"
                        ariaLabel={`Xóa ${specialization?.title || "chuyên môn"}`}
                        disabled={isSaving}
                        styles={REMOVE_ROW_STYLES}
                        onClick={() => removeRow(row.id)}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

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
    </SidePanel>
  );
};
