import * as React from "react";
import { useIsMobile } from "@core/hooks";
import ActionButton from "@core/ui/buttons/ActionButton";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import {
  type IAssetListPage,
  type IAssetListPageRequest,
  type ISupportCatalogManagement,
} from "../models/ISupportCatalogManagement";
import { type ISupportProject } from "../models/ISupportProject";
import { type ISupportCategory } from "../models/ISupportCategory";
import { type IAsset, ASSET_STATUSES } from "../models/IAsset";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import AssetService from "../services/AssetService";
import type { IMdmActionAuthorizer } from "../services/MdmAccessService";
import { useAssetPagedEditorVM } from "../viewmodels/useAssetPagedEditorVM";
import { ExcelImportModal } from "./ExcelImportModal";
import { useAssetForm } from "../viewmodels/useAssetForm";
import { useAssetList } from "../viewmodels/useAssetList";
import { RmaReplacementModal, RmaSidePanel, type IAssetRmaRepository, type IAssetRmaCase } from "../../assets";
import { AssetTable } from "./AssetManager/AssetTable";
import { AssetFilterBar } from "./AssetManager/AssetFilterBar";
import { AssetFormModal } from "./AssetManager/AssetFormModal";
import { AssetCursorPagination } from "./AssetManager/AssetCursorPagination";
import { buildProjectPath, type IMdmListContextFilter } from "../navigation/mdmNavigation";
import { type MdmGuidedCreationIntent } from "../navigation/mdmGuidedCreation";
import { InlineAlert } from "@core/ui/InlineAlert";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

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

export const createAssetPageReader = (
  catalog: ISupportCatalogManagement,
): ((request: IAssetListPageRequest) => Promise<IAssetListPage>) | undefined =>
  catalog.listAssetsPage
    ? (request) => catalog.listAssetsPage!(request)
    : undefined;

