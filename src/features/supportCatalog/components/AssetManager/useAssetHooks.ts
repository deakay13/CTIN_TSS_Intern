import * as React from "react";
import type { IAsset } from "../../models/IAsset";
import type { ISupportCatalogManagement } from "../../models/ISupportCatalogManagement";
import type { ISupportProject } from "../../models/ISupportProject";
import type { VendorOption } from "../AssetCatalogManager";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import {
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from "@features/supportCore";

export function useAssetDependencies(
  catalog: ISupportCatalogManagement,
) {
  const [projects, setProjects] = React.useState<readonly ISupportProject[]>([]);
  const [isProjectsLoading, setIsProjectsLoading] = React.useState(true);
  const [projectsError, setProjectsError] = React.useState<string>();
  const [dynamicVendorOptions, setDynamicVendorOptions] = React.useState<VendorOption[]>([]);
  const [vendorsError, setVendorsError] = React.useState<string>();
  const [isVendorsLoading, setIsVendorsLoading] = React.useState(false);
  const loadVendors = React.useCallback(async () => {
    setIsVendorsLoading(true); setVendorsError(undefined);
    try {
      if (!catalog.getVendorOptions) throw new Error("Hệ thống chưa hỗ trợ đọc Nhà cung cấp.");
      setDynamicVendorOptions(await catalog.getVendorOptions());
    } catch (error) { setVendorsError(error instanceof Error ? error.message : "Không thể tải Nhà cung cấp."); }
    finally { setIsVendorsLoading(false); }
  }, [catalog]);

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
    } catch (error) {
      setProjectsError(isSupportDataAccessError(error)
        ? toSupportDataAccessMessage(
          error,
          "Không thể tải danh sách Dự án để tạo Thiết bị.",
          "Dự án",
        )
        : "Không thể tải danh sách Dự án để tạo Thiết bị.");
    } finally {
      setIsProjectsLoading(false);
    }
  }, [catalog]);

  React.useEffect(() => {
    let isMounted = true;
    loadProjects().then(() => { if (!isMounted) return; }).catch(() => {});
    void loadVendors();

    return () => { isMounted = false; };
  }, [catalog, loadProjects, loadVendors]);

  return {
    projects,
    isProjectsLoading,
    projectsError,
    loadProjects,
    dynamicVendorOptions,
    vendorsError, isVendorsLoading, loadVendors,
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

export interface IUseAssetMobileActionsProps {
  hasManageRole: boolean;
  isLoading: boolean;
  openAddModal: () => void;
  reload: () => void;
}

export function useAssetMobileActions({
  hasManageRole,
  isLoading,
  openAddModal,
  reload
}: IUseAssetMobileActionsProps) {
  const assetCreateRef = React.useRef(openAddModal);
  const assetReloadRef = React.useRef(reload);
  assetCreateRef.current = openAddModal;
  assetReloadRef.current = reload;

  const mobileCreateAsset = React.useCallback(() => assetCreateRef.current(), []);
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
      id: "assets:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      disabled: isLoading,
      loading: isLoading,
      onInvoke: mobileRefreshAssets,
      ariaLabel: "Làm mới danh sách thiết bị",
    },
  ], [hasManageRole, mobileCreateAsset, mobileRefreshAssets, isLoading]);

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
