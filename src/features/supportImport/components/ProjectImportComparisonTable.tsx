import * as React from "react";
import { Dropdown, Icon, SearchBox, type IDropdownOption, type IDropdownStyles, type ISearchBoxStyles } from "@fluentui/react";
import { useIsMobile } from "@core/hooks";
import ActionButton from "@core/ui/buttons/ActionButton";
import { Modal } from "@core/ui/Modal";
import { PageState } from "@core/ui/page/PageState";
import { PaginationControls } from "@core/ui/pagination";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import type { IProjectImportComparisonRow, IProjectImportFieldComparison, IProjectImportHeldRow } from "../models/IProjectImportComparison";
import { useProjectImportComparisonVM } from "../viewmodels/useProjectImportComparisonVM";

export interface IProjectImportComparisonTableProps {
  rows: readonly IProjectImportComparisonRow[];
  heldRows?: readonly IProjectImportHeldRow[];
}

const PROJECT_FIELD_KEYS = new Set<string>([
  "projectCode",
  "projectName",
  "po",
  "customer",
  "startDate",
  "endDate",
  "customerWarning",
]);

const SEARCH_STYLES: Partial<ISearchBoxStyles> = {
  root: {
    height: 46,
    borderRadius: 8,
    padding: "0 12px",
    border: "1px solid #cbd5e1",
    background: "#ffffff",
    boxShadow: "0 1px 2px 0 rgba(15, 23, 42, 0.04)",
    transition: "border-color 220ms cubic-bezier(0.4, 0, 0.2, 1), box-shadow 220ms cubic-bezier(0.4, 0, 0.2, 1)",
    selectors: {
      "::after": { border: 0 },
      ":hover": { borderColor: "#0078d4", boxShadow: "0 2px 4px -1px rgba(0, 120, 212, 0.1)" },
      ":focus-within": {
        borderColor: "#0078d4",
        boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.16)",
        background: "var(--color-surface-base)",
      },
      "@media (prefers-reduced-motion: reduce)": { transition: "none" },
    },
  },
  field: {
    fontSize: 14,
    color: "var(--color-neutral-800)",
    selectors: { "@media (max-width: 768px)": { fontSize: 16 } },
  },
  iconContainer: {
    color: "#0078d4",
    fontSize: 15,
    transition: "width 220ms cubic-bezier(0.4, 0, 0.2, 1)",
    selectors: { "@media (prefers-reduced-motion: reduce)": { transition: "none" } },
  },
  icon: {
    transition: "opacity 220ms cubic-bezier(0.4, 0, 0.2, 1)",
    selectors: { "@media (prefers-reduced-motion: reduce)": { transition: "none" } },
  },
  clearButton: { borderRadius: 6 },
};

const FILTER_DROPDOWN_STYLES: Partial<IDropdownStyles> = {
  title: {
    height: 46,
    lineHeight: 44,
    borderRadius: 8,
    border: "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    fontSize: 14,
    color: "#1e293b",
    boxShadow: "0 1px 2px 0 rgba(15, 23, 42, 0.04)",
    selectors: {
      ":hover": { borderColor: "#0078d4", backgroundColor: "#f8fafc" },
      ":focus": { borderColor: "#0078d4", boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.16)" },
    },
  },
  caretDownWrapper: { height: 44, lineHeight: 44, color: "#0078d4" },
  dropdownItem: { minHeight: 36, fontSize: 14, selectors: { ":hover": { backgroundColor: "#f1f5f9" } } },
  dropdownItemSelected: {
    minHeight: 36,
    fontSize: 14,
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    fontWeight: 600,
    selectors: { ":hover": { backgroundColor: "#dbeafe" } },
  },
  callout: { borderRadius: 8, border: "1px solid #cbd5e1", boxShadow: "0 10px 25px rgba(15, 23, 42, 0.16)", overflow: "hidden" },
};

const FILTER_CALLOUT_PROPS = { calloutMaxHeight: 260 };

