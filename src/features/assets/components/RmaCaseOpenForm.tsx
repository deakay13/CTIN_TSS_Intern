import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import CustomTextField from "@core/ui/fields/CustomTextField";
import ActionButton from "@core/ui/buttons/ActionButton";

export interface IRmaCaseOpenFormProps {
  ticketId: number;
  assetId: number;
  originalSerialNumber: string;
  isSubmitting?: boolean;
  onOpen(ticketId: number, assetId: number, originalSerialNumber: string, vendorCaseReference?: string): Promise<void> | void;
}

export const RmaCaseOpenForm: React.FC<IRmaCaseOpenFormProps> = ({
  ticketId,
  assetId,
  originalSerialNumber,
  isSubmitting,
  onOpen,
}) => {
  const [vendorCaseReference, setVendorCaseReference] = React.useState("");

  const submit = (): void => {
    if (!originalSerialNumber.trim()) return;
    void onOpen(ticketId, assetId, originalSerialNumber.trim(), vendorCaseReference.trim() || undefined);
  };

  return (
    <div
      style={{
        border: "1px solid #e1dfdd",
        borderRadius: "8px",
        padding: "16px",
        backgroundColor: "#ffffff",
        marginBottom: "16px",
        boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.04)",
        boxSizing: "border-box",
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
        <Icon iconName="Add" style={{ color: "#0078d4", fontSize: "16px" }} />
        <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#323130" }}>
          Mở hồ sơ thay thế & bảo hành RMA
        </h4>
      </div>

      <div style={{ fontSize: "13px", color: "#605e5c", marginBottom: "14px" }}>
        Serial gốc cần bảo hành: <span style={{ fontWeight: 600, color: "#323130" }}>{originalSerialNumber}</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <CustomTextField
          label="Mã hồ sơ nhà cung cấp / Hãng (Vendor Case Ref)"
          value={vendorCaseReference}
          placeholder="VD: CISCO-CASE-88291..."
          onChange={setVendorCaseReference}
          disabled={isSubmitting}
        />

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <ActionButton
            variant="full"
            iconName="Add"
            label={isSubmitting ? "Đang tạo..." : "Xác nhận mở RMA"}
            disabled={!originalSerialNumber.trim() || isSubmitting}
            onClick={submit}
          />
        </div>
      </div>
    </div>
  );
};
