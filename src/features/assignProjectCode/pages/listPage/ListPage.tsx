import * as React from "react";
import { useDebounce } from "@core/hooks";
import { useNavigate } from "react-router-dom";
import styles from "./ListPage.module.scss";
import { YearSelector, SearchBox } from "@core/ui";
import { ProjectCodeTable } from "../../components/ProjectCodeTable";
import { BUFilter } from "../../components/BUFilter";
import { StatsTooltip } from "../../components/StatsTooltip";
import { ColumnPicker } from "../../components/ColumnPicker";
import { DetailPanel } from "../../components/DetailPanel/DetailPanel";
import { useDetailPanelVM } from "../../viewmodels/detail/useDetailPanelVM";
import { useAssignProjectCodeContext } from "../../context/AssignProjectCodeContext";
import {
  formControlStyles,
  usePagination,
  PaginationControls,
  useToast,
  InlineAlert,
  AccessDenied,
  Spinner,
} from "@core/ui";
import { safeAction, removeVietnameseTones, createLogger } from "@core/helper";
import type { IMergedProjectItem } from "../../models/IMergedProjectItem";
import { Icon } from "@fluentui/react";
import { DeleteButton } from "@core/ui/buttons";
import { UserRole, type ColumnKey, type IChangeLogEntry } from "../../config/constants";
import ChangeLogModal from "../../components/ChangeLogModal/ChangeLogModal";

const logger = createLogger("ListPage");
const EMPTY_SET = new Set<number>();

