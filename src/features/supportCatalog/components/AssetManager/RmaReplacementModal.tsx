import * as React from "react";
import { Icon } from "@fluentui/react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import Textarea from "@core/ui/fields/Textarea";
import { InlineAlert } from "@core/ui/InlineAlert";
import { type IAsset } from "../../models/IAsset";
import { SearchableDropdown } from "@core/ui/SearchableDropdown/SearchableDropdown";

export interface IRmaReplacementModalProps {
  isOpen: boolean;
  onClose: () => void;
  rmaTargetAsset: IAsset | null;
  newSerial: string;
  setNewSerial: (val: string) => void;
  replacementAt: string;
  setReplacementAt: (val: string) => void;
  rmaCaseNo: string;
  setRmaCaseNo: (val: string) => void;
  ticketId: string;
  setTicketId: (val: string) => void;
  ticketOptions: any[];
  note: string;
  setNote: (val: string) => void;
  owner: string;
  setOwner: (val: string) => void;
  employeeOptions?: any[];
  rmaCreatedAt: string;
  setRmaCreatedAt: (val: string) => void;
  receivedAt: string;
  setReceivedAt: (val: string) => void;
  defectReceivedAt: string;
  setDefectReceivedAt: (val: string) => void;
  defectReturnedAt: string;
  setDefectReturnedAt: (val: string) => void;
  rmaError?: string;
  rmaSaving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  isMobile: boolean;
  rmaHistory?: any[];
}

export const RmaReplacementModal: React.FC<IRmaReplacementModalProps> = ({
  isOpen, onClose, rmaTargetAsset, newSerial, setNewSerial,
  replacementAt, setReplacementAt, rmaCaseNo, setRmaCaseNo,
  ticketId, setTicketId, ticketOptions, note, setNote,
  owner, setOwner, employeeOptions = [], rmaCreatedAt, setRmaCreatedAt,
  receivedAt, setReceivedAt, defectReceivedAt, setDefectReceivedAt,
  defectReturnedAt, setDefectReturnedAt,
  rmaError, rmaSaving, onSubmit, isMobile, rmaHistory = []
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Thay thế Serial Number / RMA"
      size={isMobile ? "fullscreen" : "medium"}
      headerIcon="Refresh"
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
          <ActionButton
            variant="full"
            iconName="Save"
            label={rmaSaving ? "Đang lưu..." : "Xác nhận đổi S/N"}
            disabled={rmaSaving}
            buttonType="submit"
            onClick={() => {
              const form = document.getElementById("asset-rma-modal-form") as HTMLFormElement;
              if (form) form.requestSubmit();
            }}
          />
        </div>
      }
    >
      {rmaError && (
        <div style={{ marginBottom: "16px" }}>
          <InlineAlert type="error" message={rmaError} />
        </div>
      )}

      {rmaTargetAsset && (
        <form id="asset-rma-modal-form" onSubmit={onSubmit}>
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ background: "#f3f2f1", padding: "12px", borderRadius: "4px" }}>
              <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>THÔNG TIN THIẾT BỊ CŨ</div>
              <div style={{ fontWeight: 600, fontSize: "14px", marginTop: "2px" }}>{rmaTargetAsset.assetCode} - {rmaTargetAsset.assetName || "Thiết bị"}</div>
              <div style={{ fontSize: "13px", color: "#a80000", marginTop: "4px" }}>
                Serial Number cũ: <strong>{rmaTargetAsset.serialNumber || "(Chưa có)"}</strong>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: "12px" }}>
              <CustomTextField label="Serial Number mới" required value={newSerial} placeholder="Nhập S/N thiết bị thay thế mới..." onChange={setNewSerial} />
              <DateField label="Ngày thay thế" required value={replacementAt} onChange={setReplacementAt} />
              <CustomTextField label="Mã hồ sơ RMA" required value={rmaCaseNo} placeholder="VD: RMA-2026-089" onChange={setRmaCaseNo} />
              <div style={{ position: "relative" }}>
                <SearchableDropdown
                  label="Mã Ticket liên quan"
                  required
                  options={ticketOptions.map(o => ({ value: o.value, label: o.label }))}
                  value={ticketId || null}
                  onChange={(val) => setTicketId(val || "")}
                  placeholder="-- Không chọn / Không có Ticket --"
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: "12px" }}>
              <div style={{ position: "relative" }}>
                <SearchableDropdown
                  label="Người phụ trách (Owner)"
                  options={employeeOptions.map(o => ({ value: o.value, label: o.label }))}
                  value={owner || null}
                  onChange={(val) => setOwner(val || "")}
                  placeholder="-- Không chọn người giữ --"
                />
              </div>
              <DateField label="Ngày tạo phiếu RMA (Created Date)" value={rmaCreatedAt} onChange={setRmaCreatedAt} />
              <DateField label="Ngày nhận TB mới (Receive Date)" value={receivedAt} onChange={setReceivedAt} />
              <DateField label="Ngày nhập kho lỗi (Defect Received)" value={defectReceivedAt} onChange={setDefectReceivedAt} />
              <DateField label="Ngày trả lỗi hãng (Defect Returned)" value={defectReturnedAt} onChange={setDefectReturnedAt} />
              <div style={{ position: "relative", gridColumn: isMobile ? "auto" : "span 2" }}>
                <Textarea label="Ghi chú chi tiết" value={note} placeholder="VD: Thay thế do chập hỏng nguồn chính đài Hà Nội, bảo hành đổi mới từ hãng..." onChange={setNote} rows={3} />
              </div>
            </div>
          </div>
        </form>
      )}

      {rmaTargetAsset && rmaHistory && (
        <div style={{ marginTop: "24px", paddingTop: "20px", borderTop: "1px solid #edebe9" }}>
          <div style={{ fontWeight: 600, fontSize: "16px", marginBottom: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
            <Icon iconName="History" /> Lịch sử thay thế Serial / RMA
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {(() => {
              const records = rmaHistory.filter(r => r.oldDeviceId === rmaTargetAsset.id);
              if (records.length === 0) {
                return <div style={{ fontStyle: "italic", color: "#a19f9d", fontSize: "13px" }}>Chưa có lịch sử thay thế nào.</div>;
              }
              return records.map(record => (
                <div key={record.id} style={{ background: "#f8f8f8", padding: "12px", borderRadius: "4px", borderLeft: "3px solid #0078d4" }}>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "#323130", marginBottom: "4px" }}>
                    {record.replacementAt ? new Date(record.replacementAt).toLocaleDateString("vi-VN") : "N/A"} - {record.rmaCaseNo || "(Không mã RMA)"}
                  </div>
                  <div style={{ fontSize: "13px", color: "#605e5c" }}>
                    S/N cũ: <strong>{record.oldSerialNumber || "(Chưa có)"}</strong> → S/N mới: <strong>{record.newSerial}</strong>
                  </div>
                  {record.ticketId && <div style={{ fontSize: "12px", color: "#a19f9d", marginTop: "4px" }}>Ticket liên kết: {record.ticketId}</div>}
                </div>
              ));
            })()}
          </div>
        </div>
      )}
    </Modal>
  );
};
