import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { canPerformSupportAction, type ISupportAccess } from "@features/supportAccess";
import {
  formatSupportDataAccessMessage,
  SUPPORT_LEVELS,
  SUPPORT_REGIONS,
  type SupportLevel,
  type SupportRegion,
} from "@features/supportCore";

import {
  SUPPORT_ORGANIZATION_ROLES,
  type ISupportOrganizationRepository,
  type ISupportStaff,
  type ISupportStaffDraft,
  type SupportOrganizationRole,
} from "../models/ISupportOrganization";
import { useSupportOrganizationVM } from "../viewmodels/useSupportOrganizationVM";

const createEmptyDraft = (): ISupportStaffDraft => ({
  employeeKey: "",
  organizationRole: "SupportEngineer",
  supportedRegions: [],
  isActive: true,
  effectiveFrom: new Date(),
});

export interface ISupportOrganizationPageProps {
  actor: ISupportAccess;
  repository: ISupportOrganizationRepository;
}

const formatDate = (value: Date): string => value.toISOString().slice(0, 10);
const parseDate = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

export const SupportOrganizationPage: React.FC<ISupportOrganizationPageProps> = ({ actor, repository }) => {
  const vm = useSupportOrganizationVM({ actor, repository });
  const [draft, setDraft] = React.useState<ISupportStaffDraft>(createEmptyDraft);
  const [editingId, setEditingId] = React.useState<number>();
  const canManage = canPerformSupportAction(actor, "ManageSupportOrganization");

  const toggleRegion = (region: SupportRegion): void => {
    setDraft((current) => ({
      ...current,
      supportedRegions: current.supportedRegions.indexOf(region) >= 0
        ? current.supportedRegions.filter((item) => item !== region)
        : [...current.supportedRegions, region],
    }));
  };

  const edit = (staff: ISupportStaff): void => {
    setEditingId(staff.id);
    setDraft({
      employeeKey: staff.employeeKey,
      organizationRole: staff.organizationRole,
      supportLevel: staff.supportLevel,
      supportedRegions: staff.supportedRegions,
      isActive: staff.isActive,
      effectiveFrom: staff.effectiveFrom,
      effectiveTo: staff.effectiveTo,
      note: staff.note,
    });
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (await vm.saveStaff(draft, editingId)) {
      setDraft(createEmptyDraft());
      setEditingId(undefined);
    }
  };

  return (
    <PageLayout
      title="Tổ chức HTKT"
      description="Đồng bộ nhân sự TTTK từ HRM và chỉ định nhân sự tham gia hỗ trợ kỹ thuật."
      actions={canManage ? <button type="button" aria-label="Đồng bộ nhân sự TTTK" disabled={vm.isSynchronizing} onClick={() => { void vm.synchronize(); }}>{vm.isSynchronizing ? "Đang đồng bộ..." : "Đồng bộ HRM"}</button> : undefined}
    >
      {vm.error && <PageState kind="error" message={vm.error} />}
      {!canManage && <PageState kind="error" message={formatSupportDataAccessMessage("Tổ chức HTKT")} />}
      {vm.isLoading ? <PageState kind="loading" message="Đang tải tổ chức HTKT." /> : (
        <>
          <section aria-labelledby="hrm-directory-title">
            <h2 id="hrm-directory-title">Nhân sự TTTK từ HRM</h2>
            {vm.directory.length === 0 ? <PageState kind="empty" message="Chưa có nhân sự TTTK đã đồng bộ." /> : <ul>{vm.directory.map((employee) => (
              <li key={employee.employeeKey} data-hrm-employee={employee.employeeKey}>
                {employee.displayName} · {employee.email} · {employee.departments.map((department) => department.name).join(", ")} · {employee.syncState}
              </li>
            ))}</ul>}
          </section>
          {canManage && <section aria-labelledby="staff-allocation-title">
            <h2 id="staff-allocation-title">Phân bổ nhân sự HTKT</h2>
            <form onSubmit={(event) => { void submit(event); }}>
              <label>Nhân sự
                <select aria-label="Nhân sự TTTK" required value={draft.employeeKey} disabled={editingId !== undefined} onChange={(event) => setDraft((current) => ({ ...current, employeeKey: event.target.value }))}>
                  <option value="" disabled>Chọn nhân sự</option>
                  {vm.directory.filter((employee) => employee.isInTttk && employee.syncState === "Synced").map((employee) => <option key={employee.employeeKey} value={employee.employeeKey}>{employee.displayName} · {employee.email}</option>)}
                </select>
              </label>
              <label>Vai trò
                <select aria-label="Vai trò HTKT" value={draft.organizationRole} onChange={(event) => setDraft((current) => ({ ...current, organizationRole: event.target.value as SupportOrganizationRole }))}>
                  {SUPPORT_ORGANIZATION_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                </select>
              </label>
              <label>Level
                <select aria-label="Level HTKT" value={draft.supportLevel || ""} onChange={(event) => setDraft((current) => ({ ...current, supportLevel: event.target.value ? event.target.value as SupportLevel : undefined }))}>
                  <option value="">Không áp dụng</option>
                  {SUPPORT_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <fieldset><legend>Vùng hỗ trợ</legend>{SUPPORT_REGIONS.map((region) => <label key={region}><input type="checkbox" checked={draft.supportedRegions.indexOf(region) >= 0} onChange={() => toggleRegion(region)} />{region}</label>)}</fieldset>
              <label>Hiệu lực từ<input aria-label="Hiệu lực từ" required type="date" value={formatDate(draft.effectiveFrom)} onChange={(event) => setDraft((current) => ({ ...current, effectiveFrom: parseDate(event.target.value) }))} /></label>
              <label>Hiệu lực đến<input aria-label="Hiệu lực đến" type="date" value={draft.effectiveTo ? formatDate(draft.effectiveTo) : ""} onChange={(event) => setDraft((current) => ({ ...current, effectiveTo: event.target.value ? parseDate(event.target.value) : undefined }))} /></label>
              <label>Đang tham gia HTKT<input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft((current) => ({ ...current, isActive: event.target.checked }))} /></label>
              <label>Ghi chú<textarea value={draft.note || ""} onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))} /></label>
              <button type="submit" disabled={vm.isSaving}>{editingId ? "Cập nhật phân bổ" : "Phân bổ HTKT"}</button>
            </form>
            {vm.staff.length === 0 ? <PageState kind="empty" message="Chưa có nhân sự được phân bổ HTKT." /> : <ul>{vm.staff.map((staff) => <li key={staff.id} data-support-staff={staff.employeeKey}>{staff.displayNameSnapshot} · {staff.organizationRole} · {staff.supportLevel || "-"} · {staff.supportedRegions.join(", ")} · {staff.isActive ? "Active" : "Inactive"}<button type="button" onClick={() => edit(staff)}>Sửa</button></li>)}</ul>}
          </section>}
        </>
      )}
    </PageLayout>
  );
};
