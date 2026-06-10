import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IPlan } from "../../../models/IPlan";
import PlanMobileCard from "../../../components/PlanMobileCard/PlanMobileCard";
import { PaginationControls } from "@core/ui";
import styles from "../ListPage.module.scss";

interface IPlanListMobileProps {
  paginatedItems: IPlan[];
  isFirstLoad: boolean;
  localSearch: string;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;
  onRowClick: (p: IPlan) => void;
  onEdit: (p: IPlan) => void;
  onDelete: (p: IPlan) => void;
  onAddClick: () => void;
}

export const PlanListMobile: React.FC<IPlanListMobileProps> = ({
  paginatedItems,
  isFirstLoad,
  localSearch,
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  setCurrentPage,
  setPageSize,
  onRowClick,
  onEdit,
  onDelete,
  onAddClick,
}) => {
  return (
    <div className={styles.mobileCardList}>
      {isFirstLoad ? (
        <div className={styles.mobileLoading}>
          <Icon iconName="ProgressRingDots" style={{ fontSize: 24, color: "#006aad" }} />
          <span>Đang tải kế hoạch...</span>
        </div>
      ) : paginatedItems.length === 0 ? (
        <div className={styles.mobileEmpty}>
          <Icon iconName="TaskManager" style={{ fontSize: 40, color: "#d1d5db", display: "block", marginBottom: 12 }} />
          <p style={{ margin: 0, fontWeight: 600, color: "#6b7280" }}>Chưa có kế hoạch nào</p>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "#9ca3af" }}>
            {localSearch ? "Không tìm thấy kế hoạch phù hợp." : "Thêm kế hoạch mới để bắt đầu."}
          </p>
        </div>
      ) : (
        paginatedItems.map((plan) => (
          <PlanMobileCard
            key={plan.id}
            plan={plan}
            onClick={onRowClick}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))
      )}

      {paginatedItems.length > 0 && (
        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      )}

      {/* FAB */}
      <button
        type="button"
        className={styles.fab}
        onClick={onAddClick}
        title="Thêm kế hoạch mới"
      >
        <Icon iconName="Add" style={{ fontSize: 24, color: "#fff" }} />
      </button>
    </div>
  );
};

export default PlanListMobile;
