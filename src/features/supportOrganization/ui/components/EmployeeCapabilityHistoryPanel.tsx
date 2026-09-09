import * as React from "react";
import {
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
  Spinner,
  SpinnerSize,
  Stack,
} from "@fluentui/react";
import { SidePanel } from "@core/ui";
import { useIsMobile } from "@core/hooks";
import type { IAuditHistoryState } from "@core/ui/AuditHistoryPanel";
import type {
  IAuditFieldChange,
  IAuditVersionViewModel,
} from "@core/audit/models/IAuditVersion";
import { isoToDisplayDate } from "../helpers/capabilityDateHelpers";

export interface IEmployeeCapabilityHistoryPanelProps {
  readonly state: IAuditHistoryState;
  onDismiss(): void;
}

const formatDateTime = (date: Date | string | number | undefined): string => {
  if (!date) return "";
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

const formatFieldName = (name: string): string => {
  if (!name) return "";
  return name
    .replace(/^OData_/, "")
    .replace(/_x0020_/g, " ")
    .replace(/_x003a_/g, ":")
    .replace(/_x0028_/g, "(")
    .replace(/_x0029_/g, ")");
};

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

const translateAuditValue = (fieldName: string, val: string | null | undefined): string => {
  if (val === null || val === undefined || val.trim() === "") return "(trống)";
  if (fieldName === "IsActive") {
    if (val === "true") return "Đang hoạt động";
    if (val === "false") return "Đã ngừng";
  }
  if (val === "true") return "Có";
  if (val === "false") return "Không";
  // Only format complete validated ISO date/date-time values; preserve arbitrary strings exactly
  if (ISO_DATE_REGEX.test(val.trim())) {
    const formatted = isoToDisplayDate(val);
    if (formatted) return formatted;
  }
  return val;
};

interface IChangeDiffItemProps {
  readonly change: IAuditFieldChange;
  readonly isMobile: boolean;
}

const ChangeDiffItem: React.FC<IChangeDiffItemProps> = ({ change, isMobile }) => {
  const label = formatFieldName(change.fieldLabel);
  const beforeValue = translateAuditValue(change.fieldName, change.oldValue);
  const afterValue = translateAuditValue(change.fieldName, change.newValue);

  return (
    <div
      data-testid="audit-diff-row"
      style={{
        padding: "8px 10px",
        backgroundColor: "#f8fafc",
        borderRadius: "6px",
        border: "1px solid #e2e8f0",
      }}
    >
      <div
        style={{
          fontWeight: 600,
          fontSize: "13px",
          color: "#334155",
          marginBottom: "6px",
        }}
      >
        {label}
      </div>

      <div
        style={{
          display: isMobile ? "flex" : "grid",
          flexDirection: isMobile ? "column" : undefined,
          gridTemplateColumns: isMobile ? undefined : "1fr 1fr",
          gap: "8px",
        }}
      >
        {/* Trước (Before) */}
        <div
          data-testid="audit-diff-before"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            padding: "6px 8px",
            backgroundColor: "#fff1f2",
            borderRadius: "4px",
            border: "1px solid #fecdd3",
            minWidth: 0,
          }}
        >
          <span
            style={{
              fontSize: "10.5px",
              fontWeight: 700,
              color: "#be123c",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            Trước:
          </span>
          <span
            style={{
              fontSize: "12.5px",
              color: "#991b1b",
              wordBreak: "break-word",
              overflowWrap: "anywhere",
              whiteSpace: "pre-wrap",
            }}
          >
            {beforeValue}
          </span>
        </div>

        {/* Sau (After) */}
        <div
          data-testid="audit-diff-after"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            padding: "6px 8px",
            backgroundColor: "#f0fdf4",
            borderRadius: "4px",
            border: "1px solid #bbf7d0",
            minWidth: 0,
          }}
        >
          <span
            style={{
              fontSize: "10.5px",
              fontWeight: 700,
              color: "#15803d",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            Sau:
          </span>
          <span
            style={{
              fontSize: "12.5px",
              color: "#166534",
              wordBreak: "break-word",
              overflowWrap: "anywhere",
              whiteSpace: "pre-wrap",
            }}
          >
            {afterValue}
          </span>
        </div>
      </div>
    </div>
  );
};

const COLLAPSED_CHANGES_THRESHOLD = 3;

interface IVersionCardProps {
  readonly version: IAuditVersionViewModel;
  readonly isMobile: boolean;
}

const VersionCard: React.FC<IVersionCardProps> = ({ version, isMobile }) => {
  const [isExpanded, setIsExpanded] = React.useState(false);
  const changes = version.changes || [];
  const hasLongList = changes.length > COLLAPSED_CHANGES_THRESHOLD;
  const visibleChanges = hasLongList && !isExpanded
    ? changes.slice(0, COLLAPSED_CHANGES_THRESHOLD)
    : changes;

  return (
    <div
      data-testid="capability-audit-version-card"
      style={{
        padding: "14px",
        backgroundColor: "#ffffff",
        borderRadius: "8px",
        border: "1px solid #e2e8f0",
        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
      }}
    >
      {/* Card Header: Version, Author, Timestamp */}
      <Stack
        horizontal
        horizontalAlign="space-between"
        verticalAlign="center"
        wrap
        tokens={{ childrenGap: 8 }}
        style={{
          paddingBottom: "8px",
          borderBottom: "1px solid #f1f5f9",
        }}
      >
        <span
          style={{
            padding: "2px 8px",
            borderRadius: "12px",
            fontSize: "12px",
            fontWeight: 600,
            backgroundColor: "#eff6ff",
            color: "#1d4ed8",
            border: "1px solid #bfdbfe",
          }}
        >
          Phiên bản {version.versionLabel}
        </span>

        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 14 }} wrap>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 4 }}>
            <Icon iconName="Contact" style={{ fontSize: "13px", color: "#64748b" }} />
            <span style={{ fontSize: "12.5px", color: "#334155", fontWeight: 500 }}>
              {version.createdByName || "—"}
            </span>
          </Stack>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 4 }}>
            <Icon iconName="Clock" style={{ fontSize: "13px", color: "#64748b" }} />
            <span style={{ fontSize: "12.5px", color: "#64748b" }}>
              {formatDateTime(version.created)}
            </span>
          </Stack>
        </Stack>
      </Stack>

      {/* Changes list */}
      {changes.length === 0 ? (
        <span style={{ color: "#64748b", fontStyle: "italic", fontSize: "13px" }}>
          Không có thay đổi trong phiên bản này.
        </span>
      ) : (
        <Stack tokens={{ childrenGap: 8 }}>
          {visibleChanges.map((change, index) => (
            <ChangeDiffItem
              key={`${version.versionLabel}-${change.fieldName}-${index}`}
              change={change}
              isMobile={isMobile}
            />
          ))}

          {hasLongList && (
            <DefaultButton
              text={isExpanded ? "Thu gọn" : `Xem thêm (${changes.length - COLLAPSED_CHANGES_THRESHOLD})`}
              iconProps={{ iconName: isExpanded ? "ChevronUp" : "ChevronDown" }}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? `Thu gọn danh sách thay đổi phiên bản ${version.versionLabel}`
                  : `Xem thêm ${changes.length - COLLAPSED_CHANGES_THRESHOLD} thay đổi phiên bản ${version.versionLabel}`
              }
              onClick={() => setIsExpanded(!isExpanded)}
              styles={{
                root: {
                  alignSelf: "flex-start",
                  height: isMobile ? "44px" : "32px",
                  minHeight: isMobile ? "44px" : "32px",
                  padding: "0 12px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: "#ffffff",
                  color: "#0078d4",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  selectors: {
                    ":hover": {
                      backgroundColor: "#eff6ff",
                      borderColor: "#0078d4",
                    },
                  },
                },
              }}
            />
          )}
        </Stack>
      )}
    </div>
  );
};

