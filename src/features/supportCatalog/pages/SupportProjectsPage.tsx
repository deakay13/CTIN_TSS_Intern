import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { SUPPORT_REGIONS, type SupportRegion } from "@features/supportCore";

import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportCatalogManagement, ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import SupportProjectService from "../services/SupportProjectService";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";

export interface ISupportProjectsPageProps {
  projects?: readonly ISupportProject[];
  catalog?: ISupportCatalogManagement;
}

interface IProjectFormValues {
  code: string;
  customerName: string;
  owningRegion: "" | SupportRegion;
  customerServiceStartAt: string;
  customerServiceEndAt: string;
  isActive: boolean;
}

const EMPTY_DRAFT: IProjectFormValues = { code: "", customerName: "", owningRegion: "", customerServiceStartAt: "", customerServiceEndAt: "", isActive: true };
const toDateValue = (date: Date): string => date.toISOString().slice(0, 10);

const ReadOnlyProjects: React.FC<{ projects: readonly ISupportProject[] }> = ({ projects }) => (
  <PageLayout title="Hợp đồng hỗ trợ">
    <ul>{projects.map((project) => <li key={project.id}>{project.code} · {project.customerName}</li>)}</ul>
    {projects.length === 0 && <PageState kind="empty" message="Chưa có hợp đồng hỗ trợ trong phạm vi của bạn." />}
  </PageLayout>
);

const ManagedProjects: React.FC<{ catalog: ISupportCatalogManagement }> = ({ catalog }) => {
  const service = React.useMemo(() => new SupportProjectService(catalog), [catalog]);
  const editor = React.useMemo(() => ({ list: () => catalog.listProjects(), save: (draft: ISupportProjectDraft, id?: number) => service.save(draft, id) }), [catalog, service]);
  const vm = useCatalogEditorVM(editor);
  const [draft, setDraft] = React.useState<IProjectFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!draft.owningRegion || !draft.customerServiceStartAt || !draft.customerServiceEndAt) {
      setFormError("Chọn vùng phụ trách và đầy đủ thời hạn dịch vụ.");
      return;
    }
    setFormError(undefined);
    const saved = await vm.save({
      code: draft.code, customerName: draft.customerName, owningRegion: draft.owningRegion,
      customerServiceStartAt: new Date(`${draft.customerServiceStartAt}T00:00:00.000Z`),
      customerServiceEndAt: new Date(`${draft.customerServiceEndAt}T00:00:00.000Z`), isActive: draft.isActive,
    }, editingId);
    if (saved) { setDraft(EMPTY_DRAFT); setEditingId(undefined); }
  };
  const edit = (project: ISupportProject): void => {
    setDraft({ code: project.code, customerName: project.customerName, owningRegion: project.owningRegion, customerServiceStartAt: toDateValue(project.customerServiceStartAt), customerServiceEndAt: toDateValue(project.customerServiceEndAt), isActive: project.isActive });
    setEditingId(project.id);
  };

  return <PageLayout title="Hợp đồng hỗ trợ" description="Mỗi hợp đồng khai báo vùng chịu trách nhiệm và thời hạn hỗ trợ rõ ràng.">
    <form onSubmit={(event) => { void submit(event); }}>
      <label>Mã <input required value={draft.code} onChange={(event) => setDraft((current) => ({ ...current, code: event.target.value }))} /></label>
      <label>Khách hàng <input required value={draft.customerName} onChange={(event) => setDraft((current) => ({ ...current, customerName: event.target.value }))} /></label>
      <label>Vùng <select data-project-region={draft.owningRegion} value={draft.owningRegion} onChange={(event) => setDraft((current) => ({ ...current, owningRegion: event.target.value as SupportRegion }))}><option value="">Chọn vùng</option>{SUPPORT_REGIONS.map((region) => <option key={region} value={region}>{region}</option>)}</select></label>
      <label>Bắt đầu <input required type="date" value={draft.customerServiceStartAt} onChange={(event) => setDraft((current) => ({ ...current, customerServiceStartAt: event.target.value }))} /></label>
      <label>Kết thúc <input required type="date" value={draft.customerServiceEndAt} onChange={(event) => setDraft((current) => ({ ...current, customerServiceEndAt: event.target.value }))} /></label>
      <label>Đang áp dụng <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft((current) => ({ ...current, isActive: event.target.checked }))} /></label>
      <button type="submit" disabled={vm.isSaving}>{editingId ? "Cập nhật hợp đồng" : "Tạo hợp đồng"}</button>
    </form>
    {(formError || vm.error) && <PageState kind="error" message={formError || vm.error || ""} />}
    {vm.isLoading ? <PageState kind="loading" message="Đang tải hợp đồng hỗ trợ." /> : vm.records.length === 0 ? <PageState kind="empty" message="Chưa có hợp đồng hỗ trợ trong phạm vi của bạn." /> : <ul>{vm.records.map((project) => <li key={project.id}>{project.code} · {project.customerName} <button type="button" onClick={() => edit(project)}>Sửa</button></li>)}</ul>}
  </PageLayout>;
};

export const SupportProjectsPage: React.FC<ISupportProjectsPageProps> = ({ projects = [], catalog }) =>
  catalog ? <ManagedProjects catalog={catalog} /> : <ReadOnlyProjects projects={projects} />;
