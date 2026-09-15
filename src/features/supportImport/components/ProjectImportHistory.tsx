import * as React from "react";
import { Icon } from "@fluentui/react";
import { useIsMobile } from "@core/hooks";
import ActionButton from "@core/ui/buttons/ActionButton";
import { PageState } from "@core/ui/page/PageState";
import { InlineAlert } from "@core/ui/InlineAlert";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PaginationControls } from "@core/ui/pagination";
import type { IProjectImportHistoryEntry, IProjectImportHistoryService } from "../models/IProjectImportHistory";
import { PROJECT_IMPORT_BATCH_LABELS } from "../constants/projectImportComparison";
import { useProjectImportHistoryVM } from "../viewmodels/useProjectImportHistoryVM";
import styles from "./ProjectImportHistory.module.scss";

const DEFAULT_PAGE_SIZE = 10;

export interface IProjectImportHistoryProps { service: IProjectImportHistoryService; }

type ImportBatchStatus = keyof typeof PROJECT_IMPORT_BATCH_LABELS;

const STATUS_ICONS: Record<ImportBatchStatus, string> = {
  Completed: "CheckMark",
  PartiallyFailed: "Warning",
  Failed: "ErrorBadge",
};

const STATUS_CLASSES: Record<ImportBatchStatus, string> = {
  Completed: styles.statusCompleted,
  PartiallyFailed: styles.statusPartiallyFailed,
  Failed: styles.statusFailed,
};

function formatHistoryDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("vi-VN");
}

function LegacyTag(): JSX.Element {
  return <span className={styles.legacyTag}><Icon iconName="Info" className={styles.statusIcon} /> Chỉ có thống kê</span>;
}

function StatusBadge({ status }: { status: IProjectImportHistoryEntry["status"] }): JSX.Element {
  const known = status in STATUS_CLASSES ? (status as ImportBatchStatus) : undefined;
  const label = PROJECT_IMPORT_BATCH_LABELS[status as ImportBatchStatus] || status;
  return (
    <span className={`${styles.statusBadge} ${known ? STATUS_CLASSES[known] : ""}`}>
      {known && <Icon iconName={STATUS_ICONS[known]} className={styles.statusIcon} />}
      {label}
    </span>
  );
}

function HistoryStats({ entry }: { entry: IProjectImportHistoryEntry }): JSX.Element {
  return (
    <div className={styles.statsRow}>
      <span className={`${styles.statChip} ${styles.statChipTotal}`}>{entry.totalRows} dòng</span>
      {entry.newRows > 0 && <span className={`${styles.statChip} ${styles.statChipNew}`}>{entry.newRows} dòng tạo thiết bị mới</span>}
      {entry.skippedRows > 0 && <span className={styles.statChip}>{entry.skippedRows} dòng dùng thiết bị đã có</span>}
      {entry.failedRows > 0 && <span className={`${styles.statChip} ${styles.statChipDanger}`}>{entry.failedRows} lỗi</span>}
      {entry.conflictRows > 0 && <span className={`${styles.statChip} ${styles.statChipWarning}`}>{entry.conflictRows} khác dữ liệu</span>}
    </div>
  );
}

