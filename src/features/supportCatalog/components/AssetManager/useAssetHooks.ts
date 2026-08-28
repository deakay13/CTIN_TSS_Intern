import * as React from "react";
import type { IAsset } from "../../models/IAsset";
import type { ISupportCatalogManagement } from "../../models/ISupportCatalogManagement";
import type { ISupportProject } from "../../models/ISupportProject";
import type { VendorOption } from "../AssetCatalogManager";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";

export function useAssetDependencies(
  catalog: ISupportCatalogManagement,
  loadRmaOptions = false,
) {
  const [projects, setProjects] = React.useState<readonly ISupportProject[]>([]);
  const [isProjectsLoading, setIsProjectsLoading] = React.useState(true);
  const [projectsError, setProjectsError] = React.useState<string>();
  const [dynamicVendorOptions, setDynamicVendorOptions] = React.useState<VendorOption[]>([]);
  const [ticketOptions, setTicketOptions] = React.useState<any[]>([]);
  const [employeeOptions, setEmployeeOptions] = React.useState<any[]>([]);

  const loadProjects = React.useCallback(async () => {
    setIsProjectsLoading(true);
    setProjectsError(undefined);
    try {
      if (catalog.getProjectOptions) {
        const options = await catalog.getProjectOptions();
        setProjects(options
          .map((option) => ({
            id: Number(option.id),
            code: option.code || option.value,
            projectName: option.name,
            customerName: option.customerName || option.customerCode || "",
            customerCode: option.customerCode,
            customerId: Number(option.customerId) || undefined,
            isActive: true,
          }))
          .filter((project) => Number.isInteger(project.id) && project.id > 0));
      } else {
        setProjects((await catalog.listProjects()) || []);
      }
    } catch {
      setProjectsError("Không thể tải danh sách Dự án để tạo Thiết bị.");
    } finally {
      setIsProjectsLoading(false);
    }
  }, [catalog]);

  React.useEffect(() => {
    let isMounted = true;
    loadProjects().then(() => { if (!isMounted) return; }).catch(() => {});
    if (catalog.getVendorOptions) catalog.getVendorOptions().then((o) => { if (isMounted && o?.length) setDynamicVendorOptions(o); }).catch(() => {});

    return () => { isMounted = false; };
  }, [catalog, loadProjects]);

  React.useEffect(() => {
    if (!loadRmaOptions) return;
    if (catalog.getTicketOptions) catalog.getTicketOptions().then(setTicketOptions).catch(() => {});
    if (catalog.getEmployeeOptions) catalog.getEmployeeOptions().then(setEmployeeOptions).catch(() => {});
  }, [catalog, loadRmaOptions]);

  return {
    projects,
    isProjectsLoading,
    projectsError,
    loadProjects,
    dynamicVendorOptions,
    ticketOptions,
    employeeOptions,
  };
}

export function useAssetProjectLinks(
  catalog: ISupportCatalogManagement,
  assets: readonly IAsset[],
  scopedProjectId?: number,
): readonly ISupportProject[] {
  const [projects, setProjects] = React.useState<readonly ISupportProject[]>([]);
  const deviceIdKey = React.useMemo(
    () => Array.from(new Set(assets.map((asset) => asset.id).filter((id) => Number.isInteger(id) && id > 0)))
      .sort((left, right) => left - right)
      .join(","),
    [assets],
  );

  React.useEffect(() => {
    let isMounted = true;
    const deviceIds = deviceIdKey
      ? deviceIdKey.split(",").map(Number).filter((id) => Number.isInteger(id) && id > 0)
      : [];
    if (scopedProjectId || deviceIds.length === 0 || !catalog.getProjectsByDeviceIds) {
      setProjects([]);
      return () => { isMounted = false; };
    }
    catalog.getProjectsByDeviceIds(deviceIds)
      .then((items) => { if (isMounted) setProjects(items || []); })
      .catch(() => {
        // Keep the last successful reverse-link projection. Clearing it here
        // would make valid Project hyperlinks disappear on a transient error.
      });
    return () => { isMounted = false; };
  }, [catalog, deviceIdKey, scopedProjectId]);

  return projects;
}