export const EmployeeCapabilityHistoryPanel: React.FC<IEmployeeCapabilityHistoryPanelProps> = ({
  state,
  onDismiss,
}) => {
  const isMobile = useIsMobile();

  const panelTitle = state.entityTitle
    ? `${state.entityTitle} — Lịch sử thay đổi`
    : "Lịch sử thay đổi";

  const renderContent = (): React.ReactElement => {
    if (state.isLoading) {
      return (
        <Spinner
          size={SpinnerSize.large}
          label="Đang tải lịch sử thay đổi..."
          style={{ padding: "32px 0" }}
        />
      );
    }

    if (state.errorMessage) {
      return (
        <MessageBar messageBarType={MessageBarType.error} role="alert">
          {state.errorMessage}
        </MessageBar>
      );
    }

    if (!state.versions || state.versions.length === 0) {
      return (
        <MessageBar messageBarType={MessageBarType.info}>
          Chưa có lịch sử thay đổi cho mục này.
        </MessageBar>
      );
    }

    return (
      <Stack tokens={{ childrenGap: 12 }}>
        {state.versions.map((version) => (
          <VersionCard
            key={version.versionLabel}
            version={version}
            isMobile={isMobile}
          />
        ))}
      </Stack>
    );
  };

  return (
    <SidePanel
      isOpen={state.isOpen}
      onClose={onDismiss}
      title={panelTitle}
      headerIcon="History"
      width={isMobile ? "narrow" : "wide"}
      allowFullscreen={true}
    >
      <div style={{ padding: "16px 0" }}>
        {renderContent()}
      </div>
    </SidePanel>
  );
};

export default EmployeeCapabilityHistoryPanel;