const ProjectCodeListPage: React.FC = () => {
  const ctx = useAssignProjectCodeContext();

  // ── DEBUG: kiểm tra role khi vào list page ──
  React.useEffect(() => {
    logger.table({
      userRole: ctx.userRole,
      roleResolved: ctx.roleResolved,
      isViewer: ctx.isViewer,
      isAlsoLeaderBU: ctx.isAlsoLeaderBU,
      userDepartmentCodes: ctx.userDepartmentCodes,
    });
  }, [ctx.userRole, ctx.roleResolved]);

  const navigate = useNavigate();
  const toast = useToast();

  const [searchTerm, setSearchTerm] = React.useState("");
  const debouncedSearch = useDebounce(searchTerm, 300);
  const [buFilter, setBuFilter] = React.useState<string>("");
  const [amFilter, setAmFilter] = React.useState<string>("");
  const [selectedIds, setSelectedIds] = React.useState<Set<number>>(new Set());
  const [activeStatFilter, setActiveStatFilter] = React.useState<
    "submitted" | "approved" | "rejected" | null
  >(null);
  const [logModal, setLogModal] = React.useState<{
    isOpen: boolean;
    entries: IChangeLogEntry[];
    projectName: string;
  }>({ isOpen: false, entries: [], projectName: "" });

  // ── DetailPanel state ─────────────────────────────────────────────────────────
  const [selectedItem, setSelectedItem] = React.useState<IMergedProjectItem | null>(null);
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [panelSubmitting, setPanelSubmitting] = React.useState(false);

  const { isApprover, flowResult, loadingApprovers } = useDetailPanelVM({
    item: selectedItem,
    userRole: ctx.userRole,
    isAlsoLeaderBU: ctx.isAlsoLeaderBU,
    userDepartmentCodes: ctx.userDepartmentCodes,
    departmentService: ctx.departmentService,
  });

  // ── Column visibility ────────────────────────────────────────────────────────
  const defaultColumns = React.useMemo(() => {
    const base = new Set<ColumnKey>([
      "procurementMethod",
      "budget",
      "author",
      "am",
    ]);
    if (ctx.userRole === UserRole.TGD || ctx.userRole === UserRole.PTGD) {
      base.add("bu");
    }
    return base;
  }, [ctx.userRole]);

  const [visibleColumns, setVisibleColumns] = React.useState<Set<ColumnKey>>(
    defaultColumns,
  );

  const toggleColumn = React.useCallback((key: ColumnKey): void => {
    setVisibleColumns((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  React.useEffect(() => {
    setSearchTerm("");
    setBuFilter("");
    setAmFilter("");
    setSelectedIds(new Set());
    setActiveStatFilter(null);
  }, [ctx.year]);

  React.useEffect(() => {
    setSelectedIds(new Set());
  }, [buFilter, amFilter]);

  // ── Role-based filter visibility ─────────────────────────────────────────────
  const accessDenied = ctx.roleResolved && !ctx.userRole;
  const canFilterByBU =
    ctx.userRole === UserRole.TGD || ctx.userRole === UserRole.PTGD;
  const canFilterByAM =
    ctx.userRole === UserRole.LeaderBU ||
    ctx.userRole === UserRole.TGD ||
    ctx.userRole === UserRole.PTGD;

  // ── AM filter options ────────────────────────────────────────────────────────
  const amOptions = React.useMemo(() => {
    const amSet = new Map<string, string>();
    for (const item of ctx.mergedItems) {
      if (item.authorEmail && item.authorName) {
        amSet.set(item.authorEmail.toLowerCase(), item.authorName);
      }
    }
    const options = [
      { value: "", label: "Tất cả AM" },
      ...Array.from(amSet.entries())
        .map(([email, name]) => ({
          value: email,
          label: name,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    ];

    return options;
  }, [ctx.mergedItems]);

  // ── Filtered items ───────────────────────────────────────────────────────────
  const filteredItems = React.useMemo(() => {
    let items = ctx.mergedItems;
    if (debouncedSearch.trim()) {
      const normalizedSearch = removeVietnameseTones(
        debouncedSearch.trim().toLowerCase(),
      );
      items = items.filter((item) => {
        const fields = [
          item.projectName,
          item.title,
          item.code,
          item.investor,
          item.authorName,
          item.bu,
          item.typeOfBusiness,
          item.procurementMethod,
          item.description,
        ];
        return fields.some(
          (f) =>
            f &&
            removeVietnameseTones(f.toLowerCase()).includes(normalizedSearch),
        );
      });
    }
    if (buFilter) {
      items = items.filter((item) => item.bu === buFilter);
    }
    if (amFilter) {
      items = items.filter(
        (item) => item.authorEmail?.toLowerCase() === amFilter,
      );
    }
    if (activeStatFilter) {
      items = items.filter((item) => {
        if (activeStatFilter === "submitted") {
          return (
            item.status === "Submitted" ||
            item.status === "PendingBUApproval" ||
            item.status === "PendingBODApproval"
          );
        }
        if (activeStatFilter === "approved") {
          return item.status === "Approved";
        }
        if (activeStatFilter === "rejected") {
          return item.status === "Rejected";
        }
        return true;
      });
    }
    return items;
  }, [ctx.mergedItems, buFilter, amFilter, activeStatFilter, debouncedSearch]);

  const {
    paginatedItems,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = usePagination(filteredItems, 10, [ctx.year, buFilter, amFilter, debouncedSearch]);

  React.useEffect(() => {
    setSelectedIds(new Set());
  }, [currentPage]);



  const handleDelete = async (item: IMergedProjectItem) => {
    const result = await safeAction(
      () => ctx.service.deleteCode(ctx.year, item.id),
      `Xóa mã dự án #${item.id}`,
    );
    if (!result.success) {
      toast.error(result.error, { title: "Xóa thất bại" });
      return;
    }
    toast.success(`Đã xóa mã dự án #${item.id}`);
    ctx.reload();
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    const results = await Promise.all(
      ids.map((id) =>
        safeAction(
          () => ctx.service.deleteCode(ctx.year, id),
          `Xóa mã dự án #${id}`,
        ),
      ),
    );
    const failures = results.filter((r) => !r.success);
    if (failures.length > 0) {
      toast.error(
        `${failures.length}/${ids.length} mã dự án xóa thất bại.`,
        { title: "Xóa hàng loạt" },
      );
    } else {
      toast.success(`Đã xóa ${ids.length} mã dự án.`);
    }
    setSelectedIds(new Set());
    ctx.reload();
  };

  const handleStatCardClick = (
    key: "submitted" | "approved" | "rejected",
  ) => {
    setActiveStatFilter((prev) => (prev === key ? null : key));
  };

  const handleShowLog = (item: IMergedProjectItem) => {
    let entries: IChangeLogEntry[] = [];
    if (item.changeLog) {
      try {
        entries = JSON.parse(item.changeLog);
      } catch (err) {
        logger.error("Parse ChangeLog error:", err);
      }
    }
    setLogModal({
      isOpen: true,
      entries,
      projectName: item.projectName || item.title,
    });
  };

  // ── DetailPanel handlers ───────────────────────────────────────────────────────
  const handleRowClick = React.useCallback((item: IMergedProjectItem) => {
    setSelectedItem(item);
    setPanelOpen(true);
  }, []);

  const handlePanelClose = React.useCallback(() => {
    setPanelOpen(false);
  }, []);

  const handlePanelEdit = React.useCallback(() => {
    if (selectedItem) {
      setPanelOpen(false);
      navigate(`/assign-project-code/edit/${selectedItem.id}`);
    }
  }, [selectedItem, navigate]);

  const handlePanelApprove = React.useCallback(async () => {
    if (!selectedItem || panelSubmitting) return;
    setPanelSubmitting(true);
    try {
      await ctx.handleApprove(selectedItem);
      toast.success("Phê duyệt thành công!");
      setPanelOpen(false);
    } catch {
      toast.error("Phê duyệt thất bại. Vui lòng thử lại.");
    } finally {
      setPanelSubmitting(false);
    }
  }, [selectedItem, panelSubmitting, ctx, toast]);

  const handlePanelReject = React.useCallback(async (reason: string) => {
    if (!selectedItem || panelSubmitting) return;
    setPanelSubmitting(true);
    try {
      await ctx.handleReject(selectedItem, reason);
      toast.success("Đã từ chối đơn thành công!");
      setPanelOpen(false);
    } catch {
      toast.error("Từ chối thất bại. Vui lòng thử lại.");
    } finally {
      setPanelSubmitting(false);
    }
  }, [selectedItem, panelSubmitting, ctx, toast]);

  if (!ctx.roleResolved || ctx.loading) {
    const label = !ctx.roleResolved
      ? "Đang kiểm tra phân quyền..."
      : "Đang tải dữ liệu...";
    return (
      <div className={styles.listPageWrap} style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 320 }}>
        <Spinner size="large" label={label} />
      </div>
    );
  }

  if (accessDenied) {
    return (
      <AccessDenied
        message="Bạn không thuộc phòng ban được phép truy cập chức năng Cấp mã dự án. Vui lòng liên hệ quản trị viên."
      />
    );
  }

  return (
    <div className={styles.listPageWrap}>
      <div className={styles.headerContainer}>
        <div className={styles.headerLayout}>
          <h2>Cấp mã dự án</h2>
          {!ctx.isViewer && (
            <button
              className={formControlStyles.buttonPrimary}
              onClick={() => navigate("/assign-project-code/create")}
            >
              <Icon iconName="Add" style={{ marginRight: 6 }} /> Tạo yêu cầu
            </button>
          )}
        </div>

        <div className={styles.actions}>
          <SearchBox
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Tìm kiếm dự án..."
          />
          <div className={styles.filterDropdown}>
            <YearSelector
              value={ctx.year}
              options={ctx.yearOptions}
              onChange={ctx.setYear}
            />
          </div>
          {canFilterByBU && (
            <div className={styles.filterDropdown}>
              <BUFilter
                value={buFilter}
                options={ctx.buOptions}
                onChange={setBuFilter}
              />
            </div>
          )}
          {canFilterByAM && (
            <div className={styles.filterDropdown}>
              <BUFilter
                value={amFilter}
                options={amOptions}
                onChange={setAmFilter}
              />
            </div>
          )}

          {/* Thống kê dropdown */}
          {ctx.statCards.length > 0 && (
            <StatsTooltip
              statCards={ctx.statCards}
              activeStatFilter={activeStatFilter}
              onStatCardClick={handleStatCardClick}
            />
          )}

          {/* Hiển thị column picker */}
          <ColumnPicker
            visibleColumns={visibleColumns}
            onToggle={toggleColumn}
            onClearAll={() => setVisibleColumns(new Set([]))}
          />
        </div>

        {!ctx.isViewer && selectedIds.size > 0 && (
          <div className={styles.bulkActions}>
            <DeleteButton
              variant="full"
              label={`Xóa đã chọn (${selectedIds.size})`}
              onClick={handleBulkDelete}
              confirmDialog={{
                title: "Xóa hàng loạt",
                message: `Bạn chắc chắn muốn xóa ${selectedIds.size} mã dự án đã chọn?`,
              }}
            />
          </div>
        )}
      </div>

      <InlineAlert type="error" message={ctx.error} />
      <InlineAlert type="warning" message={ctx.warning} />



      <ProjectCodeTable
        items={paginatedItems}
        onEdit={(h) => navigate(`/assign-project-code/edit/${h.id}`)}
        onDelete={handleDelete}
        onRowClick={handleRowClick}
        selectedIds={ctx.isViewer ? EMPTY_SET : selectedIds}
        onSelectionChange={ctx.isViewer ? undefined : setSelectedIds}
        emptyTitle={`Không có mã dự án nào cho năm ${ctx.year}`}
        emptyDescription="Hãy chọn năm khác hoặc thêm mã dự án mới."
        canEditItem={ctx.canEditItem}
        canDeleteItem={ctx.canDeleteItem}
        visibleColumns={visibleColumns}
        onShowLog={handleShowLog}
      />

      <PaginationControls
        currentPage={currentPage}
        totalPages={totalPages}
        pageSize={pageSize}
        totalItems={filteredItems.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />

      <ChangeLogModal
        isOpen={logModal.isOpen}
        entries={logModal.entries}
        projectName={logModal.projectName}
        onClose={() => setLogModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {selectedItem && (
        <DetailPanel
          item={selectedItem}
          isOpen={panelOpen}
          onClose={handlePanelClose}
          canEdit={ctx.canEditItem(selectedItem)}
          isApprover={isApprover}
          onEdit={handlePanelEdit}
          onApprove={handlePanelApprove}
          onReject={handlePanelReject}
          flowResult={flowResult}
          loadingApprovers={loadingApprovers}
          submitting={panelSubmitting}
        />
      )}
    </div>
  );
};

export default ProjectCodeListPage;