export function useAssetSummary(catalog: any, contextProjectId?: number) {
  const [assetMetrics, setAssetMetrics] = React.useState<{
    totalCount: number;
    operatingCount: number;
    replacedCount: number;
    retiredCount: number;
    supportActiveCount: number;
    supportExpiredCount: number;
    supportNotPurchasedCount: number;
  }>();

  const [isMetricsLoading, setIsMetricsLoading] = React.useState(true);

  React.useEffect(() => {
    let isMounted = true;
    if (contextProjectId) {
      setAssetMetrics(undefined);
      setIsMetricsLoading(false);
      return () => { isMounted = false; };
    }
    setIsMetricsLoading(true);
    if (typeof catalog.getAssetMetrics === "function") {
      catalog.getAssetMetrics()
        .then((metrics: any) => { if (isMounted) setAssetMetrics(metrics); })
        .catch(() => {})
        .finally(() => { if (isMounted) setIsMetricsLoading(false); });
    } else if (typeof catalog.getAssetTotalCount === "function") {
      catalog.getAssetTotalCount()
        .then((count: number) => { if (isMounted) setAssetMetrics(prev => ({ ...prev, totalCount: count } as any)); })
        .catch(() => {})
        .finally(() => { if (isMounted) setIsMetricsLoading(false); });
    } else {
      setIsMetricsLoading(false);
    }
    return () => { isMounted = false; };
  }, [catalog, contextProjectId]);

  return {
    assetMetrics,
    assetTotalCount: assetMetrics?.totalCount,
    allAssetsForSummary: [] as IAsset[],
    isSummaryLoaded: true,
    isMetricsLoading,
  };
}

export function useRmaLogic(rmaRepository?: import("../../../assets").IAssetRmaRepository, reloadAssets?: () => void) {
  const [isRmaFormOpen, setIsRmaFormOpen] = React.useState(false);
  const [rmaTargetAsset, setRmaTargetAsset] = React.useState<IAsset | null>(null);
  
  const [isRmaHistoryOpen, setIsRmaHistoryOpen] = React.useState(false);
  const [rmaCases, setRmaCases] = React.useState<readonly import("../../../assets").IAssetRmaCase[]>([]);

  const openRmaModal = (asset: IAsset) => {
    setRmaTargetAsset(asset);
    setIsRmaFormOpen(true);
  };
  
  const openRmaHistory = (asset: IAsset) => {
    setRmaTargetAsset(asset);
    setIsRmaHistoryOpen(true);
    if (rmaRepository) {
      rmaRepository.getAllCases().then(setRmaCases).catch(() => {});
    }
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
    if (errorsList.length > 0) {
      addToast("error", "Lỗi", `Có ${errorsList.length} thiết bị lỗi: ${errorsList.slice(0, 3).join(", ")}${errorsList.length > 3 ? "..." : ""}`);
      if (successCount === 0) throw new Error(errorsList[0]);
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
  openAddModalForCustomer: (customerCode: string) => void;
  clearGuidedIntent: () => void;
  addToast: (type: any, title: string, message: string) => void;
}

export function useAssetGuidedCreation({
  guidedIntent,
  canCreateDevices,
  openAddModalForCustomer,
  clearGuidedIntent,
  addToast
}: IUseAssetGuidedCreationProps) {
  React.useEffect(() => {
    if (!guidedIntent || guidedIntent.kind !== "createDeviceForCustomer") return;
    if (!canCreateDevices) {
      clearGuidedIntent();
      return;
    }
    const customerCode = guidedIntent.customerCode.trim();
    if (!customerCode) {
      addToast("warning", "Không thể tạo Thiết bị", "Liên kết tạo Thiết bị không còn hợp lệ.");
      clearGuidedIntent();
      return;
    }
    openAddModalForCustomer(customerCode);
    clearGuidedIntent();
  }, [
    canCreateDevices,
    clearGuidedIntent,
    openAddModalForCustomer,
    guidedIntent,
    addToast
  ]);
}
