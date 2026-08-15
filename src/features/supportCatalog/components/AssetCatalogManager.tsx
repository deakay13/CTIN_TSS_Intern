import * as React from "react";
import { useIsMobile } from "@core/hooks";
import ActionButton from "@core/ui/buttons/ActionButton";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { type ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import { type ISupportProject } from "../models/ISupportProject";
import { type ISupportCategory } from "../models/ISupportCategory";
import { type IAsset, ASSET_STATUSES, type AssetStatus } from "../models/IAsset";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import AssetService from "../services/AssetService";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";
import { ExcelImportModal } from "./ExcelImportModal";
import { useAssetForm, EMPTY_DRAFT } from "../viewmodels/useAssetForm";
import { useAssetList } from "../viewmodels/useAssetList";
import { formatDateDisplay } from "../helpers/utils";
import { useRmaReplacement, type IRmaReplacementRecord } from "../viewmodels/useRmaReplacement";
import { AssetTable } from "./AssetManager/AssetTable";
import { AssetFilterBar } from "./AssetManager/AssetFilterBar";
import { AssetFormModal } from "./AssetManager/AssetFormModal";
import { RmaReplacementModal } from "./AssetManager/RmaReplacementModal";
import DataTable from "@core/ui/table/DataTable";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DateField from "@core/ui/DateField/DateField";
import { MdmContextFilter } from "../ui/MdmContextFilter";
import { buildProjectPath, type IMdmListContextFilter } from "../navigation/mdmNavigation";
import { type MdmGuidedCreationIntent } from "../navigation/mdmGuidedCreation";
import { InlineAlert } from "@core/ui/InlineAlert";

const STATUS_LABELS: Record<string, string> = { Operating: "Đang hoạt động", Replaced: "Đã thay thế", Returned: "Đã trả lại", Retired: "Ngưng sử dụng" };

export type VendorOption = {
  value: string;
  label: string;
  id?: number;
  vendorName?: string;
  vendorCode?: string;
};

export const normalizeVendorOptions = (
  options: readonly Partial<VendorOption>[],
  fallbackNames: readonly string[],
): VendorOption[] => {
  const normalize = (items: readonly Partial<VendorOption>[]): VendorOption[] => {
    const seen = new Set<string>();
    const normalized: VendorOption[] = [];

    items.forEach((option) => {
      const value = String(option.value || "").trim();
      const label = String(option.label || option.vendorName || value).trim();
      if (!value || !label) return;

      const key = value.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      normalized.push({ ...option, value, label });
    });

    return normalized;
  };

  const normalized = normalize(options);
  return normalized.length > 0
    ? normalized
    : normalize(fallbackNames.map((name) => ({ value: name, label: name })));
};

export interface IAssetCatalogManagerProps {
  readonly catalog: ISupportCatalogManagement;
  readonly access?: any;
  readonly contextFilter?: IMdmListContextFilter;
  readonly hasContext?: boolean;
  readonly onClearContext?: () => void;
  readonly canViewProjects?: boolean;
  readonly canCreateDevices?: boolean;
  readonly guidedIntent?: MdmGuidedCreationIntent;
  clearGuidedIntent?(): void;
}

export const AssetCatalogManager: React.FC<IAssetCatalogManagerProps> = ({
  catalog,
  access,
  contextFilter = {},
  hasContext = false,
  onClearContext = () => undefined,
  canViewProjects = false,
  canCreateDevices = false,
  guidedIntent,
  clearGuidedIntent = () => undefined,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const { access: mdmAccess } = useMdmAccess();
  const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE);
  const canImport = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
  const canReplaceSerial = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_SERIAL_REPLACE);

  const [toasts, setToasts] = React.useState<IToast[]>([]);
  const addToast = (type: any, title: string, message: string) => setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, title, message, duration: 4000 }]);
  const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

  const service = React.useMemo(() => new AssetService(catalog, mdmAccess), [catalog, mdmAccess]);
  const editor = React.useMemo(() => ({ list: () => catalog.listAssets(), save: (draft: any, id?: number) => service.save(draft, id) }), [catalog, service]);
  const vm = useCatalogEditorVM(editor);

  const [projects, setProjects] = React.useState<readonly ISupportProject[]>([]);
  const [isProjectsLoading, setIsProjectsLoading] = React.useState(true);
  const [projectsError, setProjectsError] = React.useState<string>();
  const [categories, setCategories] = React.useState<readonly ISupportCategory[]>([]);
  const [dynamicDeviceTypes, setDynamicDeviceTypes] = React.useState<readonly string[]>(["Switch", "Router", "Firewall", "Server"]);
  const [dynamicTechGroups, setDynamicTechGroups] = React.useState<readonly string[]>(["Mạng & Viễn thông", "Bảo mật & ANTT", "Hạ tầng Cloud"]);
  const [dynamicStatuses, setDynamicStatuses] = React.useState<readonly string[]>(ASSET_STATUSES);
  const [dynamicVendorOptions, setDynamicVendorOptions] = React.useState<VendorOption[]>([]);

  const loadProjects = React.useCallback(async () => {
    setIsProjectsLoading(true);
    setProjectsError(undefined);
    try {
      setProjects((await catalog.listProjects()) || []);
    } catch {
      setProjectsError("Không thể tải danh sách Dự án để tạo Thiết bị.");
    } finally {
      setIsProjectsLoading(false);
    }
  }, [catalog]);

  React.useEffect(() => {
    let isMounted = true;
    loadProjects().then(() => { if (!isMounted) return; }).catch(() => {});
    catalog.listCategories().then(c => { if (isMounted) setCategories(c || []); }).catch(() => {});
    if (catalog.getVendorOptions) catalog.getVendorOptions().then((o) => { if (isMounted && o?.length) setDynamicVendorOptions(o); }).catch(() => {});
    if (typeof (catalog as any).getDeviceTypeChoices === "function") (catalog as any).getDeviceTypeChoices().then((o: any) => { if (isMounted && o?.length) setDynamicDeviceTypes(o); }).catch(() => {});
    if (typeof (catalog as any).getDeviceTechGroupChoices === "function") (catalog as any).getDeviceTechGroupChoices().then((o: any) => { if (isMounted && o?.length) setDynamicTechGroups(o); }).catch(() => {});
    return () => { isMounted = false; };
  }, [catalog, loadProjects]);

  const formVM = useAssetForm(async (draft, id) => {
    const saved = await vm.save(draft, id);
    if (saved) {
      addToast("success", "Thành công", id ? "Cập nhật thiết bị thành công!" : "Tạo thiết bị thành công!");
    }
  });

  React.useEffect(() => {
    if (!guidedIntent || guidedIntent.kind !== "createDeviceForProject") return;
    if (!canCreateDevices) {
      clearGuidedIntent();
      return;
    }
    if (isProjectsLoading || projectsError) return;
    if (
      contextFilter.invalid ||
      contextFilter.projectId !== guidedIntent.projectId
    ) {
      addToast("warning", "Không thể tạo Thiết bị", "Liên kết tạo Thiết bị không còn hợp lệ.");
      clearGuidedIntent();
      return;
    }
    const project = projects.find((item) => item.id === guidedIntent.projectId);
    if (project) formVM.openAddModalForProject(project);
    else addToast("warning", "Không thể tạo Thiết bị", "Không tìm thấy Dự án phù hợp trong phạm vi dữ liệu của bạn.");
    clearGuidedIntent();
  }, [
    canCreateDevices,
    clearGuidedIntent,
    contextFilter.invalid,
    contextFilter.projectId,
    formVM.openAddModalForProject,
    guidedIntent,
    isProjectsLoading,
    projects,
    projectsError,
  ]);

  const listVM = useAssetList(catalog, vm, projects, categories, contextFilter);
  const pagination = usePagination<IAsset>(
    listVM.filteredAssets,
    10,
    [contextFilter.projectId, contextFilter.invalid],
  );
  const contextMessage = `Đang xem Thiết bị của Dự án ${
    listVM.contextProjectCode ||
    (contextFilter.projectId ? `#${contextFilter.projectId}` : "")
  }`;
  const rmaVM = useRmaReplacement(catalog, vm, addToast, (draft, id) => service.replaceSerial(draft, id));

  const uniqueTypes = Array.from(new Set(dynamicDeviceTypes.concat(vm.records.map(a => a.assetType).filter(Boolean) as string[])));
  const uniqueTechGroups = Array.from(new Set(dynamicTechGroups.concat(vm.records.map(a => a.techGroup).filter(Boolean) as string[])));
  const uniqueVendors = Array.from(new Set(vm.records.map(a => a.vendorName).filter(Boolean) as string[]));
  
  const typeOptions = [{ value: "", label: "Tất cả" }, ...uniqueTypes.map(t => ({ value: t, label: t }))];
  const typeFormOptions = uniqueTypes.map(t => ({ value: t, label: t }));
  const techGroupOptions = [{ value: "", label: "Tất cả" }, ...uniqueTechGroups.map(g => ({ value: g, label: g }))];
  const techGroupFormOptions = uniqueTechGroups.map(g => ({ value: g, label: g }));
  const vendorOptions = [{ value: "", label: "Tất cả" }, ...uniqueVendors.map(v => ({ value: v, label: v }))];
  
  const vendorFormOpts = normalizeVendorOptions(dynamicVendorOptions, [...uniqueVendors, "Cisco", "Juniper"]);

  const statusOptions = [{ value: "all", label: "Tất cả" }, ...dynamicStatuses.map(s => ({ value: s, label: STATUS_LABELS[s as string] || s }))];
  const statusFormOptions = dynamicStatuses.filter(s => s !== "Replaced" || formVM.draft.status === "Replaced").map(s => ({ value: s, label: STATUS_LABELS[s as string] || s }));
  const projectFormOptions = projects.map(p => ({ value: String(p.id), label: `${p.code}${p.customerName ? ` (${p.customerName})` : ""}` }));

  const existingAssetSerials = React.useMemo(() => {
    const set = new Set<string>();
    vm.records.forEach((r) => { if (r.serialNumber) set.add(r.serialNumber.toLowerCase()); });
    return set;
  }, [vm.records]);

  const projectCodeSet = React.useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.code) set.add(p.code.toLowerCase());
      if (p.projectName) set.add(p.projectName.toLowerCase());
    });
    return set;
  }, [projects]);

  const handleImportAssets = async (validRows: any[]) => {
    let successCount = 0; const errorsList: string[] = [];
    for (const row of validRows) {
      try {
        let supportProjectId: number | undefined = undefined;
        if (row.projectCode || row.projectName) {
          const target = String(row.projectCode || row.projectName).trim().toLowerCase();
          const foundProj = projects.find(
            (p) =>
              String(p.id) === target ||
              (p.code && p.code.trim().toLowerCase() === target) ||
              (p.projectName && p.projectName.trim().toLowerCase() === target)
          );
          if (foundProj) {
            supportProjectId = Number(foundProj.id);
          }
        }

        const startDate = row.warrantyStartAt ? new Date(row.warrantyStartAt) : undefined;
        const endDate = row.warrantyEndAt ? new Date(row.warrantyEndAt) : undefined;

        const saved = await service.import({
          assetCode: row.assetCode || row.serialNumber || `AST-${Date.now()}`,
          assetName: row.assetName || row.deviceType || row.serialNumber || "",
          serialNumber: row.serialNumber || "",
          assetType: row.assetType || row.deviceType || "Switch",
          techGroup: row.techGroup || "Mạng & Viễn thông",
          vendorName: row.vendorName || row.vendor || "Cisco",
          partNumber: row.partNumber || "PN-GENERIC",
          installationLocation: row.installationLocation || "",
          supportProjectId: supportProjectId || (projects.length > 0 ? Number(projects[0].id) : undefined),
          warrantyStartAt: startDate && !isNaN(startDate.getTime()) ? startDate : undefined,
          warrantyEndAt: endDate && !isNaN(endDate.getTime()) ? endDate : undefined,
          status: row.status || "Operating",
        });
        if (!saved) throw new Error(vm.error || "Không thể lưu dữ liệu thiết bị.");
        successCount++;
      } catch (err: any) {
        errorsList.push(`Thiết bị "${row.serialNumber || row.assetCode}": ${err.message || String(err)}`);
      }
    }
    await vm.reload();
    if (successCount > 0) {
      addToast("success", "Thành công", `Đã nhập thành công ${successCount} bản ghi thiết bị vào hệ thống!`);
    }
  };

  const handleEdit = (asset: IAsset) => {
    let matchedVendor = asset.vendorName || "";
    if ((!matchedVendor || matchedVendor.startsWith("Hãng #")) && asset.vendorId && dynamicVendorOptions.length > 0) {
      const found = dynamicVendorOptions.find((v: any) => v.id === asset.vendorId);
      if (found) matchedVendor = found.value;
    }
    formVM.openEditModal({ ...asset, vendorName: matchedVendor });
  };

  const totalCount = vm.records.length;
  const operatingCount = vm.records.filter(a => a.status === "Operating").length;
  const replacedCount = vm.records.filter(a => a.status === "Replaced" || a.status === "Returned").length;
  const retiredCount = vm.records.filter(a => a.status === "Retired").length;

  return (
    <>
      <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(4, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", maxWidth: "100%", boxSizing: "border-box" }}>
        <div style={{ background: "#fff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>TỔNG SỐ THIẾT BỊ</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#fff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>ĐANG HOẠT ĐỘNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#107c41" }}>{operatingCount}</div>
        </div>
        <div style={{ background: "#fff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>ĐÃ THAY THẾ / RMA</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{replacedCount}</div>
        </div>
        <div style={{ background: "#fff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>NGƯNG SỬ DỤNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#a80000" }}>{retiredCount}</div>
        </div>
      </div>

      <div style={{ background: "#fff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", maxWidth: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "0px" }}>
        {projectsError && guidedIntent?.kind === "createDeviceForProject" && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
            <InlineAlert type="error" message={projectsError} />
            <ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={loadProjects} />
          </div>
        )}

        {hasContext && (
          <MdmContextFilter
            message={contextMessage}
            invalid={contextFilter.invalid}
            hasMatches={listVM.contextMatchCount > 0}
            onClear={onClearContext}
          />
        )}

        <AssetFilterBar
          isMobile={isMobile}
          searchTerm={listVM.searchTerm} setSearchTerm={listVM.setSearchTerm}
          selectedType={listVM.selectedType} setSelectedType={listVM.setSelectedType} typeOptions={typeOptions}
          selectedTechGroup={listVM.selectedTechGroup} setSelectedTechGroup={listVM.setSelectedTechGroup} techGroupOptions={techGroupOptions}
          selectedVendor={listVM.selectedVendor} setSelectedVendor={listVM.setSelectedVendor} vendorOptions={vendorOptions}
          selectedStatus={listVM.selectedStatus} setSelectedStatus={listVM.setSelectedStatus} statusOptions={statusOptions}
          startDate={listVM.startDate} setStartDate={listVM.setStartDate} endDate={listVM.endDate} setEndDate={listVM.setEndDate}
          STATUS_LABELS={STATUS_LABELS}
          onClearAll={() => { listVM.setSearchTerm(""); listVM.setSelectedType(""); listVM.setSelectedTechGroup(""); listVM.setSelectedVendor(""); listVM.setSelectedStatus("all"); listVM.setStartDate(""); listVM.setEndDate(""); }}
          actionButtons={
            hasManageRole || canImport ? (
              <>
                <style>{`
                  .excel-import-btn {
                    background-color: #f0fdf4 !important;
                    color: #107c41 !important;
                    border: 1px solid #107c41 !important;
                    font-weight: 600 !important;
                  }
                  .excel-import-btn:hover {
                    background-color: #dcfce7 !important;
                    color: #15803d !important;
                    border-color: #15803d !important;
                  }
                `}</style>
                {canImport && <ActionButton
                  variant="ghost"
                  iconName="ExcelDocument"
                  label="Import Excel"
                  className="excel-import-btn"
                  onClick={() => formVM.setIsImportModalOpen(true)}
                />}
                {hasManageRole && <ActionButton
                  variant="full"
                  iconName="Add"
                  label="Thêm thiết bị mới"
                  onClick={formVM.openAddModal}
                />}
              </>
            ) : undefined
          }
        />

        <AssetTable
          assets={pagination.paginatedItems}
          projectMap={listVM.projectMap}
          projectNameMap={listVM.projectNameMap}
          dynamicVendorOptions={dynamicVendorOptions}
          hasManageRole={hasManageRole}
          canReplaceSerial={canReplaceSerial}
          onEdit={handleEdit}
          onRma={rmaVM.openRmaModal}
          getProjectHref={
            canViewProjects
              ? (asset) => buildProjectPath(asset.supportProjectId)
              : undefined
          }
          emptyTitle={
            hasContext && listVM.contextMatchCount === 0
              ? "Không tìm thấy thiết bị theo liên kết"
              : undefined
          }
          emptyDescription={
            hasContext && listVM.contextMatchCount === 0
              ? "Không có Thiết bị phù hợp trong phạm vi dữ liệu của bạn."
              : undefined
          }
        />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredAssets.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
          unit="thiết bị"
        />
      </div>

      <AssetFormModal
        isOpen={formVM.isModalOpen} onClose={formVM.closeModal} editingId={formVM.editingId}
        draft={formVM.draft} setDraft={formVM.setDraft} formError={formVM.formError} vmError={vm.error}
        isSaving={vm.isSaving} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet}
        projectFormOptions={projectFormOptions} typeFormOptions={typeFormOptions} techGroupFormOptions={techGroupFormOptions}
        vendorFormOptions={vendorFormOpts} statusFormOptions={statusFormOptions} creationContext={formVM.creationContext}
      />

      <RmaReplacementModal
        isOpen={rmaVM.isRmaModalOpen} onClose={() => rmaVM.setIsRmaModalOpen(false)} rmaTargetAsset={rmaVM.rmaTargetAsset}
        newSerial={rmaVM.newSerial} setNewSerial={rmaVM.setNewSerial} replacementAt={rmaVM.replacementAt} setReplacementAt={rmaVM.setReplacementAt}
        rmaCaseNo={rmaVM.rmaCaseNo} setRmaCaseNo={rmaVM.setRmaCaseNo} ticketId={rmaVM.ticketId} setTicketId={rmaVM.setTicketId}
        ticketOptions={rmaVM.ticketOptions} note={rmaVM.note} setNote={rmaVM.setNote} rmaError={rmaVM.rmaError} rmaSaving={rmaVM.rmaSaving}
        onSubmit={rmaVM.handleRmaSubmit} isMobile={isMobile}
      />

      <ExcelImportModal
        isOpen={formVM.isImportModalOpen}
        onClose={() => formVM.setIsImportModalOpen(false)}
        entityType="assets"
        existingKeys={existingAssetSerials}
        referencedKeys={projectCodeSet}
        onImportConfirm={handleImportAssets}
      />
    </>
  );
};
