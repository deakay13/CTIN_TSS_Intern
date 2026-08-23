import * as React from "react";
import SidePanel from "@core/ui/SidePanel/SidePanel";
import { Icon } from "@fluentui/react";
import { type IAssetRmaCase } from "../models/IAssetRmaCase";
import { RmaHistoryRecordItem } from "./RmaHistoryRecordItem";

export interface IRmaSidePanelProps {
  isOpen: boolean;
  onClose: () => void;
  assetId: number;
  assetCode: string;
  history: readonly IAssetRmaCase[];
}

export const RmaSidePanel: React.FC<IRmaSidePanelProps> = ({
  isOpen,
  onClose,
  assetId,
  assetCode,
  history,
}) => {
  const [collapsedMonths, setCollapsedMonths] = React.useState<Record<string, boolean>>({});
  const [collapsedRecords, setCollapsedRecords] = React.useState<Record<number, boolean>>({});
  const lastActionTarget = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    const trackEvent = (e: Event) => {
      lastActionTarget.current = e.target as HTMLElement;
    };
    // Track in capture phase so we get the target before React processes it
    document.addEventListener("click", trackEvent, true);
    document.addEventListener("keydown", trackEvent, true);
    return () => {
      document.removeEventListener("click", trackEvent, true);
      document.removeEventListener("keydown", trackEvent, true);
    };
  }, [isOpen]);

  const handleCloseAttempt = React.useCallback(() => {
    const target = lastActionTarget.current;
    if (target && target.closest('button[aria-label="Đóng"]')) {
      onClose();
    }
  }, [onClose]);

  if (!assetId) return null;

  const records = history.filter((r) => r.assetId === assetId);

  const groupedRecords = records.reduce((acc, record) => {
    const date = record.openedAt ? new Date(record.openedAt) : new Date();
    const monthYear = `Tháng ${date.getMonth() + 1}, ${date.getFullYear()}`;
    if (!acc[monthYear]) acc[monthYear] = [];
    acc[monthYear].push(record);
    return acc;
  }, {} as Record<string, typeof records>);

  const toggleMonth = (monthYear: string) => {
    setCollapsedMonths((prev) => ({
      ...prev,
      [monthYear]: !prev[monthYear],
    }));
  };

  const toggleRecord = (recordId: number) => {
    setCollapsedRecords((prev) => ({
      ...prev,
      [recordId]: !prev[recordId],
    }));
  };

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      isBlocking={true}
      onCloseAttempt={handleCloseAttempt}
      title={`Lịch sử RMA: ${assetCode}`}
      headerIcon="History"
      width="medium"
    >
      <div style={{ padding: "0 0 24px 0", fontFamily: "Segoe UI, sans-serif" }}>
        {records.length === 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "60px 20px", color: "#a19f9d", textAlign: "center" }}>
            <Icon iconName="History" style={{ fontSize: "48px", marginBottom: "16px", color: "#c8c6c4" }} />
            <div style={{ fontSize: "16px", fontWeight: 600, color: "#605e5c", marginBottom: "8px" }}>Chưa có dữ liệu thay thế</div>
            <div style={{ fontSize: "13px" }}>Thiết bị này chưa từng được ghi nhận thay thế S/N hoặc bảo hành.</div>
          </div>
        )}
        {Object.entries(groupedRecords).map(([monthYear, monthRecords]) => {
          const isCollapsed = collapsedMonths[monthYear];
          return (
            <div key={monthYear} style={{ display: "flex", flexDirection: "column" }}>
              {/* Month Header */}
              <div 
                onClick={() => toggleMonth(monthYear)}
                style={{ 
                  position: "relative", 
                  background: "#f3f2f1", 
                  padding: "12px 24px", 
                  fontSize: "14px", 
                  fontWeight: 600, 
                  color: "#323130", 
                  borderTop: "1px solid #edebe9", 
                  borderBottom: "1px solid #edebe9",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  userSelect: "none"
                }}
              >
                <span style={{ position: "relative", zIndex: 2 }}>{monthYear}</span>
                <Icon iconName={isCollapsed ? "ChevronDown" : "ChevronUp"} style={{ fontSize: "12px", color: "#605e5c" }} />
              </div>

              {!isCollapsed && (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {monthRecords.map((record, index) => (
                    <RmaHistoryRecordItem
                      key={record.id}
                      record={record}
                      isFirst={index === 0}
                      isLastInMonth={index === monthRecords.length - 1}
                      isCollapsed={!!collapsedRecords[record.id]}
                      onToggle={toggleRecord}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SidePanel>
  );
};

