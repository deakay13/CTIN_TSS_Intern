import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import { SUPPORT_REGIONS, formatRegionDisplay } from "@features/supportCore";
import type { ISupportCategory } from "../../models/ISupportCategory";
import type { IMdmListContextFilter } from "../../navigation/mdmNavigation";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useCategoryList } from "../../viewmodels/useCategoryList";
import { CategoryTable } from "./CategoryTable";
import { CategoryFilterBar } from "./CategoryFilterBar";
import { CategoryMetricCards } from "./CategoryMetricCards";

export interface ICategoryNavigationProps {
  readonly contextFilter: IMdmListContextFilter;
  readonly hasContext: boolean;
  readonly onClearContext: () => void;
  readonly getProjectsHref?: (category: ISupportCategory) => string | undefined;
  readonly canCreateProjects: boolean;
}

export const ReadOnlyCategories: React.FC<{ categories: readonly ISupportCategory[] } & ICategoryNavigationProps> = ({
  categories,
  contextFilter,
  hasContext,
  onClearContext,
  getProjectsHref,
  canCreateProjects: _canCreateProjects,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const vm = { records: categories };
  const listVM = useCategoryList(vm, contextFilter);
  const pagination = usePagination<ISupportCategory>(
    listVM.filteredCategories,
    10,
    [contextFilter.customerCode, contextFilter.invalid],
  );

  const totalCount = categories.length;
  const activeCount = categories.filter((c) => c.isActive).length;
  const inactiveCount = categories.filter((c) => !c.isActive).length;

  const regionOptions = [{ value: "", label: "Tất cả khu vực" }, { value: "Toàn quốc", label: "Toàn quốc" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const serviceGroupOptions = [{ value: "", label: "Tất cả nhóm dịch vụ" }, { value: "Bảo hành", label: "Bảo hành" }, { value: "Sau dự án", label: "Sau dự án" }, { value: "Hỗ trợ", label: "Hỗ trợ" }];
  const statusOptions = [{ value: "all", label: "Tất cả trạng thái" }, { value: "active", label: "Hoạt động" }, { value: "inactive", label: "Không hoạt động" }];

  return (
    <PageLayout title="Danh mục Khách hàng" description="Quản lý chi tiết Mã Khách hàng, Tên Khách hàng, Khu vực, Nhóm dịch vụ và Trạng thái.">
      <CategoryMetricCards totalCount={totalCount} activeCount={activeCount} inactiveCount={inactiveCount} />
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "0px" }}>
        <CategoryFilterBar
          isMobile={isMobile}
          {...listVM}
          regionOptions={regionOptions}
          serviceGroupOptions={serviceGroupOptions}
          statusOptions={statusOptions}
          contextFilter={
            hasContext
              ? { message: `Khách hàng: ${contextFilter.customerCode || ""}`, invalid: contextFilter.invalid, hasMatches: listVM.contextMatchCount > 0, onClear: onClearContext }
              : undefined
          }
        />
        <CategoryTable
          categories={pagination.paginatedItems}
          isMobile={isMobile || isTablet}
          hasManageRole={false}
          onEdit={() => {}}
          getProjectsHref={getProjectsHref}
          emptyTitle={
            hasContext && listVM.contextMatchCount === 0
              ? "Không tìm thấy khách hàng theo liên kết"
              : undefined
          }
          emptyDescription={
            hasContext && listVM.contextMatchCount === 0
              ? "Khách hàng không tồn tại trong phạm vi dữ liệu của bạn."
              : undefined
          }
        />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredCategories.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
        />
      </div>
    </PageLayout>
  );
};
