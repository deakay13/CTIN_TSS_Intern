import * as React from "react";
import { Icon } from "@fluentui/react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import Textarea from "@core/ui/fields/Textarea";
import { InlineAlert } from "@core/ui/InlineAlert";
import { type IAsset } from "@features/supportCatalog/models/IAsset";
import DropdownField2 from "../../supportCatalog/components/FeatureDropdownField2";

export interface IRmaReplacementModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset: IAsset | null;
  ticketOptions: any[];
  employeeOptions: any[];
  onSubmit: (draft: any) => Promise<void>;
  isMobile: boolean;
  checkSerialExists: (serial: string) => Promise<boolean>;
}

export const RmaReplacementModal: React.FC<IRmaReplacementModalProps> = ({
  isOpen, onClose, asset, ticketOptions = [], employeeOptions = [], onSubmit, isMobile, checkSerialExists
}) => {
  const [newSerial, setNewSerial] = React.useState("");
  const [replacementAt, setReplacementAt] = React.useState(new Date().toISOString().slice(0, 10));
  const [rmaCaseNo, setRmaCaseNo] = React.useState("");
  const [ticketId, setTicketId] = React.useState("");
  const [note, setNote] = React.useState("");
  const [owner, setOwner] = React.useState("");
  const [rmaCreatedAt, setRmaCreatedAt] = React.useState(new Date().toISOString().slice(0, 10));
  const [receivedAt, setReceivedAt] = React.useState("");
  const [defectReceivedAt, setDefectReceivedAt] = React.useState("");
  const [defectReturnedAt, setDefectReturnedAt] = React.useState("");
  const [rmaError, setRmaError] = React.useState<string>();
  const [rmaSaving, setRmaSaving] = React.useState(false);

  React.useEffect(() => {
    if (isOpen && asset) {
      setNewSerial("");
      setReplacementAt(new Date().toISOString().slice(0, 10));
      setRmaCaseNo("");
      setTicketId("");
      setNote("");
      setOwner("");
      setRmaCreatedAt(new Date().toISOString().slice(0, 10));
      setReceivedAt("");
      setDefectReceivedAt("");
      setDefectReturnedAt("");
      setRmaError(undefined);
    }
  }, [isOpen, asset]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asset) return;
    const cleanNewSerial = newSerial.trim().toUpperCase();
    
    if (!cleanNewSerial) { setRmaError("Vui lòng nhập Số Serial mới."); return; }
    if (!/^[A-Z0-9_-]{3,50}$/i.test(cleanNewSerial)) {
      setRmaError("Số Serial mới chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 50 ký tự).");
      return;
    }
    if (asset.serialNumber && cleanNewSerial === asset.serialNumber.trim().toUpperCase()) {
      setRmaError("Số Serial mới không được trùng với Serial cũ hiện tại.");
      return;
    }
    if (!replacementAt.trim()) { setRmaError("Vui lòng chọn Ngày thay thế."); return; }
    if (!owner.trim()) { setRmaError("Vui lòng chọn Người phụ trách."); return; }
    if (!receivedAt.trim()) { setRmaError("Vui lòng chọn Ngày nhận thiết bị mới."); return; }
    
    setRmaSaving(true);
    setRmaError(undefined);

    try {
      const isDuplicate = await checkSerialExists(cleanNewSerial);
      if (isDuplicate) {
        setRmaError(`Số Serial "${cleanNewSerial}" đã tồn tại trên hệ thống!`);
        setRmaSaving(false);
        return;
      }
    } catch {
      setRmaError("Không thể kiểm tra trùng lặp Serial Number với máy chủ. Vui lòng thử lại.");
      setRmaSaving(false);
      return;
    }

    try {
      await onSubmit({
        assetId: asset.id,
        assetCode: asset.assetCode,
        originalSerialNumber: asset.serialNumber || "",
        replacementSerialNumber: cleanNewSerial,
        openedAt: rmaCreatedAt ? new Date(rmaCreatedAt) : new Date(), // Ngày mở case (RMACreatedDate)
        replacementAt: new Date(replacementAt), // Ngày thay thế (ReplacementAt)
        vendorCaseReference: rmaCaseNo.trim() || undefined,
        ticketId: ticketId.trim() || undefined,
        note: note.trim() || undefined,
        owner: owner || undefined,
        // rmaCreatedAt was removed because it maps to openedAt now
        receivedAt: receivedAt ? new Date(receivedAt) : undefined,
        defectReceivedAt: defectReceivedAt ? new Date(defectReceivedAt) : undefined,
        defectReturnedAt: defectReturnedAt ? new Date(defectReturnedAt) : undefined,
      });
      onClose();
    } catch (err: any) {
      setRmaError(err.message || String(err));
    } finally {
      setRmaSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      closeOnOverlayClick={false}
      title="Thay thế Serial Number / RMA"
    >
      <div>
        {!asset ? (
          <div style={{ padding: "20px", textAlign: "center", color: "#605e5c" }}>
            Không tìm thấy thông tin thiết bị.
          </div>
        ) : (
          <form id="asset-rma-modal-form" onSubmit={handleSubmit}>
            {rmaError && (
              <div style={{ marginBottom: "16px" }}>
                <InlineAlert type="error" message={rmaError} />
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ background: "#f3f2f1", padding: "12px", borderRadius: "4px" }}>
                <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>THÔNG TIN THIẾT BỊ CŨ</div>
                <div style={{ fontWeight: 600, fontSize: "14px", marginTop: "2px" }}>{asset.assetCode} - {asset.assetName || "Thiết bị"}</div>
                <div style={{ fontSize: "13px", color: "#a80000", marginTop: "4px" }}>
                  Serial Number cũ: <strong>{asset.serialNumber || "(Chưa có)"}</strong>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: "16px", alignItems: "start" }}>
                <CustomTextField label="Serial Number mới" required value={newSerial} placeholder="Nhập S/N thiết bị thay thế mới..." onChange={setNewSerial} />
                <DateField label="Ngày thay thế" required value={replacementAt} onChange={setReplacementAt} />
                
                <CustomTextField label="Mã hồ sơ RMA" required value={rmaCaseNo} placeholder="VD: RMA-2026-089" onChange={setRmaCaseNo} />
                <DropdownField2
                  label="Mã Ticket liên quan"
                  searchable
                  options={ticketOptions.map(o => ({ value: o.value, label: o.label }))}
                  value={ticketId || ""}
                  onChange={(val) => setTicketId(val)}
                  placeholder="-- Không chọn / Không có Ticket --"
                />

                <DropdownField2
                  label="Người phụ trách"
                  required
                  searchable
                  options={employeeOptions.map(o => ({ value: o.value, label: o.label }))}
                  value={owner || ""}
                  onChange={(val) => setOwner(val)}
                  placeholder="-- Không chọn người giữ --"
                />
                <DateField label="Ngày tạo phiếu RMA" value={rmaCreatedAt} onChange={setRmaCreatedAt} />
                
                <DateField label="Ngày nhận thiết bị mới" required value={receivedAt} onChange={setReceivedAt} />
                <DateField label="Ngày nhập kho lỗi" value={defectReceivedAt} onChange={setDefectReceivedAt} />
                
                <DateField label="Ngày trả lỗi hãng" value={defectReturnedAt} onChange={setDefectReturnedAt} />
                
                <div style={{ gridColumn: isMobile ? "auto" : "span 2" }}>
                  <Textarea type="textarea" label="Ghi chú chi tiết" value={note} placeholder="VD: Thay thế do chập hỏng nguồn chính đài Hà Nội, bảo hành đổi mới từ hãng..." onChange={setNote} rows={3} />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "16px" }}>
                <ActionButton
                  variant="ghost"
                  iconName="Clear"
                  label="Huỷ"
                  onClick={onClose}
                  disabled={rmaSaving}
                />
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
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
