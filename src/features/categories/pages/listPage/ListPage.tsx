import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useCategoryContext } from "../../context/CategoryContext";
import { CATEGORY_GROUPS } from "../../config/constants";
import { InlineAlert, DataLoader, usePagination } from "@core/ui";
import { useDebounce } from "@core/hooks";
import { CategoryListDesktop } from "./desktop/CategoryListDesktop";
import { CategoryListMobile } from "./mobile/CategoryListMobile";
import styles from "./ListPage.module.scss";

const CategoryListPage: React.FC = () => {
  const ctx = useCategoryContext();
  const navigate = useNavigate();

  const [localSearch, setLocalSearch] = React.useState("");
  const [isMobile, setIsMobile] = React.useState(
    typeof window !== "undefined" ? window.innerWidth <= 768 : false,
  );
  const debouncedSearch = useDebounce(localSearch, 250);

  React.useEffect(() => {
    ctx.setSearchTerm(debouncedSearch);
  }, [ctx.setSearchTerm, debouncedSearch]);

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleGroupSelect = React.useCallback(
    (key: string) => {
      ctx.setSelectedGroup(key);
      setLocalSearch("");
      ctx.setSearchTerm("");
    },
    [ctx.setSearchTerm, ctx.setSelectedGroup],
  );

  const {
    paginatedItems,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = usePagination(ctx.groupedItems, 10, [ctx.selectedGroup, debouncedSearch]);

  const selectedGroupMeta = React.useMemo(
    () => CATEGORY_GROUPS.find((group) => group.key === ctx.selectedGroup),
    [ctx.selectedGroup],
  );

  const emptyDescription = ctx.searchTerm
    ? "Không tìm thấy danh mục phù hợp."
    : "Nhóm này chưa có danh mục nào.";

  const viewProps = {
    groups: CATEGORY_GROUPS,
    selectedGroup: ctx.selectedGroup,
    selectedGroupMeta,
    onGroupSelect: handleGroupSelect,
    searchValue: localSearch,
    onSearchChange: setLocalSearch,
    canManage: ctx.isManager,
    onCreate: () => navigate("create"),
    onEdit: (id: number) => navigate(`edit/${id}`),
    onDelete: async (id: number) => {
      await ctx.handleDelete(id);
    },
    items: paginatedItems,
    allItemsCount: ctx.groupedItems.length,
    loading: ctx.loading && ctx.groupedItems.length === 0,
    emptyDescription,
    currentPage,
    totalPages,
    pageSize,
    onPageChange: setCurrentPage,
    onPageSizeChange: setPageSize,
  };

  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={
        !ctx.roleResolved
          ? "Đang kiểm tra phân quyền..."
          : "Đang tải danh mục..."
      }
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Danh mục."
      showBackButton={false}
    >
      <div className={styles.pageShell}>
        <InlineAlert type="error" message={ctx.error} />

        {isMobile ? (
          <CategoryListMobile {...viewProps} />
        ) : (
          <CategoryListDesktop {...viewProps} />
        )}
      </div>
    </DataLoader>
  );
};

export default CategoryListPage;
