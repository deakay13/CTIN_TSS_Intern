import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "@core/hooks";
import { PageState } from "@core/ui/page/PageState";
import ActionButton from "@core/ui/buttons/ActionButton";
import { usePagination } from "@core/ui/pagination";
import {
  type IAssetListPage,
  type IAssetListPageRequest,
  type ISupportCatalogManagement,
} from "../models/ISupportCatalogManagement";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import type { IDeviceRmaHistoryNavigation } from "../models/IDeviceRmaHistoryNavigation";
import { AssetMetricCards } from "./AssetManager/AssetMetricCards";
import { AssetModals } from "./AssetManager/AssetModals";
import { AssetListSection } from "./AssetManager/AssetListSection";
import { useAssetCatalogManager } from "./AssetManager/useAssetCatalogManager";
import { buildProjectPath, type IMdmListContextFilter } from "../navigation/mdmNavigation";
import {
  buildCreateProjectForDeviceNavigation,
  buildCreateProjectForCustomerNavigation,
  buildCreateProjectForCustomerAndDeviceNavigation,
  type MdmGuidedCreationIntent,
} from "../navigation/mdmGuidedCreation";
import { InlineAlert } from "@core/ui/InlineAlert";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

export { createAssetPageReader, normalizeVendorOptions } from "./AssetManager/helpers";

const STATUS_LABELS: Record<string, string> = { Operating: "Đang hoạt động", Replaced: "Ngưng sử dụng", Returned: "Đã trả lại", Retired: "Ngưng sử dụng" };

export type VendorOption = {
  value: string;
  label: string;
  id?: number;
  vendorName?: string;
  vendorCode?: string;
};

export interface IAssetCatalogManagerProps {
  readonly catalog: ISupportCatalogManagement;
  readonly access?: any;
  readonly contextFilter?: IMdmListContextFilter;
  readonly hasContext?: boolean;
  readonly onClearContext?: () => void;
  readonly canViewProjects?: boolean;
  readonly canCreateDevices?: boolean;
  readonly canCreateProjects?: boolean;
  readonly guidedIntent?: MdmGuidedCreationIntent;
  clearGuidedIntent(): void;
  readonly rmaHistoryNavigation?: IDeviceRmaHistoryNavigation;
}

export const AssetCatalogManager: React.FC<IAssetCatalogManagerProps> = ({
  catalog,
  access,
  contextFilter = {},
  hasContext = false,
  onClearContext = () => undefined,
  canViewProjects = false,
  canCreateDevices = false,
  canCreateProjects = false,
  guidedIntent,
  clearGuidedIntent = () => undefined,
  rmaHistoryNavigation,
}) => {
  const navigate = useNavigate();
  const {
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
    supportViewerAsset, viewSupportPeriods, closeSupportViewer,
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
    vendorSupportNotPurchasedCount,
    vendorSupportActiveCount,
    dynamicVendorOptions,
  } = useAssetCatalogManager(catalog, contextFilter, hasContext, guidedIntent, clearGuidedIntent, canCreateDevices, canCreateProjects);

  const continueToProject = React.useCallback(() => {
    if (!nextProjectCreation) return;
    const target = buildCreateProjectForCustomerAndDeviceNavigation(
      nextProjectCreation.customerCode,
      nextProjectCreation.asset.id,
    );
    clearNextProjectCreation();
    if (target) navigate(target.path, { state: target.state });
  }, [clearNextProjectCreation, navigate, nextProjectCreation]);

  const createProjectForDevice = React.useCallback((asset: { id: number }) => {
    const target = buildCreateProjectForDeviceNavigation(asset.id);
    if (target) navigate(target.path, { state: target.state });
  }, [navigate]);

  const skipDeviceToProject = React.useCallback(() => {
    const customerCode = formVM.creationContext?.customerCode;
    if (!customerCode) return;

    const target = buildCreateProjectForCustomerNavigation(customerCode);
    if (!target) return;

    formVM.closeModal();
    navigate(target.path, { state: target.state });
  }, [formVM.closeModal, formVM.creationContext?.customerCode, navigate]);

  const isInitialLoading = vm.isLoading && (!vm.records || vm.records.length === 0);
  const isInitialError = !isInitialLoading && !!vm.error && (!vm.records || vm.records.length === 0);

  return (
    <>
      {isInitialLoading ? (
        <PageState kind="loading" message="Đang tải danh mục Thiết bị..." />
      ) : isInitialError ? (
        <PageState
          kind="error"
          message={vm.error || "Không thể tải danh sách Thiết bị."}
          action={{
            label: "Thử lại",
            onClick: () => { void vm.reload(); },
          }}
        />
      ) : (
        <>
          {vm.error && !isMobile && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
              <InlineAlert type="error" message={vm.error} />
              <ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={vm.reload} />
            </div>
          )}
          <p>Ngày và cảnh báo hỗ trợ hãng/nhà cung cấp lấy từ khoảng có ngày kết thúc muộn nhất. Mở Chỉnh sửa thiết bị để xem và quản lý từng khoảng theo Dự án / PO.</p>
          <AssetMetricCards 
            summaryLoading={summaryLoading} 
            totalCount={totalCount} 
            operatingCount={operatingCount} 
            retiredCount={retiredCount} 
            vendorSupportExpiredCount={vendorSupportExpiredCount}
            vendorSupportNotPurchasedCount={vendorSupportNotPurchasedCount}
            vendorSupportActiveCount={vendorSupportActiveCount}
          />

          <AssetListSection
            isMobile={isMobile}
            isTablet={isTablet}
            hasContext={hasContext}
            contextMessage={contextMessage}
            contextFilter={contextFilter}
            onClearContext={onClearContext}
            listVM={listVM}
            vm={vm}
            pagination={pagination}
            vendorOptions={vendorOptions}
            statusOptions={statusOptions}
            STATUS_LABELS={STATUS_LABELS}
            hasManageRole={hasManageRole}
            canViewProjects={canViewProjects}
            canCreateProjects={canCreateProjects}
            dynamicVendorOptions={dynamicVendorOptions}
            nextProjectCreation={nextProjectCreation}
            onContinueToProject={continueToProject}
            onDismissNextProject={dismissNextProjectCreation}
            onCreateProject={createProjectForDevice}
            formVM={formVM}
            handleEdit={handleEdit}
            onViewSupportPeriods={viewSupportPeriods}
            rmaHistoryNavigation={rmaHistoryNavigation}
            totalCount={totalCount}
          />
        </>
      )}

      <AssetModals
        formVM={formVM}
        supportPeriodsVM={supportPeriodsVM}
        supportViewerAsset={supportViewerAsset} onCloseSupportViewer={closeSupportViewer}
        vendorsError={vendorsError} isVendorsLoading={isVendorsLoading} onRetryVendors={loadVendors}
        onRetryProjects={loadProjects}
        projectsError={projectsError}
        vm={vm}
        isMobile={isMobile}
        isTablet={isTablet}
        projectFormOptions={projectFormOptions}
        vendorFormOpts={vendorFormOpts}
        statusFormOptions={statusFormOptions}
        onSkipDevice={
          canCreateProjects && formVM.creationContext
            ? skipDeviceToProject
            : undefined
        }
      />
    </>
  );
};


