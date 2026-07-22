import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportCatalogManagement, ISupportCategoryDraft } from "../models/ISupportCatalogManagement";
import SupportCategoryManagementService from "../services/SupportCategoryManagementService";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";

export interface ISupportCategoriesPageProps {
  categories?: readonly ISupportCategory[];
  catalog?: ISupportCatalogManagement;
}

const EMPTY_DRAFT: ISupportCategoryDraft = { code: "", name: "", isActive: true };

const ReadOnlyCategories: React.FC<{ categories: readonly ISupportCategory[] }> = ({ categories }) => (
  <PageLayout title="Danh mục hỗ trợ">
    {categories.length === 0 ? <PageState kind="empty" message="Chưa có danh mục hỗ trợ trong phạm vi của bạn." /> : (
      <ul>{categories.map((category) => <li key={category.id}>{category.code} · {category.name}</li>)}</ul>
    )}
  </PageLayout>
);

const ManagedCategories: React.FC<{ catalog: ISupportCatalogManagement }> = ({ catalog }) => {
  const service = React.useMemo(() => new SupportCategoryManagementService(catalog), [catalog]);
  const editor = React.useMemo(() => ({ list: () => catalog.listCategories(), save: (draft: ISupportCategoryDraft, id?: number) => service.save(draft, id) }), [catalog, service]);
  const vm = useCatalogEditorVM(editor);
  const [draft, setDraft] = React.useState<ISupportCategoryDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (await vm.save(draft, editingId)) { setDraft(EMPTY_DRAFT); setEditingId(undefined); }
  };
  const edit = (category: ISupportCategory): void => { setDraft({ code: category.code, name: category.name, isActive: category.isActive }); setEditingId(category.id); };

  return <PageLayout title="Danh mục hỗ trợ" description="Mã danh mục là duy nhất và được chuẩn hoá trước khi lưu.">
    <form onSubmit={(event) => { void submit(event); }}>
      <label>Mã <input required value={draft.code} onChange={(event) => setDraft((current) => ({ ...current, code: event.target.value }))} /></label>
      <label>Tên <input required value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} /></label>
      <label>Đang áp dụng <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft((current) => ({ ...current, isActive: event.target.checked }))} /></label>
      <button type="submit" disabled={vm.isSaving}>{editingId ? "Cập nhật danh mục" : "Tạo danh mục"}</button>
    </form>
    {vm.error && <PageState kind="error" message={vm.error} />}
    {vm.isLoading ? <PageState kind="loading" message="Đang tải danh mục hỗ trợ." /> : vm.records.length === 0 ? <PageState kind="empty" message="Chưa có danh mục hỗ trợ trong phạm vi của bạn." /> : (
      <ul>{vm.records.map((category) => <li key={category.id} data-catalog-code={category.code}>{category.code} · {category.name} <button type="button" onClick={() => edit(category)}>Sửa</button></li>)}</ul>
    )}
  </PageLayout>;
};

export const SupportCategoriesPage: React.FC<ISupportCategoriesPageProps> = ({ categories = [], catalog }) =>
  catalog ? <ManagedCategories catalog={catalog} /> : <ReadOnlyCategories categories={categories} />;
