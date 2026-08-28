import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { useMdmAccess } from "../../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../../constants";
import AssetService from "../../services/AssetService";
import type { IMdmActionAuthorizer } from "../../services/MdmAccessService";
import { useAssetPagedEditorVM } from "../../viewmodels/useAssetPagedEditorVM";
import { useAssetForm } from "../../viewmodels/useAssetForm";
import { useAssetList, useAssetListFilters } from "../../viewmodels/useAssetList";
import { useAssetDependencies, useAssetProjectLinks, useAssetSummary, useRmaLogic, useAssetImport, useAssetMobileActions, useAssetGuidedCreation } from "./useAssetHooks";
import { normalizeVendorOptions, createAssetPageReader } from "./helpers";
import type { IToast } from "@core/ui/Toast";
import type { IAsset } from "../../models/IAsset";
import { ASSET_STATUSES } from "../../models/IAsset";
import { getVendorSupportStatus } from "../../helpers/VendorSupportStatus";
import { usePagination } from "@core/ui/pagination";

export function useAssetCatalogManager(
  catalog: any,
  contextFilter: any,
  hasContext: boolean,
  guidedIntent: any,
  clearGuidedIntent: any,
  canCreateDevices: boolean,
  canCreateProjects: boolean,
  rmaRepository: any
) {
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
  const [nextProjectCreation, setNextProjectCreation] = React.useState<{
    readonly asset: IAsset;
    readonly customerCode: string;
  }>();
  const addToast = React.useCallback((type: any, title: string, message: string) => setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, title, message, duration: 4000 }]), []);
  const removeToast = React.useCallback((id: string) => setToasts(prev => prev.filter(t => t.id !== id)), []);
  const clearNextProjectCreation = React.useCallback(() => {
    setNextProjectCreation(undefined);
  }, []);
  const dismissNextProjectCreation = React.useCallback(() => {
    clearNextProjectCreation();
    addToast(
      "info",
      "Đã lưu Thiết bị",
      "Bạn có thể tiếp tục thêm Dự án từ menu Thao tác của Thiết bị.",
    );
  }, [addToast, clearNextProjectCreation]);

  const listFilters = useAssetListFilters(contextFilter);

  const service = React.useMemo(() => new AssetService(catalog, authorizer), [catalog, authorizer]);
  const assetPageReader = React.useMemo(() => createAssetPageReader(catalog), [catalog]);
  const hasSearchTerm = listFilters.debouncedSearchTerm.trim().length > 0;
  // A keyword must be matched against the complete device dataset. The paged
  // endpoint only returns the current SharePoint page, so using it for search
  // can hide a valid device that is outside the first page.
  const usePagedList = !contextFilter.projectId && !hasSearchTerm && Boolean(assetPageReader);
  const pagedStatus = usePagedList ? listFilters.pageRequest.status : undefined;
  const editor = React.useMemo(() => ({
    list: () => contextFilter.projectId && catalog.listAssetsByProject
      ? catalog.listAssetsByProject(contextFilter.projectId)
      : catalog.listAssets(),
    listPage: usePagedList && assetPageReader
      ? (req: any) => assetPageReader({ ...req, status: pagedStatus })
      : undefined,
    save: (draft: any, id?: number) => service.save(draft, id),
  }), [assetPageReader, catalog, contextFilter.projectId, pagedStatus, service, usePagedList]);
  const vm = useAssetPagedEditorVM(editor, {
    initialPageSize: isMobile ? 5 : 10,
    loadAllInitially: Boolean(
      contextFilter.projectId ||
      listFilters.selectedVendor !== "all" ||
      listFilters.selectedVendorSupportStatus !== "all" ||
      listFilters.startDate ||
      listFilters.endDate
    ),
  });

  const {
    isRmaFormOpen,
    setIsRmaFormOpen,
    isRmaHistoryOpen,
    setIsRmaHistoryOpen,
    rmaTargetAsset,
    rmaCases,
    openRmaModal,
    openRmaHistory,
    handleRmaSubmit,
  } = useRmaLogic(rmaRepository, vm.reload);

  const {
    projects,
    isProjectsLoading,
    projectsError,
    loadProjects,
    dynamicVendorOptions,
    ticketOptions,
    employeeOptions,
  } = useAssetDependencies(catalog, isRmaFormOpen);

  const {
    assetMetrics,
    assetTotalCount,
    allAssetsForSummary,
    isSummaryLoaded,
    isMetricsLoading,
  } = useAssetSummary(catalog, contextFilter.projectId);

  const [dynamicStatuses] = React.useState<readonly string[]>(ASSET_STATUSES);

  const formVM = useAssetForm(async (draft, id) => {
    const saved = await vm.save(draft, id);
    if (saved) {
      addToast("success", "Thành công", id ? "Cập nhật thiết bị thành công!" : "Tạo thiết bị thành công!");
    }
    return saved;
  }, (asset, creationContext) => {
    if (canCreateProjects) {
      setNextProjectCreation({ asset, customerCode: creationContext.customerCode });
    }
  });

  const linkedProjects = useAssetProjectLinks(catalog, vm.records, contextFilter.projectId);
  const projectsForList = React.useMemo(
    () => [...projects, ...linkedProjects],
    [projects, linkedProjects],
  );

  useAssetGuidedCreation({
    guidedIntent,
    canCreateDevices,
    openAddModalForCustomer: formVM.openAddModalForCustomer,
    clearGuidedIntent,
    addToast
  });

  const listVM = useAssetList(
    catalog,
    vm,
    projectsForList,
    dynamicVendorOptions,
    contextFilter,
    listFilters
  );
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

  const contextMessage = `Dự án ${listVM.contextProjectName || listVM.contextProjectCode || (contextFilter.projectId ? (isProjectsLoading ? "..." : `#${contextFilter.projectId}`) : "")}`;

  const rawVendorOptions = dynamicVendorOptions.map(v => ({ value: v.vendorName || v.label, label: v.label })).filter(o => !!o.value);
  const uniqueFilterOptions = Array.from(new Map(rawVendorOptions.map(item => [item.value, item])).values());
  const vendorOptions = [{ value: "all", label: "Tất cả" }, ...uniqueFilterOptions];
  
  const vendorFormOpts = normalizeVendorOptions(dynamicVendorOptions, []);

  const STATUS_LABELS: Record<string, string> = { Operating: "Đang hoạt động", Replaced: "Đã thay thế", Returned: "Đã trả lại", Retired: "Ngưng sử dụng" };
  const statusOptions = [{ value: "all", label: "Tất cả" }, ...dynamicStatuses.map(s => ({ value: s, label: STATUS_LABELS[s as string] || s }))];
  const statusFormOptions = dynamicStatuses.filter(s => s !== "Replaced" || formVM.draft.status === "Replaced").map(s => ({ value: s, label: STATUS_LABELS[s as string] || s }));
  const projectFormOptions = projects.map(p => ({ value: String(p.id), label: `${p.code}${p.customerName ? ` (${p.customerName})` : ""}` }));

  const { handleImportAssets } = useAssetImport(service, vm.reload, addToast);

  const handleEdit = React.useCallback((asset: IAsset) => {
    let matchedVendor = asset.vendorName || "";
    if ((!matchedVendor || matchedVendor.startsWith("Hãng #")) && asset.vendorId && dynamicVendorOptions.length > 0) {
      const found = dynamicVendorOptions.find((v: any) => v.id === asset.vendorId);
      if (found) matchedVendor = found.value;
    }
    formVM.openEditModal({ ...asset, vendorName: matchedVendor });
  }, [dynamicVendorOptions, formVM]);

  const summaryLoading = vm.isLoading || isMetricsLoading;
  const metricSource = listVM.filteredAssets;

  const isFiltered = listVM.requiresCompleteDataset;

  const totalCount = isFiltered ? metricSource.length : (assetMetrics?.totalCount ?? assetTotalCount ?? metricSource.length);
  
  const operatingCount = isFiltered 
    ? metricSource.filter((a: IAsset) => a.status === "Operating").length 
    : (assetMetrics?.operatingCount ?? metricSource.filter((a: IAsset) => a.status === "Operating").length);
    
  const replacedCount = isFiltered
    ? metricSource.filter((a: IAsset) => a.status === "Replaced" || a.status === "Returned").length
    : (assetMetrics?.replacedCount ?? metricSource.filter((a: IAsset) => a.status === "Replaced" || a.status === "Returned").length);
    
  const retiredCount = isFiltered
    ? metricSource.filter((a: IAsset) => a.status === "Retired").length
    : (assetMetrics?.retiredCount ?? metricSource.filter((a: IAsset) => a.status === "Retired").length);

  const vendorSupportExpiredCount = isFiltered
    ? metricSource.filter((a: IAsset) => a.warrantyEndAt && getVendorSupportStatus(new Date(a.warrantyEndAt)) === "EXPIRED").length
    : (assetMetrics?.supportExpiredCount ?? metricSource.filter((a: IAsset) => a.warrantyEndAt && getVendorSupportStatus(new Date(a.warrantyEndAt)) === "EXPIRED").length);
    
  const vendorSupportNotPurchasedCount = isFiltered
    ? metricSource.filter((a: IAsset) => !a.warrantyEndAt || getVendorSupportStatus(new Date(a.warrantyEndAt)) === "SERVICE NOT PURCHASED").length
    : (assetMetrics?.supportNotPurchasedCount ?? metricSource.filter((a: IAsset) => !a.warrantyEndAt || getVendorSupportStatus(new Date(a.warrantyEndAt)) === "SERVICE NOT PURCHASED").length);
    
  const vendorSupportActiveCount = isFiltered
    ? metricSource.filter((a: IAsset) => a.warrantyEndAt && getVendorSupportStatus(new Date(a.warrantyEndAt)) === "ACTIVE").length
    : (assetMetrics?.supportActiveCount ?? metricSource.filter((a: IAsset) => a.warrantyEndAt && getVendorSupportStatus(new Date(a.warrantyEndAt)) === "ACTIVE").length);

  useAssetMobileActions({
    hasManageRole,
    canImport,
    isLoading: vm.isLoading,
    openAddModal: formVM.openAddModal,
    setIsImportModalOpen: formVM.setIsImportModalOpen,
    reload: vm.reload
  });

  return {
    isMobile,
    isTablet,
    hasManageRole,
    canImport,
    canReplaceSerial,
    toasts,
    nextProjectCreation,
    clearNextProjectCreation,
    dismissNextProjectCreation,
    removeToast,
    vm,
    listVM,
    formVM,
    pagination,
    projectsError,
    loadProjects,
    contextMessage,
    isRmaFormOpen,
    setIsRmaFormOpen,
    isRmaHistoryOpen,
    setIsRmaHistoryOpen,
    rmaTargetAsset,
    rmaCases,
    openRmaModal,
    openRmaHistory,
    handleRmaSubmit,
    vendorOptions,
    vendorFormOpts,
    STATUS_LABELS,
    statusOptions,
    statusFormOptions,
    projectFormOptions,
    handleImportAssets,
    handleEdit,
    summaryLoading,
    totalCount,
    operatingCount,
    replacedCount,
    retiredCount,
    vendorSupportExpiredCount,
    vendorSupportActiveCount,
    vendorSupportNotPurchasedCount,
    dynamicVendorOptions,
    ticketOptions,
    employeeOptions,
  };
}
