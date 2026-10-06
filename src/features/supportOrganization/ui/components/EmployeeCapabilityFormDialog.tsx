import * as React from "react";
import { keyframes, mergeStyles } from '@fluentui/react';
import { Checkbox, DefaultButton, Dropdown, IconButton, MessageBar, MessageBarType, Stack } from "@fluentui/react";
import { ModalPrimaryButton, ModalSecondaryButton, SidePanel } from "@core/ui";
import DateField from "@core/ui/DateField/DateField";
import { useIsMobile } from "@core/hooks";
import { EMPLOYEE_CAPABILITY_REGIONS, type EmployeeCapabilityRegion, type IEmployeeCapability,
  type IEmployeeCapabilityBatchDraft, type IEmployeeCapabilityDraft, type IEmployeeCapabilitySnapshot } from "../../domain/models/EmployeeCapability";
import { isoToDisplayDate, displayDateToUtcIso, displayDateToIso, isValidDisplayDate } from "../helpers/capabilityDateHelpers";
import { AdmEmployeePicker } from "./AdmEmployeePicker";
import { EmployeeCapabilityRowFields, CAPABILITY_DROPDOWN_STYLES, type ICapabilityFormRow, type ICapabilityRowErrors } from "./EmployeeCapabilityRowFields";

interface IFieldErrors {
  employee?: string; selection?: string; region?: string; effectiveFrom?: string; effectiveTo?: string;
  rows: Record<number, ICapabilityRowErrors>;
}
const emptyErrors = (): IFieldErrors => ({ rows: {} });
const capabilityRowEnter = keyframes({
  '0%': { opacity: 0, transform: 'translateY(12px) scale(0.98)' },
  '100%': { opacity: 1, transform: 'translateY(0) scale(1)' },
});
const capabilityRowEnterClass = mergeStyles({
  animationName: capabilityRowEnter,
  animationDuration: '240ms',
  animationTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
  animationFillMode: 'both',
  willChange: 'transform, opacity',
  selectors: { '@media (prefers-reduced-motion: reduce)': { animation: 'none' } },
});
export interface IEmployeeCapabilityFormInitialValues {
  readonly employeeId?: number;
  readonly domainId?: number;
  readonly specializationIds?: readonly number[];
  readonly region?: EmployeeCapabilityRegion;
}
export interface IEmployeeCapabilityFormDialogProps {
  readonly isOpen: boolean; readonly snapshot: IEmployeeCapabilitySnapshot;
  readonly item?: IEmployeeCapability; readonly initialValues?: IEmployeeCapabilityFormInitialValues;
  readonly isSaving: boolean; readonly errorMessage?: string;
  onDismiss(): void;
  onSave(draft: IEmployeeCapabilityDraft): Promise<boolean>;
  onSaveBatch?(draft: IEmployeeCapabilityBatchDraft): Promise<boolean>;
}