export const ProjectImportHistory: React.FC<IProjectImportHistoryProps> = ({ service }) => {
  const vm = useProjectImportHistoryVM(service);
  const isMobile = useIsMobile(768);
  const isTabletOrMobile = useIsMobile(1024);
  const isTablet = isTabletOrMobile && !isMobile;
  const legacyCount = vm.entries.filter(entry => !entry.hasSnapshot).length;
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [pageLoading, setPageLoading] = React.useState(false);
  const pageItems = vm.entries.slice((page - 1) * pageSize, page * pageSize);
  const canGoNext = !pageLoading && (page * pageSize < vm.entries.length || !!vm.nextLink);
  const goToPage = async (target: number): Promise<void> => {
    const minCount = target * pageSize;
    if (minCount > vm.entries.length && vm.nextLink) {
      setPageLoading(true);
      await vm.ensureLoaded(minCount);
      setPageLoading(false);
    }
    setPage(target);
  };
  const changePageSize = async (size: number): Promise<void> => {
    setPageSize(size);
    setPage(1);
    if (size > vm.entries.length && vm.nextLink) {
      setPageLoading(true);
      await vm.ensureLoaded(size);
      setPageLoading(false);
    }
  };
  const columns: Column<IProjectImportHistoryEntry>[] = isTablet ? [
    { id: "identity", title: "Lần nhập", width: "42%", wrapText: true, render: entry => <div className={styles.fileCell}><strong>{entry.fileName}</strong><span>{entry.code}</span><span className={styles.fileMeta}>{formatHistoryDate(entry.importedAt)} · {entry.importedByName || entry.importedByEmail || "Chưa rõ người nhập"}</span>{!entry.hasSnapshot && <LegacyTag />}</div> },
    { id: "stats", title: "Thống kê", width: "40%", wrapText: true, render: entry => <HistoryStats entry={entry} /> },
    { id: "status", title: "Kết quả", width: "18%", render: entry => <StatusBadge status={entry.status} /> },
  ] : [
    { id: "file", title: "Tập tin", width: "22%", wrapText: true, render: entry => <div className={styles.fileCell}><strong>{entry.fileName}</strong><span className={styles.fileCode}>{entry.code}</span>{!entry.hasSnapshot && <LegacyTag />}</div> },
    { id: "time", title: "Thời điểm nhập", width: "18%", render: entry => formatHistoryDate(entry.importedAt) },
    { id: "user", title: "Người nhập", width: "17%", wrapText: true, render: entry => <div className={styles.mobileCardUser}><Icon iconName="Contact" aria-hidden="true" /><span>{entry.importedByName || entry.importedByEmail || "Chưa rõ"}</span></div> },
    { id: "stats", title: "Thống kê", width: "30%", wrapText: true, render: entry => <HistoryStats entry={entry} /> },
    { id: "status", title: "Kết quả", width: "13%", render: entry => <StatusBadge status={entry.status} /> },
  ];

  const handleReload = (): void => { setPage(1); vm.reload(); };

  if (vm.loading && vm.entries.length === 0) return <div className={styles.emptyStateCard}><PageState kind="loading" message="Đang tải lịch sử nhập dữ liệu..." /></div>;
  if (vm.error && vm.entries.length === 0) return <PageState kind="error" message={vm.error} action={{ label: "Thử lại", onClick: handleReload }} />;
  if (!vm.loading && !vm.error && vm.entries.length === 0) return <div className={styles.emptyStateCard}><PageState kind="empty" message="Chưa có lịch sử nhập dữ liệu dự án." /></div>;

  return <section aria-label="Lịch sử nhập dữ liệu dự án">
    {legacyCount > 0 && <InlineAlert type="info" className={styles.legacyNotice} message={`Có ${legacyCount} lần nhập cũ chỉ lưu thống kê, chưa có dữ liệu chi tiết.`} />}
    {vm.error && <PageState kind="error" message={vm.error} action={{ label: "Thử lại", onClick: handleReload }} />}
    {isMobile ? <>
      <div className={styles.mobileList}>{vm.entries.map(entry => <article key={entry.id} className={styles.mobileCard}>
        <div className={styles.mobileCardHeader}>
          <div><strong className={styles.mobileCardFileName}>{entry.fileName}</strong><div className={styles.mobileCardCode}>{entry.code}</div></div>
          <StatusBadge status={entry.status} />
        </div>
        <div className={styles.mobileCardMeta}>{formatHistoryDate(entry.importedAt)}</div>
        <div className={styles.mobileCardUser}>{entry.importedByName || entry.importedByEmail || "Chưa rõ người nhập"}</div>
        <div className={styles.mobileCardStats}><HistoryStats entry={entry} /></div>
        {!entry.hasSnapshot && <div className={styles.mobileLegacyTag}><LegacyTag /></div>}
      </article>)}</div>
      {vm.nextLink && <div className={`${styles.loadMoreRow} ${styles.loadMoreRowMobile}`}><ActionButton className={styles.fullWidthAction} variant="ghost" iconName="ChevronDown" label="Tải thêm lịch sử" loading={vm.loading} onClick={vm.loadMore} /></div>}
    </> : <div className={styles.tableCard}>
      <DataTable items={pageItems} columns={columns} compact={isTablet} scrollMode="page" loading={pageLoading} />
      <PaginationControls
        mode="cursor"
        currentPage={page}
        pageSize={pageSize}
        totalItems={vm.entries.length}
        pageItemCount={pageItems.length}
        canPrevious={page > 1}
        canNext={canGoNext}
        onPrevious={() => setPage(current => current - 1)}
        onNext={() => void goToPage(page + 1)}
        onPageSizeChange={size => void changePageSize(size)}
        unit="lần nhập"
      />
    </div>}
  </section>;
};

export default ProjectImportHistory;
