import * as React from "react";
import { AssetTable } from "./AssetTable";
import { AssetFilterBar } from "./AssetFilterBar";
import { AssetActionButtons } from "./AssetActionButtons";
import { AssetCursorPagination } from "./AssetCursorPagination";
import { PaginationControls } from "@core/ui/pagination";
import { buildProjectPath, buildProjectsByDevicePath } from "../../navigation/mdmNavigation";
import { MdmNextStepPrompt } from "../../ui/MdmNextStepPrompt";

export interface IAssetListSectionProps {
  isMobile: boolean;
  isTablet: boolean;
  hasContext: boolean;
  contextMessage: string;
  contextFilter: any;
  onClearContext: () => void;
  listVM: any;
  vm: any;
  pagination: any;
  vendorOptions: any[];
  statusOptions: any[];
  STATUS_LABELS: any;
  hasManageRole: boolean;
  canImport: boolean;
  canReplaceSerial: boolean;
  canViewProjects: boolean;
  canCreateProjects: boolean;
  dynamicVendorOptions: any[];
  nextProjectCreation?: { asset: { assetCode: string }; customerCode: string };
  onContinueToProject: () => void;
  onDismissNextProject: () => void;
  onCreateProject: (asset: any) => void;
  formVM: any;
  handleEdit: (asset: any) => void;
  openRmaModal: (asset: any) => void;
  openRmaHistory: (asset: any) => void;
  totalCount: number;
}

export const AssetListSection: React.FC<IAssetListSectionProps> = ({
  isMobile,
  isTablet,
  hasContext,
  contextMessage,
  contextFilter,
  onClearContext,
  listVM,
  vm,
  pagination,
  vendorOptions,
  statusOptions,
  STATUS_LABELS,
  hasManageRole,
  canImport,
  canReplaceSerial,
  canViewProjects,
  canCreateProjects,
  dynamicVendorOptions,
  nextProjectCreation,
  onContinueToProject,
  onDismissNextProject,
  onCreateProject,
  formVM,
  handleEdit,
  openRmaModal,
  openRmaHistory,
  totalCount,
}) => {
  return (
    <div style={{ background: "#fff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", maxWidth: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "0px" }}>
      {nextProjectCreation && (
        <MdmNextStepPrompt
          step={2}
          recordLabel={`Thiết bị ${nextProjectCreation.asset.assetCode} đã được tạo.`}
          actionLabel="Tạo Dự án"
          onContinue={onContinueToProject}
          onDismiss={onDismissNextProject}
        />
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
        selectedVendorSupportStatus={listVM.selectedVendorSupportStatus} setSelectedVendorSupportStatus={listVM.setSelectedVendorSupportStatus}
        startDate={listVM.startDate} setStartDate={listVM.setStartDate} endDate={listVM.endDate} setEndDate={listVM.setEndDate}
        STATUS_LABELS={STATUS_LABELS}
        onClearAll={() => { listVM.setSearchTerm(""); listVM.setSelectedVendor("all"); listVM.setSelectedStatus("all"); listVM.setStartDate(""); listVM.setEndDate(""); listVM.setSelectedVendorSupportStatus("all"); }}
        actionButtons={
          <AssetActionButtons
            isMobile={isMobile}
            hasManageRole={hasManageRole}
            canImport={canImport}
            onImportClick={() => formVM.setIsImportModalOpen(true)}
            onAddClick={formVM.openAddModal}
          />
        }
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
        canCreateProjects={canCreateProjects}
        onEdit={handleEdit}
        onRma={openRmaModal}
        onRmaHistory={openRmaHistory}
        onCreateProject={onCreateProject}
        getProjectHref={
          canViewProjects
            ? (asset) => {
                if (asset.supportProjectId) {
                  return buildProjectPath(asset.supportProjectId);
                }
                const linkedProjects = listVM.deviceProjectsMap?.get(asset.id) || [];
                if (linkedProjects.length === 1) return buildProjectPath(linkedProjects[0].id);
                return linkedProjects.length > 1
                  ? buildProjectsByDevicePath(asset.id)
                  : undefined;
              }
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
      {vm.isCursorPaging ? (() => {
        const isFiltered = Boolean(
          listVM.searchTerm ||
          (listVM.selectedVendor && listVM.selectedVendor !== "all") ||
          (listVM.selectedStatus && listVM.selectedStatus !== "all") ||
          listVM.startDate ||
          listVM.endDate ||
          contextFilter?.customerCode ||
          contextFilter?.projectId ||
          contextFilter?.invalid
        );
        return (
          <AssetCursorPagination
            currentPage={vm.currentPage}
            pageSize={vm.pageSize}
            itemCount={listVM.filteredAssets.length}
            trueTotalCount={isFiltered ? undefined : totalCount}
          isLoading={vm.isLoading}
          canPrevious={vm.canPreviousPage}
          canNext={vm.canNextPage}
          onPrevious={vm.loadPreviousPage}
          onNext={vm.loadNextPage}
            onPageSizeChange={vm.setPageSize}
          />
        );
      })() : (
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
  );
};
