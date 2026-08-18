import * as React from "react";
import SidePanel from "@core/ui/SidePanel/SidePanel";
import { type IAssetRmaCase } from "../models/IAssetRmaCase";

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
  if (!assetId) return null;

  const records = history.filter((r) => r.assetId === assetId);

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title={`Lịch sử RMA: ${assetCode}`}
      headerIcon="History"
      width="medium"
    >
      <div style={{ padding: "16px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {records.length === 0 ? (
            <div style={{ fontStyle: "italic", color: "#a19f9d", fontSize: "14px", textAlign: "center", padding: "20px" }}>
              Thiết bị này chưa có lịch sử thay thế RMA nào.
            </div>
          ) : (
            records.map((record) => (
              <div key={record.id} style={{ background: "#f8f8f8", padding: "16px", borderRadius: "8px", borderLeft: "4px solid #0078d4", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
                <div style={{ fontSize: "14px", fontWeight: 600, color: "#323130", marginBottom: "8px" }}>
                  Ngày thay thế: {record.openedAt ? new Date(record.openedAt).toLocaleDateString("vi-VN") : "N/A"}
                </div>
                <div style={{ fontSize: "14px", color: "#605e5c", marginBottom: "4px" }}>
                  Mã RMA (Case): <strong>{record.vendorCaseReference || "(Không có)"}</strong>
                </div>
                <div style={{ fontSize: "14px", color: "#605e5c", marginBottom: "4px" }}>
                  Trạng thái: <strong>{record.status}</strong>
                </div>
                <div style={{ fontSize: "14px", color: "#605e5c", marginBottom: "8px" }}>
                  S/N cũ: <strong>{record.originalSerialNumber || "(Chưa có)"}</strong> <br/> S/N mới: <strong>{record.replacementSerialNumber || "(Chưa có)"}</strong>
                </div>
                {record.note && (
                  <div style={{ fontSize: "13px", color: "#323130", marginTop: "8px", padding: "8px", background: "#fff", borderRadius: "4px", border: "1px solid #edebe9" }}>
                    <strong>Ghi chú:</strong> {record.note}
                  </div>
                )}
                {record.ticketId && (
                  <div style={{ fontSize: "12px", color: "#0078d4", marginTop: "8px", fontWeight: 500 }}>
                    Ticket liên kết: {record.ticketId}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </SidePanel>
  );
};
