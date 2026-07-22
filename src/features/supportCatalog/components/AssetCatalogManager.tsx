import * as React from "react";

import { PageState } from "@core/ui/page/PageState";

import { ASSET_STATUSES, type AssetStatus, type IAsset } from "../models/IAsset";
import type { IAssetDraft, ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import AssetService from "../services/AssetService";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";

interface IAssetFormValues {
  assetCode: string;
  serialNumber: string;
  supportProjectId: "" | number;
  status: AssetStatus;
}

const EMPTY_DRAFT: IAssetFormValues = { assetCode: "", serialNumber: "", supportProjectId: "", status: "Operating" };

export const AssetCatalogManager: React.FC<{ catalog: ISupportCatalogManagement }> = ({ catalog }) => {
  const service = React.useMemo(() => new AssetService(catalog), [catalog]);
  const editor = React.useMemo(() => ({ list: () => catalog.listAssets(), save: (draft: IAssetDraft, id?: number) => service.save(draft, id) }), [catalog, service]);
  const vm = useCatalogEditorVM(editor);
  const [projects, setProjects] = React.useState<readonly { id: number; code: string }[]>([]);
  const [draft, setDraft] = React.useState<IAssetFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();

  React.useEffect(() => {
    void catalog.listProjects()
      .then(setProjects)
      .catch((error: unknown) => setFormError(error instanceof Error ? error.message : "Không thể tải hợp đồng hỗ trợ."));
  }, [catalog]);

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (draft.supportProjectId === "") { setFormError("Chọn hợp đồng hỗ trợ cho tài sản."); return; }
    setFormError(undefined);
    const saved = await vm.save({ assetCode: draft.assetCode, serialNumber: draft.serialNumber, supportProjectId: draft.supportProjectId, status: draft.status }, editingId);
    if (saved) { setDraft(EMPTY_DRAFT); setEditingId(undefined); }
  };
  const edit = (asset: IAsset): void => {
    setDraft({ assetCode: asset.assetCode, serialNumber: asset.serialNumber, supportProjectId: asset.supportProjectId, status: asset.status });
    setEditingId(asset.id);
  };

  return <>
    <form onSubmit={(event) => { void submit(event); }}>
      <label>Mã tài sản <input required value={draft.assetCode} onChange={(event) => setDraft((current) => ({ ...current, assetCode: event.target.value }))} /></label>
      <label>Serial <input required value={draft.serialNumber} onChange={(event) => setDraft((current) => ({ ...current, serialNumber: event.target.value }))} /></label>
      <label>Hợp đồng <select data-asset-project={draft.supportProjectId} value={draft.supportProjectId} onChange={(event) => setDraft((current) => ({ ...current, supportProjectId: event.target.value ? Number(event.target.value) : "" }))}><option value="">Chọn hợp đồng</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.code}</option>)}</select></label>
      <label>Trạng thái <select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as AssetStatus }))}>{ASSET_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
      <button type="submit" disabled={vm.isSaving}>{editingId ? "Cập nhật tài sản" : "Tạo tài sản"}</button>
    </form>
    {(formError || vm.error) && <PageState kind="error" message={formError || vm.error || ""} />}
    {vm.isLoading ? <PageState kind="loading" message="Đang tải tài sản." /> : vm.records.length === 0 ? <PageState kind="empty" message="Chưa có tài sản trong phạm vi của bạn." /> : <ul>{vm.records.map((asset) => <li key={asset.id}>{asset.assetCode} · {asset.serialNumber} <button type="button" onClick={() => edit(asset)}>Sửa</button></li>)}</ul>}
  </>;
};