const STATUS_COLORS: Record<string, { color: string; background: string; border: string }> = {
  new: { color: "#0b6a0b", background: "#f0fdf4", border: "#a7d8ad" },
  link: { color: "#005a9e", background: "#eff6ff", border: "#b4d6fa" },
  unchanged: { color: "#605e5c", background: "#f3f2f1", border: "#d2d0ce" },
  fill: { color: "#005a9e", background: "#eff6ff", border: "#b4d6fa" },
  conflict: { color: "#8a3700", background: "#fff4ce", border: "#f2c94c" },
  invalid: { color: "#a4262c", background: "#fff1f2", border: "#f3b2b6" },
};

export function formatProjectImportDate(value?: string): string {
  if (!value) return "Chưa có";
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) return `${Number(dateOnly[3])}/${Number(dateOnly[2])}/${dateOnly[1]}`;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("vi-VN");
}

function useComparisonLayout(): { isMobile: boolean; isTablet: boolean } {
  const isMobile = useIsMobile(768);
  const isTabletOrMobile = useIsMobile(1024);
  return { isMobile, isTablet: isTabletOrMobile && !isMobile };
}

function StatusBadge({ label, status }: { label: string; status: string }): JSX.Element {
  const colors = STATUS_COLORS[status] || STATUS_COLORS.unchanged;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 9px",
        borderRadius: 12,
        fontSize: 12,
        fontWeight: 600,
        color: colors.color,
        background: colors.background,
        border: `1px solid ${colors.border}`,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      {label}
    </span>
  );
}

function DetailResultBadge({ detail }: { detail: IProjectImportFieldComparison }): JSX.Element {
  if (detail.previous === undefined || detail.incoming === undefined) {
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          padding: "3px 9px",
          borderRadius: 12,
          fontSize: 12,
          fontWeight: 600,
          color: "#64748b",
          background: "#f8fafc",
          border: "1px solid #e2e8f0",
          whiteSpace: "normal",
        }}
      >
        {detail.resultLabel || "Chưa có dữ liệu đối chiếu"}
      </span>
    );
  }
  if (!detail.changed) {
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          padding: "3px 9px",
          borderRadius: 12,
          fontSize: 12,
          fontWeight: 600,
          color: "#475569",
          background: "#f1f5f9",
          border: "1px solid #cbd5e1",
          whiteSpace: "normal",
        }}
      >
        {detail.resultLabel || "Khớp dữ liệu"}
      </span>
    );
  }
  const isFill = !detail.previous;
  const badgeStyle = isFill
    ? { color: "#15803d", background: "#f0fdf4", border: "1px solid #bbf7d0", text: "Bổ sung" }
    : { color: "#005a9e", background: "#eff6ff", border: "1px solid #bfdbfe", text: "Khác dữ liệu — giữ giá trị SharePoint" };

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 9px",
        borderRadius: 12,
        fontSize: 12,
        fontWeight: 600,
        color: badgeStyle.color,
        background: badgeStyle.background,
        border: badgeStyle.border,
        whiteSpace: "normal",
      }}
    >
      {detail.resultLabel || badgeStyle.text}
    </span>
  );
}

function renderCellValue(value?: string, placeholder = "Chưa có dữ liệu đối chiếu", isHighlighted = false): JSX.Element {
  if (value === undefined) {
    return (
      <span
        title={placeholder}
        aria-label={placeholder}
        style={{
          display: "inline-block",
          color: "#94a3b8",
          fontWeight: 400,
          fontSize: 15,
          letterSpacing: 2,
        }}
      >
        —
      </span>
    );
  }
  if (value === "") {
    return (
      <span style={{ color: "#94a3b8", fontStyle: "italic", fontSize: 13 }}>
        Trống
      </span>
    );
  }
  return (
    <span
      style={{
        color: isHighlighted ? "#065f46" : "#1e293b",
        fontWeight: isHighlighted ? 600 : 400,
        wordBreak: "break-word",
      }}
    >
      {value}
    </span>
  );
}