export interface IAssetCatalogManagerProps {
  readonly catalog: ISupportCatalogManagement;
  readonly access?: any;
  readonly contextFilter?: IMdmListContextFilter;
  readonly hasContext?: boolean;
  readonly onClearContext?: () => void;
  readonly canViewProjects?: boolean;
  readonly canCreateDevices?: boolean;
  readonly guidedIntent?: MdmGuidedCreationIntent;
  clearGuidedIntent(): void;
  rmaRepository?: IAssetRmaRepository;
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
  rmaRepository,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const { access: mdmAccess } = useMdmAccess();
  const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE);
  const canImport = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
  const canReplaceSerial = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_SERIAL_REPLACE);

  const authorizerRef = React.useRef<IMdmActionAuthorizer>(mdmAccess);
  authorizerRef.current = mdmAccess;
  const authorizer = React.useMemo<IMdmActionAuthorizer>(() => ({
    require: (action) => authorizerRef.current.require(action),
  }), []);

  const [toasts, setToasts] = React.useState<IToast[]>([]);
  const addToast = (type: any, title: string, message: string) => setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, title, message, duration: 4000 }]);
  const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

  const service = React.useMemo(() => new AssetService(catalog, authorizer), [catalog, authorizer]);
  const editor = React.useMemo(() => ({
    list: () => catalog.listAssets(),
    listPage: createAssetPageReader(catalog),
    save: (draft: any, id?: number) => service.save(draft, id),
  }), [catalog, service]);
  const vm = useAssetPagedEditorVM(editor, {
    initialPageSize: isMobile ? 5 : 10,
    loadAllInitially: Boolean(contextFilter.projectId),
  });

  const [projects, setProjects] = React.useState<readonly ISupportProject[]>([]);
  const [isProjectsLoading, setIsProjectsLoading] = React.useState(true);
  const [projectsError, setProjectsError] = React.useState<string>();
  const [categories, setCategories] = React.useState<readonly ISupportCategory[]>([]);

  const [dynamicStatuses, setDynamicStatuses] = React.useState<readonly string[]>(ASSET_STATUSES);
  const [dynamicVendorOptions, setDynamicVendorOptions] = React.useState<VendorOption[]>([]);
  const [assetTotalCount, setAssetTotalCount] = React.useState<number>();
  const [allAssetsForSummary, setAllAssetsForSummary] = React.useState<readonly IAsset[]>([]);
  const [isSummaryLoaded, setIsSummaryLoaded] = React.useState(false);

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

    return () => { isMounted = false; };
  }, [catalog, loadProjects]);

  React.useEffect(() => {
    let isMounted = true;
    if (!catalog.getAssetTotalCount) return () => { isMounted = false; };
    catalog.getAssetTotalCount()
      .then((count: number) => { if (isMounted) setAssetTotalCount(count); })
      .catch(() => {});
    return () => { isMounted = false; };
  }, [catalog]);

  React.useEffect(() => {
    let isMounted = true;
    if (contextFilter.projectId) return () => { isMounted = false; };
    catalog.listAssets()
      .then((assets: readonly IAsset[]) => { if (isMounted) setAllAssetsForSummary(assets || []); })
      .catch(() => {})
      .finally(() => { if (isMounted) setIsSummaryLoaded(true); });
    return () => { isMounted = false; };
  }, [catalog, contextFilter.projectId]);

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

  const previousRequiresCompleteDataset = React.useRef(listVM.requiresCompleteDataset);
  React.useEffect(() => {
    if (previousRequiresCompleteDataset.current === listVM.requiresCompleteDataset) return;
    previousRequiresCompleteDataset.current = listVM.requiresCompleteDataset;
    if (listVM.requiresCompleteDataset) {
      void vm.loadAll();
      return;
    }
    void vm.loadFirstPage();
  }, [listVM.requiresCompleteDataset, vm.loadAll, vm.loadFirstPage]);
  const contextMessage = `Đang xem Thiết bị của Dự án ${
    listVM.contextProjectCode ||
    (contextFilter.projectId ? `#${contextFilter.projectId}` : "")
  }`;
  const [ticketOptions, setTicketOptions] = React.useState<any[]>([]);
  const [employeeOptions, setEmployeeOptions] = React.useState<any[]>([]);

  React.useEffect(() => {
    if (catalog.getTicketOptions) catalog.getTicketOptions().then(setTicketOptions).catch(() => {});
    if (catalog.getEmployeeOptions) catalog.getEmployeeOptions().then(setEmployeeOptions).catch(() => {});
  }, [catalog]);

  const [isRmaFormOpen, setIsRmaFormOpen] = React.useState(false);
  const [rmaTargetAsset, setRmaTargetAsset] = React.useState<IAsset | null>(null);
  
  const [isRmaHistoryOpen, setIsRmaHistoryOpen] = React.useState(false);
  const [rmaCases, setRmaCases] = React.useState<readonly IAssetRmaCase[]>([]);

  React.useEffect(() => {
    if (rmaRepository) {
      rmaRepository.getAllCases().then(setRmaCases).catch(() => {});
    }
  }, [rmaRepository]);

  const openRmaModal = async (asset: IAsset) => {
    if (vm.isCursorPaging) await vm.loadAll();
    setRmaTargetAsset(asset);
    setIsRmaFormOpen(true);
  };
  
  const openRmaHistory = (asset: IAsset) => {
    setRmaTargetAsset(asset);
    setIsRmaHistoryOpen(true);
  };

  const handleRmaSubmit = async (draft: any) => {
    if (!rmaRepository) throw new Error("RMA functionality is currently unavailable.");
    await rmaRepository.create(draft);
    const newCases = await rmaRepository.getAllCases();
    setRmaCases(newCases);
    vm.reload();
  };
  const rawVendorOptions = dynamicVendorOptions.map(v => ({ value: v.vendorName || v.label, label: v.label })).filter(o => !!o.value);
  const uniqueFilterOptions = Array.from(new Map(rawVendorOptions.map(item => [item.value, item])).values());
  const vendorOptions = [{ value: "", label: "Tất cả" }, ...uniqueFilterOptions];
  
  const vendorFormOpts = normalizeVendorOptions(dynamicVendorOptions, []);

  const statusOptions = [{ value: "all", label: "Tất cả" }, ...dynamicStatuses.map(s => ({ value: s, label: STATUS_LABELS[s as string] || s }))];
  const statusFormOptions = dynamicStatuses.filter(s => s !== "Replaced" || formVM.draft.status === "Replaced").map(s => ({ value: s, label: STATUS_LABELS[s as string] || s }));
  const projectFormOptions = projects.map(p => ({ value: String(p.id), label: `${p.code}${p.customerName ? ` (${p.customerName})` : ""}` }));

  const existingAssetSerials = React.useMemo(() => {
    const set = new Set<string>();
    vm.records.forEach((r) => { if (r.serialNumber) set.add(r.serialNumber.toLowerCase()); });
    return set;
  }, [vm.records]);



  const handleImportAssets = async (validRows: any[]) => {
    let successCount = 0; const errorsList: string[] = [];
    for (const row of validRows) {
      try {
        const startDate = row.warrantyStartAt ? new Date(row.warrantyStartAt) : undefined;
        const endDate = row.warrantyEndAt ? new Date(row.warrantyEndAt) : undefined;

        const saved = await service.import({
          assetCode: row.assetCode || row.serialNumber || `AST-${Date.now()}`,
          assetName: row.assetName || row.deviceType || row.serialNumber || "",
          serialNumber: row.serialNumber || "",
          vendorName: row.vendorName || row.vendor || "",
          partNumber: row.partNumber || "PN-GENERIC",
          supportProjectId: undefined,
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

  const summaryLoading = contextFilter.projectId ? vm.isLoading : !isSummaryLoaded;
  const totalCount = contextFilter.projectId
    ? listVM.contextAssets.length
    : assetTotalCount ?? allAssetsForSummary.length;
  const summaryAssets = contextFilter.projectId ? listVM.contextAssets : (allAssetsForSummary.length ? allAssetsForSummary : listVM.contextAssets);
  const operatingCount = summaryAssets.filter((a: IAsset) => a.status === "Operating").length;
  const replacedCount = summaryAssets.filter((a: IAsset) => a.status === "Replaced" || a.status === "Returned").length;
  const retiredCount = summaryAssets.filter((a: IAsset) => a.status === "Retired").length;

  const openImportAssets = React.useCallback(async (): Promise<void> => {
    if (vm.isCursorPaging) await vm.loadAll();
    formVM.setIsImportModalOpen(true);
  }, [formVM.setIsImportModalOpen, vm.isCursorPaging, vm.loadAll]);
  const assetCreateRef = React.useRef(formVM.openAddModal);
  const assetImportRef = React.useRef(openImportAssets);
  const assetReloadRef = React.useRef(vm.reload);
  assetCreateRef.current = formVM.openAddModal;
  assetImportRef.current = openImportAssets;
  assetReloadRef.current = vm.reload;
  const mobileCreateAsset = React.useCallback(() => assetCreateRef.current(), []);
  const mobileImportAssets = React.useCallback(() => assetImportRef.current(), []);
  const mobileRefreshAssets = React.useCallback(() => assetReloadRef.current(), []);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "assets:create",
      label: "Thêm thiết bị mới",
      iconName: "Add",
      intent: "primary",
      visible: hasManageRole,
      onInvoke: mobileCreateAsset,
      ariaLabel: "Thêm thiết bị mới",
    },
    {
      id: "assets:import",
      label: "Import Excel",
      iconName: "ExcelDocument",
      visible: canImport,
      onInvoke: mobileImportAssets,
      ariaLabel: "Import thiết bị từ Excel",
    },
    {
      id: "assets:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      disabled: vm.isLoading,
      loading: vm.isLoading,
      onInvoke: mobileRefreshAssets,
      ariaLabel: "Làm mới danh sách thiết bị",
    },
  ], [canImport, hasManageRole, mobileCreateAsset, mobileImportAssets, mobileRefreshAssets, vm.isLoading]);
  useRegisterMobileActions("assets", mobileActions);

  return (
    <>
      <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />
      {vm.error && !isMobile && (
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
          <InlineAlert type="error" message={vm.error} />
          <ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={vm.reload} />
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(4, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", maxWidth: "100%", boxSizing: "border-box" }}>
        <div style={{ background: "#fff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>TỔNG SỐ THIẾT BỊ</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{summaryLoading ? "—" : totalCount}</div>
        </div>
        <div style={{ background: "#fff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>ĐANG HOẠT ĐỘNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#107c41" }}>{summaryLoading ? "—" : operatingCount}</div>
        </div>
        <div style={{ background: "#fff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>ĐÃ THAY THẾ / RMA</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{summaryLoading ? "—" : replacedCount}</div>
        </div>
        <div style={{ background: "#fff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>NGƯNG SỬ DỤNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#a80000" }}>{summaryLoading ? "—" : retiredCount}</div>
        </div>
      </div>

      <div style={{ background: "#fff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", maxWidth: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "0px" }}>
        {projectsError && guidedIntent?.kind === "createDeviceForProject" && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
            <InlineAlert type="error" message={projectsError} />
            <ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={loadProjects} />
          </div>
        )}

        <AssetFilterBar
          isMobile={isMobile}
          contextFilter={
            hasContext
              ? { message: contextMessage, invalid: contextFilter.invalid, hasMatches: listVM.contextMatchCount > 0, onClear: onClearContext }
              : undefined
          }
          searchTerm={listVM.searchTerm} setSearchTerm={listVM.setSearchTerm}
          selectedVendor={listVM.selectedVendor} setSelectedVendor={listVM.setSelectedVendor} vendorOptions={vendorOptions}
          selectedStatus={listVM.selectedStatus} setSelectedStatus={listVM.setSelectedStatus} statusOptions={statusOptions}
          startDate={listVM.startDate} setStartDate={listVM.setStartDate} endDate={listVM.endDate} setEndDate={listVM.setEndDate}
          STATUS_LABELS={STATUS_LABELS}
          onClearAll={() => { listVM.setSearchTerm(""); listVM.setSelectedVendor(""); listVM.setSelectedStatus("all"); listVM.setStartDate(""); listVM.setEndDate(""); }}
          actionButtons={isMobile ? undefined : (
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
                  onClick={openImportAssets}
                />}
                {hasManageRole && <ActionButton
                  variant="full"
                  iconName="Add"
                  label="Thêm thiết bị mới"
                  onClick={formVM.openAddModal}
                />}
              </>
            ) : undefined
          )}
        />

        <AssetTable
          isMobile={isMobile || isTablet}
          assets={vm.isCursorPaging ? listVM.filteredAssets : pagination.paginatedItems}
          loading={vm.isLoading}
          projectMap={listVM.projectMap}
          projectNameMap={listVM.projectNameMap}
          dynamicVendorOptions={dynamicVendorOptions}
          hasManageRole={hasManageRole}
          canReplaceSerial={canReplaceSerial}
          onEdit={handleEdit}
          onRma={openRmaModal}
          onRmaHistory={openRmaHistory}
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
        {vm.isCursorPaging ? (
          <AssetCursorPagination
            currentPage={vm.currentPage}
            pageSize={vm.pageSize}
            itemCount={listVM.filteredAssets.length}
            isLoading={vm.isLoading}
            canPrevious={vm.canPreviousPage}
            canNext={vm.canNextPage}
            onPrevious={vm.loadPreviousPage}
            onNext={vm.loadNextPage}
            onPageSizeChange={vm.setPageSize}
          />
        ) : (
          <PaginationControls
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            pageSize={pagination.pageSize}
            totalItems={listVM.filteredAssets.length}
            onPageChange={pagination.setCurrentPage}
            onPageSizeChange={pagination.setPageSize}
          />
        )}
      </div>

      <AssetFormModal
        isOpen={formVM.isModalOpen} onClose={formVM.closeModal} editingId={formVM.editingId}
        draft={formVM.draft} setDraft={formVM.setDraft} formError={formVM.formError} vmError={vm.error}
        isSaving={vm.isSaving} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet}
        projectFormOptions={projectFormOptions}
        vendorFormOptions={vendorFormOpts} statusFormOptions={statusFormOptions} creationContext={formVM.creationContext}
      />

      <RmaReplacementModal
        isOpen={isRmaFormOpen}
        onClose={() => setIsRmaFormOpen(false)}
        asset={rmaTargetAsset}
        allAssets={vm.records}
        ticketOptions={ticketOptions}
        employeeOptions={employeeOptions}
        onSubmit={handleRmaSubmit}
        isMobile={isMobile}
      />

      <RmaSidePanel
        isOpen={isRmaHistoryOpen}
        onClose={() => setIsRmaHistoryOpen(false)}
        assetId={rmaTargetAsset?.id || 0}
        assetCode={rmaTargetAsset?.assetCode || ""}
        history={rmaTargetAsset ? rmaCases.filter(c => c.assetId === rmaTargetAsset.id) : []}
      />

      <ExcelImportModal
        isOpen={formVM.isImportModalOpen}
        onClose={() => formVM.setIsImportModalOpen(false)}
        entityType="assets"
        existingKeys={existingAssetSerials}
        referencedKeys={new Set()}
        onImportConfirm={handleImportAssets}
      />
    </>
  );
};


