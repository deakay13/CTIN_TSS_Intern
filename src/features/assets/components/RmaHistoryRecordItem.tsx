import * as React from "react";
import { Icon } from "@fluentui/react";
import { type IAssetRmaCase } from "../models/IAssetRmaCase";

interface InfoFieldProps {
  label: string;
  value: React.ReactNode;
  valueColor?: string;
  isBold?: boolean;
}

const InfoField = ({ label, value, valueColor = "#242424", isBold = true }: InfoFieldProps) => (
  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
    <span style={{ color: "#605e5c", fontSize: "12px", fontWeight: 500 }}>{label}</span>
    <span style={{ color: valueColor, fontSize: "13px", fontWeight: isBold ? 600 : 400, wordBreak: "break-word" }}>
      {value}
    </span>
  </div>
);

const formatDate = (dateStr: string | Date | undefined) => {
  if (!dateStr) return "--";
  return new Date(dateStr).toLocaleDateString("vi-VN");
};

export interface IRmaHistoryRecordItemProps {
  record: IAssetRmaCase;
  isFirst: boolean;
  isLastInMonth: boolean;
  isCollapsed: boolean;
  onToggle: (id: number) => void;
}

export const RmaHistoryRecordItem: React.FC<IRmaHistoryRecordItemProps> = ({
  record,
  isFirst,
  isLastInMonth,
  isCollapsed,
  onToggle,
}) => {
  const d = record.openedAt ? new Date(record.openedAt) : new Date();
  const dayStr = `${d.getDate().toString().padStart(2, '0')} thg ${d.getMonth() + 1}`;

  const datePt = isFirst ? "23px" : "11px";
  const rightPt = isFirst ? "20px" : "8px";
  const rightPb = isLastInMonth ? "24px" : "12px";
  const nodeMt = isFirst ? "22px" : "10px";
  
  const seg1Top = isFirst ? "9px" : "0";
  const seg1Height = isFirst ? "9px" : "6px";
  const seg2Top = isFirst ? "46px" : "34px";

  return (
    <div style={{ display: "flex", position: "relative" }}>
      {/* Left: Date */}
      <div style={{ width: "90px", flexShrink: 0, textAlign: "right", paddingRight: "16px", fontSize: "13px", color: "#605e5c", paddingTop: datePt, position: "relative", zIndex: 1 }}>
        {dayStr}
      </div>

      {/* Wrapper for Middle & Right */}
      <div style={{ display: "flex", flex: 1, position: "relative" }}>
        {/* Nền xanh nhạt từ trục thời gian trở đi sang phải. Item đầu tiên nền bắt đầu từ đường line ngang */}
        <div style={{ position: "absolute", top: isFirst ? "4px" : 0, bottom: 0, left: "16px", right: 0, background: "#f0f6fa", zIndex: 0 }}></div>
        
        {/* Viền ngang trên cùng của tháng */}
        {isFirst && (
          <div style={{ position: "absolute", top: "4px", left: "16px", right: 0, height: "1px", background: "#0078d4", zIndex: 3 }}></div>
        )}

        {/* Điểm nối giao nhau (Node nhỏ) */}
        {isFirst && (
          <div style={{ position: "absolute", top: "2px", left: "14px", width: "5px", height: "5px", borderRadius: "50%", background: "#0078d4", zIndex: 4 }}></div>
        )}

        {/* Middle: Timeline Axis */}
        <div style={{ width: "32px", flexShrink: 0, position: "relative", display: "flex", justifyContent: "center", zIndex: 1 }}>
          {/* Segment 1: Phía trên node to */}
          <div style={{ position: "absolute", top: seg1Top, height: seg1Height, width: "2px", background: "#0078d4", zIndex: 1 }}></div>
          
          {/* Node to */}
          <div style={{ width: "20px", height: "20px", borderRadius: "50%", background: "#0078d4", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2, marginTop: nodeMt }}>
            <Icon iconName="CheckMark" style={{ color: "white", fontSize: "10px", fontWeight: "bold" }} />
          </div>

          {/* Segment 2: Phía dưới node to */}
          <div style={{ position: "absolute", top: seg2Top, bottom: 0, width: "2px", background: "#0078d4", zIndex: 1 }}></div>
        </div>

        {/* Right: Content */}
        <div style={{ flex: 1, paddingLeft: "8px", paddingRight: "24px", paddingTop: rightPt, paddingBottom: rightPb, position: "relative", zIndex: 2 }}>
          <div 
            onClick={() => onToggle(record.id)}
            style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: isCollapsed ? "0" : "8px", cursor: "pointer", userSelect: "none" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <div style={{ fontSize: "16px", fontWeight: 600, color: "#242424" }}>
                {record.vendorCaseReference || "Thay thế thiết bị"}
              </div>
              <Icon iconName={isCollapsed ? "ChevronDown" : "ChevronUp"} style={{ fontSize: "12px", color: "#0078d4", marginTop: "2px" }} />
            </div>
            <div style={{ fontSize: "13px", color: "#605e5c", fontWeight: 500 }}>
              {record.status}
            </div>
          </div>

          {!isCollapsed && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px 12px", marginTop: "12px" }}>
                <InfoField label="Mã hồ sơ RMA" value={record.rmaCode || "--"} isBold={true} />
                <InfoField label="Ngày thay thế" value={formatDate(record.createdAt || record.openedAt)} />
                <InfoField label="S/N cũ" value={record.originalSerialNumber || "--"} valueColor="#d13438" isBold={true} />
                <InfoField label="S/N mới" value={record.replacementSerialNumber || "--"} valueColor="#107c10" isBold={true} />
                <InfoField label="Người phụ trách" value={record.owner || "--"} />
                <InfoField label="Ticket" value={record.ticketId || "--"} />
                <InfoField label="Ngày nhận thiết bị mới" value={formatDate(record.receivedAt)} />
                <InfoField label="Ngày nhận thiết bị lỗi" value={formatDate(record.defectReceivedAt)} />
                <InfoField label="Ngày trả Hãng" value={formatDate(record.defectReturnedAt)} />
              </div>

              {record.note && (
                <div style={{ marginTop: "16px", fontSize: "13px", color: "#323130", background: "#ffffff", padding: "10px", borderRadius: "4px", border: "1px solid #edebe9" }}>
                  <span style={{ fontWeight: 600 }}>Ghi chú:</span> {record.note}
                </div>
              )}
            </>
          )}

          {/* Divider */}
          {!isLastInMonth && <div style={{ height: "1px", background: "#edebe9", marginTop: "12px" }}></div>}
        </div>
      </div>
    </div>
  );
};