function SectionHeaderRow({ title, iconName }: { title: string; iconName: string }): JSX.Element {
  return (
    <tr>
      <td
        colSpan={4}
        style={{
          padding: "8px 12px",
          background: "#f1f5f9",
          borderTop: "1px solid #e2e8f0",
          borderBottom: "1px solid #e2e8f0",
          color: "#1e293b",
          fontWeight: 700,
          fontSize: 13,
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Icon iconName={iconName} style={{ fontSize: 14, color: "#0078d4" }} />
          <span>{title}</span>
        </div>
      </td>
    </tr>
  );
}

function DetailModal({
  row,
  onClose,
  labelFor,
  heldReason,
  hasImportPlan,
}: {
  row?: IProjectImportComparisonRow;
  onClose: () => void;
  labelFor?: (status: string) => string;
  heldReason?: string;
  hasImportPlan?: boolean;
}): JSX.Element {
  const statusLabel = row && labelFor ? labelFor(row.status) : row ? row.status : "";
  const poAssignmentLabel = row?.poAssignment === "assigned" ? "Đã gắn đúng PO"
    : row?.poAssignment === "conflict" ? "Đang thuộc PO khác"
    : row?.poCode ? "Chưa gắn vào PO" : "Chưa xác định PO";

  const renderDetailRows = (details: readonly IProjectImportFieldComparison[]) => {
    return details.map(detail => {
      const isChanged = detail.changed;
      return (
        <tr key={String(detail.field)} className="tss-comparison-detail-row">
          <td
            style={{
              padding: "9px 12px",
              borderBottom: "1px solid #edebe9",
              fontWeight: 600,
              color: "#1e293b",
              verticalAlign: "middle",
            }}
          >
            {detail.label}
          </td>
          <td
            style={{
              padding: "9px 12px",
              borderBottom: "1px solid #edebe9",
              verticalAlign: "middle",
            }}
          >
            {renderCellValue(detail.previous, "Chưa có dữ liệu đối chiếu", false)}
          </td>
          <td
            style={{
              padding: "9px 12px",
              borderBottom: "1px solid #edebe9",
              verticalAlign: "middle",
              background: isChanged ? "rgba(16, 185, 129, 0.08)" : undefined,
            }}
          >
            {renderCellValue(detail.incoming, "Chưa có", isChanged)}
          </td>
          <td
            style={{
              padding: "9px 12px",
              borderBottom: "1px solid #edebe9",
              verticalAlign: "middle",
            }}
          >
            <DetailResultBadge detail={detail} />
          </td>
        </tr>
      );
    });
  };

  const projectDetails = row ? row.details.filter(d => PROJECT_FIELD_KEYS.has(String(d.field))) : [];
  const deviceDetails = row ? row.details.filter(d => !PROJECT_FIELD_KEYS.has(String(d.field))) : [];

  return (
    <Modal isOpen={!!row} onClose={onClose} title="Chi tiết đối chiếu" headerIcon="Compare" size="xlarge">
      <style>{`
        .tss-comparison-detail-row {
          transition: background-color 0.15s ease;
        }
        .tss-comparison-detail-row:hover {
          background-color: #f8fafc;
        }
      `}</style>
      {row && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Summary Info Card */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: 12,
              padding: "12px 16px",
              background: "#f8fafc",
              borderRadius: 8,
              border: "1px solid #e2e8f0",
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>Mã dự án</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>{row.projectCode || "Trống"}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>PO</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>{row.poCode || "Chưa xác định"}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>Thời hạn PO</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#334155" }}>{formatProjectImportDate(row.poServiceStartDate)} – {formatProjectImportDate(row.poServiceEndDate)}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>Nhà cung cấp</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#334155" }}>{row.supplier || "Chưa xác định"}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>Gắn thiết bị vào PO</div>
              <div><StatusBadge status={row.poAssignment === "conflict" ? "invalid" : row.poAssignment === "assigned" ? "unchanged" : "link"} label={poAssignmentLabel} /></div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>Số serial</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>{row.serialNumber || "Trống"}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>Ngày cập nhật nguồn</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#334155" }}>
                {formatProjectImportDate(row.updatedDate)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>Trạng thái dòng</div>
              <div>
                <StatusBadge status={row.status} label={statusLabel} />
              </div>
            </div>
          </div>

          {/* Comparison Table */}
          {hasImportPlan && <div role="note" style={{ overflowWrap: "anywhere" }}>
            <strong>{heldReason !== undefined ? "Tạm giữ" : "Đủ điều kiện nhập"}</strong>
            {heldReason !== undefined && <div style={{ whiteSpace: "pre-line" }}>{heldReason}</div>}
          </div>}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
              <thead>
                <tr style={{ background: "#f8fafc" }}>
                  <th style={{ textAlign: "left", padding: "10px 12px", width: "20%", borderBottom: "2px solid #cbd5e1", color: "#475569", fontWeight: 700, fontSize: 13 }}>
                    Trường dữ liệu
                  </th>
                  <th style={{ textAlign: "left", padding: "10px 12px", width: "25%", borderBottom: "2px solid #cbd5e1", color: "#475569", fontWeight: 700, fontSize: 13 }}>
                    Hiện có trên SharePoint
                  </th>
                  <th style={{ textAlign: "left", padding: "10px 12px", width: "25%", borderBottom: "2px solid #cbd5e1", color: "#475569", fontWeight: 700, fontSize: 13 }}>
                    Trong Excel
                  </th>
                  <th style={{ textAlign: "left", padding: "10px 12px", width: "30%", borderBottom: "2px solid #cbd5e1", color: "#475569", fontWeight: 700, fontSize: 13 }}>
                    Kết quả
                  </th>
                </tr>
              </thead>
              <tbody>
                {projectDetails.length > 0 && (
                  <>
                    <SectionHeaderRow title="Thông tin dự án" iconName="FabricFolder" />
                    {renderDetailRows(projectDetails)}
                  </>
                )}
                {deviceDetails.length > 0 && (
                  <>
                    <SectionHeaderRow title="Thông tin thiết bị" iconName="Devices3" />
                    {renderDetailRows(deviceDetails)}
                  </>
                )}
                {projectDetails.length === 0 && deviceDetails.length === 0 && (
                  renderDetailRows(row.details)
                )}
              </tbody>
            </table>
          </div>

          {/* Validation Messages Box */}
          {row.messages.length > 0 && (
            <div
              role="note"
              style={{
                padding: "12px 16px",
                borderRadius: 8,
                background: "#fffbeb",
                border: "1px solid #fcd34d",
                display: "flex",
                gap: 10,
                alignItems: "flex-start",
              }}
            >
              <Icon iconName="Warning" style={{ fontSize: 16, color: "#d97706", marginTop: 2, flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <strong style={{ color: "#92400e" }}>Thông tin kiểm tra</strong>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18, color: "#78350f" }}>
                  {row.messages.map((message, index) => (
                    <li key={`${index}-${message}`} style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{message}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export const ProjectImportComparisonTable: React.FC<IProjectImportComparisonTableProps> = ({ rows, heldRows }) => {
  const vm = useProjectImportComparisonVM(rows);
  const heldBySourceRow = React.useMemo(() => new Map((heldRows || []).map(row => [row.sourceRow, row.message])), [heldRows]);
  const { isMobile, isTablet } = useComparisonLayout();
  const statusOptions = React.useMemo<IDropdownOption[]>(() => [
    { key: "all", text: "Tất cả" },
    ...vm.summary.map(item => ({ key: item.key, text: `${item.label} (${item.count.toLocaleString("vi-VN")})` })),
  ], [vm.summary]);
  const projectOptions = React.useMemo<IDropdownOption[]>(() => [
    { key: "all", text: "Tất cả" },
    ...vm.projects.map(value => ({ key: value, text: value })),
  ], [vm.projects]);
  const dateOptions = React.useMemo<IDropdownOption[]>(() => [
    { key: "all", text: "Tất cả" },
    ...(vm.missingDateCount > 0 ? [{ key: "missing", text: "Chưa có ngày" }] : []),
    ...vm.dates.map(value => ({ key: value, text: formatProjectImportDate(value) })),
  ], [vm.dates, vm.missingDateCount]);
  const labelFor = React.useCallback((status: string) => vm.summary.find(item => item.key === status)?.label || status, [vm.summary]);
  const detailsButton = (row: IProjectImportComparisonRow): JSX.Element => <ActionButton className={isMobile ? "tss-project-import-full-action" : undefined} variant="ghost" size="small" iconName="View" label="Xem chi tiết" onClick={() => vm.selectRow(row)} />;
  const renderStatus = (row: IProjectImportComparisonRow): JSX.Element => <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start", minWidth: 0 }}>
    <StatusBadge status={row.status} label={labelFor(row.status)} />
    <StatusBadge status={row.poAssignment === "conflict" ? "invalid" : row.poAssignment === "assigned" ? "unchanged" : "link"} label={row.poAssignment === "assigned" ? "Đã gắn đúng PO" : row.poAssignment === "conflict" ? "Đang thuộc PO khác" : row.poCode ? "Chưa gắn vào PO" : "Chưa xác định PO"} />
    {heldRows !== undefined && <StatusBadge status={heldBySourceRow.has(row.sourceRow) ? "invalid" : "new"} label={heldBySourceRow.has(row.sourceRow) ? "Tạm giữ" : "Đủ điều kiện nhập"} />}
  </div>;
  const columns: Column<IProjectImportComparisonRow>[] = isTablet ? [
    { id: "identity", title: "Dự án, PO và thiết bị", width: "40%", wrapText: true, render: row => <div><strong>{row.projectCode || "Chưa có mã dự án"}</strong><div>PO: {row.poCode || "Chưa xác định"} ({formatProjectImportDate(row.poServiceStartDate)} – {formatProjectImportDate(row.poServiceEndDate)})</div><div>Số serial: {row.serialNumber || "Trống"}</div><div style={{ color: "#605e5c" }}>{row.deviceName || "Chưa có tên thiết bị"} · {row.supplier || "Chưa xác định hãng"}</div></div> },
    { id: "date", title: "Ngày nguồn", width: "16%", render: row => formatProjectImportDate(row.updatedDate) },
    { id: "status", title: "Kết quả", width: "26%", render: renderStatus },
    { id: "action", title: "Thao tác", width: "18%", render: detailsButton },
  ] : [
    { id: "project", title: "Dự án", width: "12%", render: row => row.projectCode || "Trống" },
    { id: "po", title: "PO và thời hạn", width: "21%", wrapText: true, render: row => <div><strong>{row.poCode || "Chưa xác định"}</strong><div>{formatProjectImportDate(row.poServiceStartDate)} – {formatProjectImportDate(row.poServiceEndDate)}</div></div> },
    { id: "device", title: "Thiết bị và hãng", width: "25%", wrapText: true, render: row => <div><strong>{row.serialNumber || "Trống"}</strong><div>{row.deviceName || "Trống"}</div><div style={{ color: "#605e5c" }}>{row.supplier || "Chưa xác định"}</div></div> },
    { id: "status", title: "Kết quả", width: "25%", render: renderStatus },
    { id: "action", title: "Thao tác", width: "17%", render: detailsButton },
  ];

  return <section aria-label="Kết quả đối chiếu dữ liệu">
    <style>{`.tss-project-import-full-action { width: 100%; min-height: 44px; }`}</style>
    <div style={{ marginTop: 20, marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Icon iconName="Compare" style={{ color: "#0078d4", fontSize: 16 }} />
        <span style={{ fontSize: 14, fontWeight: 600, color: "#323130" }}>
          Chi tiết đối chiếu dữ liệu
        </span>
      </div>
      <p style={{ margin: 0, color: "#605e5c", fontSize: 12.5, lineHeight: 1.5 }}>
        Ngày cập nhật nguồn dùng để tra cứu. Khi nhập, hệ thống chỉ bổ sung ô trống và giữ nguyên giá trị đã có.
      </p>
    </div>
    {vm.summary.length > 0 && (
      <div aria-label="Thống kê đối chiếu" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        {vm.summary.map(item => (
          <StatusBadge key={item.key} status={item.key} label={`${item.label}: ${item.count.toLocaleString("vi-VN")}`} />
        ))}
      </div>
    )}
    {vm.missingDateCount > 0 && (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 14,
          padding: "8px 12px",
          background: "#f8f9fa",
          borderRadius: 6,
          border: "1px solid #e1dfdd",
        }}
      >
        <Icon iconName="Info" style={{ color: "#0078d4", fontSize: 14, flexShrink: 0 }} />
        <div role="note" style={{ fontSize: 12.5, color: "#605e5c", lineHeight: 1.4 }}>
          Có {vm.missingDateCount.toLocaleString("vi-VN")} dòng chưa có ngày cập nhật nguồn. Trường này không bắt buộc và không phải nguyên nhân chặn nhập.
        </div>
      </div>
    )}
    <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap", gap: 12, alignItems: isMobile ? "stretch" : "flex-end", marginBottom: 16 }}>
      <div className={formControlStyles.fieldGroup} style={{ flex: isMobile ? "1 1 100%" : "1 1 220px", minWidth: isMobile ? "100%" : 220 }}><label className={formControlStyles.fieldLabel} htmlFor="project-import-search">Tìm kiếm</label><SearchBox id="project-import-search" styles={SEARCH_STYLES} ariaLabel="Tìm kiếm dự án hoặc thiết bị" value={vm.search} onChange={(_, value) => vm.setSearch(value || "")} placeholder="Nhập mã dự án, số serial hoặc tên thiết bị" /></div>
      <div className={formControlStyles.fieldGroup} style={{ flex: isMobile ? "1 1 100%" : "0 1 180px" }}><label className={formControlStyles.fieldLabel}>Kết quả</label><Dropdown ariaLabel="Lọc theo kết quả" selectedKey={vm.status} options={statusOptions} styles={FILTER_DROPDOWN_STYLES} calloutProps={FILTER_CALLOUT_PROPS} onChange={(_, option) => vm.setStatus(String(option?.key || "all"))} /></div>
      <div className={formControlStyles.fieldGroup} style={{ flex: isMobile ? "1 1 100%" : "0 1 170px" }}><label className={formControlStyles.fieldLabel}>Dự án</label><Dropdown ariaLabel="Lọc theo dự án" selectedKey={vm.project} options={projectOptions} styles={FILTER_DROPDOWN_STYLES} calloutProps={FILTER_CALLOUT_PROPS} onChange={(_, option) => vm.setProject(String(option?.key || "all"))} /></div>
      <div className={formControlStyles.fieldGroup} style={{ flex: isMobile ? "1 1 100%" : "0 1 170px" }}><label className={formControlStyles.fieldLabel}>Ngày nguồn</label><Dropdown ariaLabel="Lọc theo ngày nguồn" selectedKey={vm.date} options={dateOptions} styles={FILTER_DROPDOWN_STYLES} calloutProps={FILTER_CALLOUT_PROPS} onChange={(_, option) => vm.setDate(String(option?.key || "all"))} /></div>
    </div>
    {vm.filteredRows.length === 0 ? <PageState kind="empty" message={rows.length === 0 ? "Chưa có dữ liệu đối chiếu." : "Không có dòng dữ liệu phù hợp với bộ lọc."} /> : isMobile ? <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{vm.pagination.paginatedItems.map(row => <article key={row.id} style={{ padding: 14, border: "1px solid #e1dfdd", borderRadius: 12, background: "#fff" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}><div><strong>{row.projectCode || "Chưa có mã dự án"}</strong><div style={{ marginTop: 3 }}>PO: {row.poCode || "Chưa xác định"}</div></div><div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{renderStatus(row)}</div></div><div style={{ marginTop: 10 }}><div><strong>Thời hạn PO:</strong> {formatProjectImportDate(row.poServiceStartDate)} – {formatProjectImportDate(row.poServiceEndDate)}</div><div><strong>Thiết bị:</strong> {row.serialNumber || "Trống"} · {row.deviceName || "Chưa có tên thiết bị"}</div><div><strong>Nhà cung cấp:</strong> {row.supplier || "Chưa xác định"}</div><div><strong>Ngày nguồn:</strong> {formatProjectImportDate(row.updatedDate)}</div></div><div style={{ marginTop: 12, width: "100%" }}>{detailsButton(row)}</div></article>)}</div> : <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", width: "100%" }}><DataTable items={vm.pagination.paginatedItems} columns={columns} compact={isTablet} scrollMode="page" /></div>}
    <PaginationControls currentPage={vm.pagination.currentPage} totalPages={vm.pagination.totalPages} pageSize={vm.pagination.pageSize} totalItems={vm.filteredRows.length} onPageChange={vm.pagination.setCurrentPage} onPageSizeChange={vm.pagination.setPageSize} unit="dòng" />
    <DetailModal row={vm.selectedRow} onClose={vm.closeDetails} labelFor={labelFor} hasImportPlan={heldRows !== undefined} heldReason={vm.selectedRow ? heldBySourceRow.get(vm.selectedRow.sourceRow) : undefined} />
  </section>;
};

export default ProjectImportComparisonTable;