export const EmployeeCapabilityFormDialog: React.FC<IEmployeeCapabilityFormDialogProps> = ({
  isOpen, snapshot, item, initialValues, isSaving, errorMessage, onDismiss, onSave, onSaveBatch,
}) => {
  const isEdit = !!item;
  const isMobile = useIsMobile();
  const nextRowId = React.useRef(1);
  const animatedRowIds = React.useRef(new Set<number>());
  const lastAddedRowId = React.useRef<number>();
  const [employeeIds, setEmployeeIds] = React.useState<readonly number[]>([]);
  const [rows, setRows] = React.useState<readonly ICapabilityFormRow[]>([]);
  const [region, setRegion] = React.useState<EmployeeCapabilityRegion>();
  const [effectiveFrom, setEffectiveFrom] = React.useState("");
  const [effectiveTo, setEffectiveTo] = React.useState("");
  const [isActive, setIsActive] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errors, setErrors] = React.useState<IFieldErrors>(emptyErrors);
  const initialSpecializationKey = (initialValues?.specializationIds || []).join(',');
  const initialRows = React.useMemo<readonly ICapabilityFormRow[]>(() => {
    if (item) return [{ id: 1, domainId: item.domainId, specializationId: item.specializationId,
      technologyId: item.technologyId, maxSupportLevel: item.maxSupportLevel }];
    const requested = new Set(initialSpecializationKey.split(',').map(Number));
    const selected = snapshot.specializations.filter((spec) => requested.has(spec.id) && spec.isActive
      && snapshot.domains.some((domain) => domain.id === spec.domainId && domain.isActive));
    if (selected.length) return selected.map((spec, index) => ({ id: index + 1, domainId: spec.domainId,
      specializationId: spec.id, maxSupportLevel: 'L1' }));
    const domainId = snapshot.domains.find((domain) => domain.id === initialValues?.domainId && domain.isActive)?.id;
    return [{ id: 1, domainId, maxSupportLevel: 'L1' }];
  }, [item, initialSpecializationKey, initialValues?.domainId, snapshot.domains, snapshot.specializations]);
  React.useEffect(() => {
    if (!isOpen) return;
    const initialEmployeeId = item?.employeeId ?? initialValues?.employeeId;
    setEmployeeIds(initialEmployeeId !== undefined ? [initialEmployeeId] : []);
    animatedRowIds.current.clear();
    setRows(initialRows); nextRowId.current = initialRows.length + 1;
    setRegion(item?.region ?? initialValues?.region);
    setEffectiveFrom(isoToDisplayDate(item?.effectiveFrom)); setEffectiveTo(isoToDisplayDate(item?.effectiveTo));
    setIsActive(item?.isActive !== false); setErrors(emptyErrors());
  }, [isOpen, item, initialRows, initialValues?.employeeId, initialValues?.region]);

  const activeDomains = snapshot.domains.filter((domain) => domain.isActive);
  const activeEmployees = snapshot.employees.filter((employee) => employee.isActive);
  const employeeOptions = isEdit ? snapshot.employees.filter((employee) => employee.isActive || employee.id === employeeIds[0]) : activeEmployees;
  const canSave = (isEdit || activeEmployees.length > 0) && activeDomains.length > 0
    && rows.length > 0 && rows.every((row) => activeDomains.some((domain) => domain.id === row.domainId));
  const updateRow = (id: number, patch: Partial<Omit<ICapabilityFormRow, 'id'>>): void => {
    setRows((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row));
    setErrors((current) => ({ ...current, selection: undefined, rows: { ...current.rows, [id]: {} } }));
  };
  const handleSave = async (): Promise<void> => {
    if (isSaving || isSubmitting) return;
    const next = emptyErrors();
    if (!employeeIds.length) next.employee = isEdit ? 'Vui lòng chọn Nhân sự.' : 'Vui lòng chọn ít nhất một nhân sự.';
    else if (employeeIds.some((id) => !employeeOptions.some((employee) => employee.id === id))) next.employee = 'Vui lòng chọn Nhân sự.';
    if (!rows.length) next.selection = 'Vui lòng thêm ít nhất một năng lực.';
    if (!region || !EMPLOYEE_CAPABILITY_REGIONS.includes(region)) next.region = 'Vui lòng chọn Khu vực.';
    if (!effectiveFrom.trim()) next.effectiveFrom = 'Vui lòng chọn Ngày bắt đầu hiệu lực.';
    else if (!isValidDisplayDate(effectiveFrom)) next.effectiveFrom = 'Ngày bắt đầu hiệu lực không đúng định dạng (dd/mm/yyyy).';
    if (effectiveTo.trim() && !isValidDisplayDate(effectiveTo)) next.effectiveTo = 'Ngày kết thúc hiệu lực không đúng định dạng (dd/mm/yyyy).';
    else if (effectiveTo.trim() && isValidDisplayDate(effectiveFrom)
      && displayDateToIso(effectiveTo)! < displayDateToIso(effectiveFrom)!) next.effectiveTo = 'Ngày kết thúc không được trước ngày bắt đầu.';
    const scopes = new Set<string>();
    rows.forEach((row) => {
      const rowErrors: ICapabilityRowErrors = {};
      const domain = snapshot.domains.find((entry) => entry.id === row.domainId);
      const spec = snapshot.specializations.find((entry) => entry.id === row.specializationId);
      const tech = snapshot.technologies?.find((entry) => entry.id === row.technologyId);
      if (!domain || (!isEdit && !domain.isActive)) rowErrors.domain = 'Vui lòng chọn Lĩnh vực đang hoạt động.';
      if (row.specializationId !== undefined && (!spec || spec.domainId !== row.domainId || (!isEdit && !spec.isActive))) rowErrors.specialization = 'Chọn Chuyên môn thuộc Lĩnh vực đã chọn.';
      if (row.technologyId !== undefined && (!tech || !spec || tech.specializationId !== spec.id || (!isEdit && !tech.isActive))) rowErrors.technology = 'Chọn Công nghệ thuộc Chuyên môn đã chọn.';
      const scope = `${row.domainId}:${row.specializationId ?? ''}:${row.technologyId ?? ''}`;
      if (scopes.has(scope)) next.selection = 'Không thể chọn trùng năng lực trong cùng một lần tạo.';
      scopes.add(scope);
      if (Object.keys(rowErrors).length) next.rows[row.id] = rowErrors;
    });
    setErrors(next);
    if (next.employee || next.selection || next.region || next.effectiveFrom || next.effectiveTo || Object.keys(next.rows).length) return;
    const start = displayDateToUtcIso(effectiveFrom);
    if (!canSave || !employeeIds.length || !region || !start) return;
    const commonDraft = { region, effectiveFrom: start,
      effectiveTo: effectiveTo.trim() ? displayDateToUtcIso(effectiveTo) : undefined, isActive,
      rows: rows.map((row) => ({ domainId: row.domainId!, specializationId: row.specializationId,
        technologyId: row.technologyId, maxSupportLevel: row.maxSupportLevel })) };
    setIsSubmitting(true);
    try {
      if (!isEdit && onSaveBatch) {
        for (const employeeId of employeeIds) {
          const draft: IEmployeeCapabilityBatchDraft = { employeeId, ...commonDraft };
          if (!(await onSaveBatch(draft))) return;
        }
        onDismiss();
      } else if (commonDraft.rows.length === 1) {
        const { rows: singleRows, ...common } = commonDraft;
        if (await onSave({ employeeId: employeeIds[0]!, ...common, ...singleRows[0] })) onDismiss();
      }
    } finally {
      setIsSubmitting(false);
    }
  };
  const summary = [errors.employee, errors.selection, errors.region, errors.effectiveFrom, errors.effectiveTo,
    ...Object.values(errors.rows).flatMap((row) => Object.values(row))].filter(Boolean);
  const totalBatchCount = employeeIds.length * rows.length;
  return <SidePanel isOpen={isOpen} onClose={onDismiss} title={isEdit ? 'Chỉnh sửa năng lực' : 'Thêm năng lực'}
    headerIcon="PeopleAdd" width="extra-wide" allowFullscreen isBlocking={isSaving} closeOnOverlayClick={!isSaving}
    footer={<Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }} style={{ width: '100%' }}>
      <ModalSecondaryButton disabled={isSaving || isSubmitting} onClick={onDismiss}>Hủy bỏ</ModalSecondaryButton>
      <ModalPrimaryButton disabled={isSaving || isSubmitting || !canSave} loading={isSaving || isSubmitting} onClick={() => void handleSave()}>
        {isEdit ? 'Lưu thay đổi' : totalBatchCount > 1 ? `Thêm ${totalBatchCount} năng lực` : 'Thêm năng lực'}
      </ModalPrimaryButton>
    </Stack>}>
    <Stack tokens={{ childrenGap: 14 }} style={{ paddingTop: 4 }}>
      {(errorMessage || summary.length > 0) && <MessageBar messageBarType={MessageBarType.error} role="alert">{errorMessage || summary.join(' ')}</MessageBar>}
      {!canSave && <MessageBar messageBarType={MessageBarType.warning}>Chưa có đủ dữ liệu Nhân sự và Lĩnh vực đang hoạt động để tạo năng lực.</MessageBar>}
      {isEdit
        ? <AdmEmployeePicker label="Nhân sự" required value={employeeIds[0]} employees={employeeOptions}
            disabled errorMessage={errors.employee} placeholder="Chọn nhân sự"
            onChange={(id) => setEmployeeIds(id !== undefined ? [id] : [])} />
        : <AdmEmployeePicker label="Nhân sự" required multiple values={employeeIds} employees={employeeOptions}
            disabled={isSaving || activeEmployees.length === 0} errorMessage={errors.employee}
            placeholder="Chọn nhân sự" onChangeMultiple={setEmployeeIds} />}
      <div style={{ fontSize: 12, color: '#475569' }}>Có thể lưu chỉ với Lĩnh vực và khai báo thêm Chuyên môn, Công nghệ khi đã xác định.</div>
      <div data-testid="capability-selection-list" role="region" aria-label="Danh sách năng lực" style={{ minWidth: 0 }}>
        {rows.map((row, index) => <div key={row.id} data-testid="capability-selection-row"
          ref={(el) => {
            if (el && lastAddedRowId.current === row.id) {
              lastAddedRowId.current = undefined;
              el.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
            }
          }}
          className={animatedRowIds.current.has(row.id) ? capabilityRowEnterClass : undefined}
          style={{ border: '1px solid #dbe4ee', borderRadius: 8, padding: isMobile ? 10 : 14, marginBottom: 12, backgroundColor: '#f8fafc', minWidth: 0 }}>
          <Stack horizontal horizontalAlign="space-between" verticalAlign="center" style={{ marginBottom: 8 }}>
            <strong style={{ fontSize: 13 }}>Năng lực {index + 1}</strong>
            {!isEdit && rows.length > 1 && <IconButton iconProps={{ iconName: 'Delete' }} ariaLabel={`Xóa năng lực ${index + 1}`}
              disabled={isSaving} styles={{ root: { width: 44, height: 44, color: '#dc2626', border: '1px solid #fecaca', background: '#fff' } }}
              onClick={() => { setRows((current) => current.filter((entry) => entry.id !== row.id)); setErrors(emptyErrors()); }} />}
          </Stack>
          <EmployeeCapabilityRowFields row={row} snapshot={snapshot} disabled={isEdit || isSaving}
            errors={errors.rows[row.id] || {}} onChange={(patch) => updateRow(row.id, patch)} />
        </div>)}
        {!isEdit && onSaveBatch && <DefaultButton text="Thêm dòng năng lực" iconProps={{ iconName: 'Add' }} disabled={isSaving}
          styles={{
            root: { height: isMobile ? 44 : 40, width: isMobile ? '100%' : 'auto', padding: '0 16px',
              borderRadius: 8, border: '1px solid #0078d4', background: '#fff', color: '#0078d4',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)', marginTop: 4, marginBottom: 4 },
            rootHovered: { background: '#f0f7ff', borderColor: '#005a9e', color: '#005a9e',
              boxShadow: '0 2px 4px rgba(0, 120, 212, 0.15)' },
            rootPressed: { background: '#deecf9', borderColor: '#004578', color: '#004578' },
            rootDisabled: { background: '#f3f2f1', borderColor: '#c8c6c4', color: '#a19f9d', boxShadow: 'none' },
            icon: { fontSize: 16, marginRight: 8 }, label: { fontWeight: 600, margin: 0 },
          }}
          onClick={() => {
            const id = nextRowId.current++;
            animatedRowIds.current.add(id);
            lastAddedRowId.current = id;
            setRows((current) => [...current, { id, maxSupportLevel: 'L1' }]);
          }} />}
      </div>
      <Dropdown label="Khu vực" required selectedKey={region} options={EMPLOYEE_CAPABILITY_REGIONS.map((value) => ({ key: value, text: value }))}
        disabled={isEdit || isSaving} errorMessage={errors.region} placeholder="Chọn khu vực" styles={CAPABILITY_DROPDOWN_STYLES}
        onChange={(_, option) => setRegion(option?.key as EmployeeCapabilityRegion)} />
      <DateField label="Ngày bắt đầu hiệu lực" required value={effectiveFrom} disabled={isSaving} error={errors.effectiveFrom}
        onChange={(value) => { setEffectiveFrom(value); setErrors((current) => ({ ...current, effectiveFrom: undefined })); }} />
      <DateField label="Ngày kết thúc hiệu lực" value={effectiveTo} disabled={isSaving} error={errors.effectiveTo}
        onChange={(value) => { setEffectiveTo(value); setErrors((current) => ({ ...current, effectiveTo: undefined })); }} />
      <Checkbox label="Đang hoạt động" checked={isActive} disabled={isSaving} onChange={(_, checked) => setIsActive(checked === true)} />
    </Stack>
  </SidePanel>;
};
