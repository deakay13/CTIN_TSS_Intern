import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import type { ISupportProject } from "../../models/ISupportProject";
import { buildAssetsByProjectPath, buildCustomerPath } from "../../navigation/mdmNavigation";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useProjectList } from "../../viewmodels/useProjectList";
import { ProjectTable } from "./ProjectTable";
import { ProjectFilterBar } from "./ProjectFilterBar";
import { ProjectDetailPanel } from "./ProjectDetailPanel";
import { ProjectMetricCards } from "./ProjectMetricCards";
import { SUPPORT_REGIONS, formatRegionDisplay } from "@features/supportCore";
import type { IProjectNavigationProps } from "./types";

export const ReadOnlyProjects: React.FC<
  { projects: readonly ISupportProject[] } & IProjectNavigationProps
> = ({
  projects,
  contextFilter,
  hasContext,
  onClearContext,
  canViewAssets,
  canViewCustomers,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const vm = { records: projects };
  const listVM = useProjectList(vm, [], contextFilter);
  const pagination = usePagination<ISupportProject>(
    listVM.filteredProjects,
    10,
    [
      contextFilter.customerCode,
      contextFilter.projectId,
      contextFilter.deviceId,
      contextFilter.invalid,
    ],
  );
  
  const contextProjectLabel =
    listVM.contextProjectCode || `#${contextFilter.projectId || ""}`;
  const contextMessage =
    contextFilter.deviceId
      ? `Thiết bị #${contextFilter.deviceId}`
      : contextFilter.customerCode && contextFilter.projectId
      ? `Dự án ${contextProjectLabel} (KH: ${contextFilter.customerCode})`
      : contextFilter.customerCode
      ? `Khách hàng ${contextFilter.customerCode}`
      : `Dự án ${contextProjectLabel}`;

  const getProjectStatus = (project: ISupportProject) => {
    const warning = project.customerWarning?.toLowerCase() || "";
    if (warning.includes("hết hạn") || warning.includes("expired")) return "expired";
    if (warning.includes("ngưng áp dụng") || warning.includes("chưa bắt đầu") || warning.includes("inactive") || !project.isActive || project.status?.toLowerCase() === "draft") return "inactive";
    return "active";
  };

  const metricSource = listVM.filteredProjects;
  const totalCount = metricSource.length;
  const activeCount = metricSource.filter(p => getProjectStatus(p) === "active").length;
  const inactiveCount = metricSource.filter(p => getProjectStatus(p) === "inactive").length;
  const expiredCount = metricSource.filter(p => getProjectStatus(p) === "expired").length;

  const [detailProject, setDetailProject] = React.useState<ISupportProject | null>(null);

  const regionOptions = [{ value: "", label: "Tất cả" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const statusOptions = [{ value: "all", label: "Tất cả" }, { value: "active", label: "Đang áp dụng" }, { value: "inactive", label: "Ngưng áp dụng" }, { value: "expired", label: "Hết hạn" }];

  return (
    <PageLayout title="Danh mục Dự án hỗ trợ" description="Quản lý danh sách và thông tin chi tiết của các Dự án hỗ trợ.">
      <ProjectMetricCards totalCount={totalCount} activeCount={activeCount} inactiveCount={inactiveCount} expiredCount={expiredCount} />
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "16px" }}>
        <ProjectFilterBar
          isMobile={isMobile}
          contextFilter={
            hasContext
              ? { message: contextMessage, invalid: contextFilter.invalid, hasMatches: listVM.contextMatchCount > 0, onClear: onClearContext }
              : undefined
          }
          searchTerm={listVM.searchTerm}
          setSearchTerm={listVM.setSearchTerm}
          selectedRegion={listVM.selectedRegion}
          setSelectedRegion={listVM.setSelectedRegion}
          regionOptions={regionOptions}
          selectedStatus={listVM.selectedStatus}
          setSelectedStatus={listVM.setSelectedStatus}
          statusOptions={statusOptions}
          startDate={listVM.startDate}
          setStartDate={listVM.setStartDate}
          endDate={listVM.endDate}
          setEndDate={listVM.setEndDate}
        />
        <ProjectTable
          projects={pagination.paginatedItems}
          isMobile={isMobile || isTablet}
          hasManageRole={false}
          onEdit={() => {}}
          onViewDetails={setDetailProject}
          getAssetsHref={
            canViewAssets
              ? (project) => buildAssetsByProjectPath(project.id)
              : undefined
          }
          getCustomerHref={
            canViewCustomers
              ? (project) =>
                  project.customerCode
                    ? buildCustomerPath(project.customerCode)
                    : undefined
              : undefined
          }
          emptyTitle={
            hasContext && listVM.contextMatchCount === 0
              ? "Không tìm thấy dự án theo liên kết"
              : undefined
          }
          emptyDescription={
            hasContext && listVM.contextMatchCount === 0
              ? "Không có Dự án phù hợp trong phạm vi dữ liệu của bạn."
              : undefined
          }
        />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredProjects.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
        />
      </div>
      <ProjectDetailPanel
        isOpen={!!detailProject}
        onDismiss={() => setDetailProject(null)}
        project={detailProject}
        getAssetsHref={
          canViewAssets
            ? (project) => buildAssetsByProjectPath(project.id)
            : undefined
        }
        getCustomerHref={
          canViewCustomers
            ? (project) => project.customerCode
              ? buildCustomerPath(project.customerCode)
              : undefined
            : undefined
        }
      />
    </PageLayout>
  );
};
