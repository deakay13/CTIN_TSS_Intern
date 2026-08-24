import * as React from "react";
import type { IAsset } from "../../models/IAsset";
import type { ISupportCatalogManagement } from "../../models/ISupportCatalogManagement";
import type { ISupportProject } from "../../models/ISupportProject";
import type { ISupportCategory } from "../../models/ISupportCategory";
import type { VendorOption } from "../AssetCatalogManager";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";

export function useAssetDependencies(catalog: ISupportCatalogManagement) {
  const [projects, setProjects] = React.useState<readonly ISupportProject[]>([]);
  const [isProjectsLoading, setIsProjectsLoading] = React.useState(true);
  const [projectsError, setProjectsError] = React.useState<string>();
  const [categories, setCategories] = React.useState<readonly ISupportCategory[]>([]);
  const [dynamicVendorOptions, setDynamicVendorOptions] = React.useState<VendorOption[]>([]);
  const [ticketOptions, setTicketOptions] = React.useState<any[]>([]);
  const [employeeOptions, setEmployeeOptions] = React.useState<any[]>([]);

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
    if (catalog.getTicketOptions) catalog.getTicketOptions().then(setTicketOptions).catch(() => {});
    if (catalog.getEmployeeOptions) catalog.getEmployeeOptions().then(setEmployeeOptions).catch(() => {});
  }, [catalog]);

  return {
    projects,
    isProjectsLoading,
    projectsError,
    loadProjects,
    categories,
    dynamicVendorOptions,
    ticketOptions,
    employeeOptions,
  };
}

export function useAssetSummary(catalog: ISupportCatalogManagement, contextProjectId?: number) {
  const [assetTotalCount, setAssetTotalCount] = React.useState<number>();
  const [allAssetsForSummary, setAllAssetsForSummary] = React.useState<readonly IAsset[]>([]);
  const [isSummaryLoaded, setIsSummaryLoaded] = React.useState(false);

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
    if (contextProjectId) return () => { isMounted = false; };
    catalog.listAssets()
      .then((assets: readonly IAsset[]) => { if (isMounted) setAllAssetsForSummary(assets || []); })
      .catch(() => {})
      .finally(() => { if (isMounted) setIsSummaryLoaded(true); });
    return () => { isMounted = false; };
  }, [catalog, contextProjectId]);

  return {
    assetTotalCount,
    allAssetsForSummary,
    isSummaryLoaded,
  };
}

export function useRmaLogic(rmaRepository?: import("../../../assets").IAssetRmaRepository, reloadAssets?: () => void) {
  const [isRmaFormOpen, setIsRmaFormOpen] = React.useState(false);
  const [rmaTargetAsset, setRmaTargetAsset] = React.useState<IAsset | null>(null);
  
  const [isRmaHistoryOpen, setIsRmaHistoryOpen] = React.useState(false);
  const [rmaCases, setRmaCases] = React.useState<readonly import("../../../assets").IAssetRmaCase[]>([]);

  React.useEffect(() => {
    if (rmaRepository) {
      rmaRepository.getAllCases().then(setRmaCases).catch(() => {});
    }
  }, [rmaRepository]);

  const openRmaModal = (asset: IAsset) => {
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
    if (reloadAssets) reloadAssets();
  };

  return {
    isRmaFormOpen,
    setIsRmaFormOpen,
    isRmaHistoryOpen,
    setIsRmaHistoryOpen,
    rmaTargetAsset,
    rmaCases,
    openRmaModal,
    openRmaHistory,
    handleRmaSubmit,
  };
}

export function useAssetImport(service: import("../../services/AssetService").default, reloadAssets: () => Promise<void>, addToast: (type: any, title: string, message: string) => void) {
  const handleImportAssets = React.useCallback(async (validRows: any[]) => {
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
        if (!saved) throw new Error("Không thể lưu dữ liệu thiết bị.");
        successCount++;
      } catch (err: any) {
        errorsList.push(`Thiết bị "${row.serialNumber || row.assetCode}": ${err.message || String(err)}`);
      }
    }
    await reloadAssets();
    if (successCount > 0) {
      addToast("success", "Thành công", `Đã nhập thành công ${successCount} bản ghi thiết bị vào hệ thống!`);
    }
  }, [service, reloadAssets, addToast]);

  return { handleImportAssets };
}

export interface IUseAssetMobileActionsProps {
  hasManageRole: boolean;
  canImport: boolean;
  isLoading: boolean;
  openAddModal: () => void;
  setIsImportModalOpen: (open: boolean) => void;
  reload: () => void;
}

export function useAssetMobileActions({
  hasManageRole,
  canImport,
  isLoading,
  openAddModal,
  setIsImportModalOpen,
  reload
}: IUseAssetMobileActionsProps) {
  const assetCreateRef = React.useRef(openAddModal);
  const assetImportRef = React.useRef(setIsImportModalOpen);
  const assetReloadRef = React.useRef(reload);
  assetCreateRef.current = openAddModal;
  assetImportRef.current = setIsImportModalOpen;
  assetReloadRef.current = reload;

  const mobileCreateAsset = React.useCallback(() => assetCreateRef.current(), []);
  const mobileImportAssets = React.useCallback(() => assetImportRef.current(true), []);
  const mobileRefreshAssets = React.useCallback(() => assetReloadRef.current(), []);

  const mobileActions = React.useMemo<readonly import("@features/layout/dynamicActions").IMobileActionItem[]>(() => [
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
      disabled: isLoading,
      loading: isLoading,
      onInvoke: mobileRefreshAssets,
      ariaLabel: "Làm mới danh sách thiết bị",
    },
  ], [canImport, hasManageRole, mobileCreateAsset, mobileImportAssets, mobileRefreshAssets, isLoading]);

  useRegisterMobileActions("assets", mobileActions);
}

export interface IUseAssetGuidedCreationProps {
  guidedIntent?: import("../../navigation/mdmGuidedCreation").MdmGuidedCreationIntent;
  canCreateDevices: boolean;
  isProjectsLoading: boolean;
  projectsError?: string;
  contextFilter: import("../../navigation/mdmNavigation").IMdmListContextFilter;
  projects: readonly import("../../models/ISupportProject").ISupportProject[];
  openAddModalForProject: (project: import("../../models/ISupportProject").ISupportProject) => void;
  clearGuidedIntent: () => void;
  addToast: (type: any, title: string, message: string) => void;
}

export function useAssetGuidedCreation({
  guidedIntent,
  canCreateDevices,
  isProjectsLoading,
  projectsError,
  contextFilter,
  projects,
  openAddModalForProject,
  clearGuidedIntent,
  addToast
}: IUseAssetGuidedCreationProps) {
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
    if (project) openAddModalForProject(project);
    else addToast("warning", "Không thể tạo Thiết bị", "Không tìm thấy Dự án phù hợp trong phạm vi dữ liệu của bạn.");
    clearGuidedIntent();
  }, [
    canCreateDevices,
    clearGuidedIntent,
    contextFilter.invalid,
    contextFilter.projectId,
    openAddModalForProject,
    guidedIntent,
    isProjectsLoading,
    projects,
    projectsError,
    addToast
  ]);
}
