import * as React from "react";
import ActionButton from "@core/ui/buttons/ActionButton";
import DateField from "@core/ui/DateField/DateField";
import { InlineAlert } from "@core/ui/InlineAlert";
import { ConfirmDialog } from "@core/ui/fields";
import DropdownField from "../FeatureDropdownField2";
import type { useDeviceSupportPeriods } from "../../viewmodels/useDeviceSupportPeriods";

export interface IDeviceSupportPeriodEditorProps {
  vm: ReturnType<typeof useDeviceSupportPeriods>;
  deviceId?: number;
  projectOptions: { value: string; label: string }[];
  columns: string;
  disabled: boolean;
  projectsError?: string;
  onRetryProjects?: () => void;
}
const dateInput = (value: string): string => value ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : "";
const toIsoDate = (value: string): string => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
};

export const DeviceSupportPeriodEditor: React.FC<IDeviceSupportPeriodEditorProps> = ({ vm, deviceId, projectOptions,
  columns, disabled, projectsError, onRetryProjects }) => {
  const locked = disabled || vm.saving;
  return <section aria-label="Thời hạn hỗ trợ của hãng/nhà cung cấp" style={{ borderTop: "1px solid #e1e5eb", paddingTop: 16, marginTop: 16 }}>
    <h3 style={{ fontSize: 16, margin: "0 0 12px" }}>Thời hạn hỗ trợ hãng</h3>
    {vm.loading && <div role="status">Đang tải thời hạn hỗ trợ...</div>}
    {vm.error && <div><InlineAlert type="error" message={vm.error} /><ActionButton label="Tải lại" iconName="Refresh" variant="ghost" disabled={locked} onClick={() => { void vm.reload(); }} /></div>}
    {!vm.canManage && !vm.loading && !vm.error && vm.periods.length === 0 && <p>Chưa có thời hạn hỗ trợ.</p>}
    {vm.periods.map(period => <div key={period.id} style={{ border: "1px solid #e1e5eb", borderRadius: 6, padding: 12, marginBottom: 8 }}>
      <div style={{ display: "grid", gridTemplateColumns: columns, gap: 8 }}>
        <div><strong>Dự án:</strong> {period.projectName || period.projectCode || `#${period.projectId}`}</div>
        <div><strong>PO:</strong> {period.poCode || "Chưa có PO"}</div>
        <div><strong>Bắt đầu:</strong> {dateInput(period.supportStartAt || "") || "Chưa có ngày"}</div>
        <div><strong>Kết thúc:</strong> {dateInput(period.supportEndAt || "") || "Chưa có ngày"}</div>
      </div>
      {vm.canManage && <ActionButton label="Sửa khoảng hỗ trợ" iconName="Edit" variant="ghost" disabled={locked || vm.loading} onClick={() => vm.edit(period)} />}
    </div>)}
    {vm.draft ? <div>
      {projectsError && <div><InlineAlert type="error" message={projectsError} /><ActionButton label="Tải lại dự án" variant="ghost" iconName="Refresh" onClick={onRetryProjects} /></div>}
      {vm.poError && <div><InlineAlert type="error" message={vm.poError} /><ActionButton label="Tải lại PO" variant="ghost" iconName="Refresh" onClick={vm.retryPos} /></div>}
      {vm.poLoading && <div role="status">Đang tải PO...</div>}
      <div data-testid="device-support-period-fields" style={{ display: "grid", gridTemplateColumns: columns, gap: 16 }}>
        <DropdownField label="Dự án" required searchable value={vm.draft.projectId} options={projectOptions} error={vm.fieldErrors.projectId}
          disabled={locked || vm.draft.id !== undefined} onChange={value => vm.setDraft(current => current && ({ ...current, projectId: value, projectPoId: "" }))} />
        <DropdownField label="PO (không bắt buộc)" searchable value={vm.draft.projectPoId}
          options={[{ value: "", label: "Chưa có PO" }, ...vm.pos.filter(po => po.status === "Active" || po.id === Number(vm.draft?.projectPoId)).map(po => ({ value: String(po.id), label: po.poCode }))]}
          disabled={locked || vm.draft.id !== undefined || !vm.draft.projectId || vm.poLoading || Boolean(vm.poError)}
          onChange={value => vm.setDraft(current => current && ({ ...current, projectPoId: value }))} />
        <DateField label="Bắt đầu hỗ trợ hãng" value={dateInput(vm.draft.supportStartAt)} disabled={locked} error={vm.fieldErrors.supportStartAt}
          onChange={value => vm.setDraft(current => current && ({ ...current, supportStartAt: toIsoDate(value) }))} />
        <DateField label="Kết thúc hỗ trợ hãng" value={dateInput(vm.draft.supportEndAt)} disabled={locked} error={vm.fieldErrors.supportEndAt}
          onChange={value => vm.setDraft(current => current && ({ ...current, supportEndAt: toIsoDate(value) }))} />
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        {deviceId ? <ActionButton label={vm.saving ? "Đang lưu..." : "Lưu khoảng hỗ trợ"} iconName="Save" variant="full"
          disabled={locked || vm.loading || !vm.hasPending} onClick={vm.requestSave} /> : null}
        {vm.hasPending && <ActionButton label={vm.draft.id ? "Nhập khoảng mới" : "Xóa nội dung"} iconName="Clear" variant="ghost" disabled={locked} onClick={vm.cancel} />}
      </div>
    </div> : null}
    <ConfirmDialog open={vm.isConfirmationOpen} title="Xác nhận cập nhật thời hạn hỗ trợ"
      subText="Thay đổi này ảnh hưởng đến cảnh báo và thời hạn hỗ trợ của thiết bị trong dự án/PO. Bạn muốn lưu thay đổi?"
      confirmLabel="Lưu thay đổi" cancelLabel="Hủy" onConfirm={vm.confirmSave} onCancel={vm.cancelConfirmation} />
  </section>;
};
