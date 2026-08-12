import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import DropdownField2 from "../FeatureDropdownField2";
import Textarea from "@core/ui/fields/Textarea";
import { InlineAlert } from "@core/ui/InlineAlert";
import { type IAsset } from "../../models/IAsset";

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
  rmaError?: string;
  rmaSaving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  isMobile: boolean;
}

export const RmaReplacementModal: React.FC<IRmaReplacementModalProps> = ({
  isOpen, onClose, rmaTargetAsset, newSerial, setNewSerial,
  replacementAt, setReplacementAt, rmaCaseNo, setRmaCaseNo,
  ticketId, setTicketId, ticketOptions, note, setNote,
  rmaError, rmaSaving, onSubmit, isMobile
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
                <DropdownField2 label="Mã Ticket liên quan" required searchable value={ticketId} options={ticketOptions} placeholder="Chọn hoặc tìm mã Ticket..." onChange={(val) => setTicketId(val)} />
              </div>
            </div>

            <Textarea label="Ghi chú chi tiết" value={note} placeholder="VD: Thay thế do chập hỏng nguồn chính đài Hà Nội, bảo hành đổi mới từ hãng..." onChange={setNote} rows={3} />
          </div>
        </form>
      )}
    </Modal>
  );
};
