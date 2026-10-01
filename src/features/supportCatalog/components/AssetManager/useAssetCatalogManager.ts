import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { useMdmAccess } from "../../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../../constants";
import AssetService from "../../services/AssetService";
import { DeviceSupportPeriodService } from "../../services/DeviceSupportPeriodService";
import { useDeviceSupportPeriods } from "../../viewmodels/useDeviceSupportPeriods";
import type { IMdmActionAuthorizer } from "../../services/MdmAccessService";
import { useAssetPagedEditorVM } from "../../viewmodels/useAssetPagedEditorVM";
import { useAssetForm } from "../../viewmodels/useAssetForm";
import { useAssetList, useAssetListFilters } from "../../viewmodels/useAssetList";
import { useAssetDependencies, useAssetProjectLinks, useAssetSummary, useAssetMobileActions, useAssetGuidedCreation } from "./useAssetHooks";
import { normalizeVendorOptions, createAssetPageReader } from "./helpers";
import { useToast } from "@core/ui/Toast";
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
  canCreateProjects: boolean
) {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const toast = useToast();
  const { access: mdmAccess } = useMdmAccess();
  const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE);

  const authorizerRef = React.useRef<IMdmActionAuthorizer>(mdmAccess);
  authorizerRef.current = mdmAccess;
  const authorizer = React.useMemo<IMdmActionAuthorizer>(() => ({
    require: (action) => authorizerRef.current.require(action),
  }), []);

  const [nextProjectCreation, setNextProjectCreation] = React.useState<{
    readonly asset: IAsset;
    readonly customerCode: string;
  }>();
  const addToast = React.useCallback((type: "success" | "error" | "warning" | "info", title: string, message: string) => {
    toast.toast(type, message, { title });
  }, [toast]);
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
  const periodService = React.useMemo(() => new DeviceSupportPeriodService(catalog, authorizer), [catalog, authorizer]);
  const assetPageReader = React.useMemo(() => createAssetPageReader(catalog), [catalog]);
  const hasClientOnlyFilters = Boolean(
    contextFilter.projectId ||
    listFilters.selectedVendor !== "all" ||
    listFilters.selectedVendorSupportStatus !== "all" ||
    listFilters.startDate ||
    listFilters.endDate
  );
  const usePagedList = !hasClientOnlyFilters && Boolean(assetPageReader);
  const pagedKeyword = usePagedList ? listFilters.pageRequest.keyword : undefined;
  const pagedStatus = usePagedList ? listFilters.pageRequest.status : undefined;
  const editor = React.useMemo(() => ({
    list: () => contextFilter.projectId && catalog.listAssetsByProject
      ? catalog.listAssetsByProject(contextFilter.projectId)
      : catalog.listAssets(),
    listPage: usePagedList && assetPageReader
      ? (req: any) => assetPageReader({ ...req, keyword: pagedKeyword, status: pagedStatus })
      : undefined,
    save: (draft: any, id?: number) => service.save(draft, id),
  }), [assetPageReader, catalog, contextFilter.projectId, pagedKeyword, pagedStatus, service, usePagedList]);
  const vm = useAssetPagedEditorVM(editor, {
    initialPageSize: isMobile ? 5 : 10,
    loadAllInitially: hasClientOnlyFilters,
  });

  const {
    projects,
    isProjectsLoading,
    projectsError,
    loadProjects,
    dynamicVendorOptions,
    vendorsError, isVendorsLoading, loadVendors,
  } = useAssetDependencies(catalog);

  const {
    assetMetrics,
    assetTotalCount,
    allAssetsForSummary,
    isSummaryLoaded,
    isMetricsLoading,
  } = useAssetSummary(catalog, contextFilter.projectId);

  const [dynamicStatuses] = React.useState<readonly string[]>(ASSET_STATUSES);
  const [supportViewerAsset, setSupportViewerAsset] = React.useState<IAsset>();

  const formVM = useAssetForm(async (draft, id) => {
    await supportPeriodsVM.validatePending();
    const saved = await vm.save(draft, id);
    if (saved) {
      if (supportPeriodsVM.hasPending) {
        formVM.setEditingId(saved.id);
        formVM.setDraft(current => ({ ...current, assetCode: saved.assetCode }));
        try {
          await supportPeriodsVM.savePending(saved.id);
        } catch (caught) {
          throw new Error(`Thông tin thiết bị đã được lưu. Khoảng hỗ trợ chưa lưu: ${caught instanceof Error ? caught.message : String(caught)}. Bạn có thể thử lại trên thiết bị này.`);
        }
        await vm.reload();
      }
      addToast("success", "Thành công", id ? "Cập nhật thiết bị thành công!" : "Tạo thiết bị thành công!");
    } else if (vm.error) {
      addToast("error", "Không thể lưu Thiết bị", vm.error);
    }
    return saved;
  }, (asset, creationContext) => {
    if (canCreateProjects) {
      setNextProjectCreation({ asset, customerCode: creationContext.customerCode });
    }
  }, () => Boolean(supportPeriodsVM.draft?.id));
  const supportPeriodsVM = useDeviceSupportPeriods(catalog, periodService, formVM.isModalOpen || Boolean(supportViewerAsset), supportViewerAsset?.id || formVM.editingId,
    !supportViewerAsset && hasManageRole && mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE), vm.reload);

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
  const vendorOptions = [{ value: "all", label: "Tất cả nhà cung cấp" }, ...uniqueFilterOptions];
  
  const vendorFormOpts = normalizeVendorOptions(dynamicVendorOptions, []);

  const STATUS_LABELS: Record<string, string> = { Operating: "Đang hoạt động", Replaced: "Ngưng sử dụng", Returned: "Đã trả lại", Retired: "Ngưng sử dụng" };
  const visibleStatuses = dynamicStatuses.filter((status) => status !== "Replaced");
  const statusOptions = [{ value: "all", label: "Tất cả trạng thái" }, ...visibleStatuses.map(s => ({ value: s, label: STATUS_LABELS[s as string] || s }))];
  const statusFormOptions = visibleStatuses.map(s => ({ value: s, label: STATUS_LABELS[s as string] || s }));
  const projectFormOptions = projects.map(p => ({ value: String(p.id), label: `${p.code}${p.customerName ? ` (${p.customerName})` : ""}` }));

  const handleEdit = React.useCallback((asset: IAsset) => {
    formVM.openEditModal(asset);
  }, [dynamicVendorOptions, formVM]);

  const summaryLoading = isMetricsLoading;
  const metricSource = listVM.filteredAssets;

  const isFiltered = listVM.requiresCompleteDataset;

  const totalCount = isFiltered ? metricSource.length : (assetMetrics?.totalCount ?? assetTotalCount ?? metricSource.length);
  
  const operatingCount = isFiltered 
    ? metricSource.filter((a: IAsset) => a.status === "Operating").length 
    : (assetMetrics?.operatingCount ?? metricSource.filter((a: IAsset) => a.status === "Operating").length);
    
  const retiredCount = isFiltered
    ? metricSource.filter((a: IAsset) => a.status === "Retired" || a.status === "Replaced").length
    : (assetMetrics?.retiredCount ?? metricSource.filter((a: IAsset) => a.status === "Retired" || a.status === "Replaced").length);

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
    isLoading: vm.isLoading,
    openAddModal: formVM.openAddModal,
    reload: vm.reload
  });

  return {
    isMobile,
    isTablet,
    hasManageRole,
    nextProjectCreation,
    clearNextProjectCreation,
    dismissNextProjectCreation,
    vm,
    listVM,
    formVM,
    supportPeriodsVM,
    supportViewerAsset, viewSupportPeriods: setSupportViewerAsset, closeSupportViewer: () => setSupportViewerAsset(undefined),
    vendorsError, isVendorsLoading, loadVendors,
    pagination,
    projectsError,
    loadProjects,
    contextMessage,
    vendorOptions,
    vendorFormOpts,
    STATUS_LABELS,
    statusOptions,
    statusFormOptions,
    projectFormOptions,
    handleEdit,
    summaryLoading,
    totalCount,
    operatingCount,
    retiredCount,
    vendorSupportExpiredCount,
    vendorSupportActiveCount,
    vendorSupportNotPurchasedCount,
    dynamicVendorOptions,
  };
}
