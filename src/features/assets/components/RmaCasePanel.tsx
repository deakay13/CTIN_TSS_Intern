import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import { useIsMobile } from "@core/hooks";
import DropdownField from "@core/ui/fields/DropdownField";
import CustomTextField from "@core/ui/fields/CustomTextField";
import ActionButton from "@core/ui/buttons/ActionButton";

import { getAvailableRmaTransitions } from "../services/RmaWorkflowService";
import type { AssetRmaStatus, IAssetRmaCase, IAssetRmaEvent } from "../models/IAssetRmaCase";

export interface IRmaCasePanelProps {
  rmaCase: IAssetRmaCase;
  events: readonly IAssetRmaEvent[];
  isSubmitting?: boolean;
  onTransition?(rmaCaseId: number, status: AssetRmaStatus, replacementSerialNumber?: string): Promise<void> | void;
}

const RMA_STATUS_LABELS: Record<AssetRmaStatus, string> = {
  Opened: "Đã mở hồ sơ RMA",
  VendorAuthorized: "Hãng sản xuất đã xác nhận",
  ReplacementReceived: "Đã nhận thiết bị thay thế",
  Closed: "Hoàn tất / Đóng hồ sơ RMA",
  Cancelled: "Hồ sơ đã hủy",
};

const RMA_STATUS_COLORS: Record<AssetRmaStatus, { color: string; bg: string; border: string }> = {
  Opened: { color: "#0078d4", bg: "#eff6fc", border: "#c7e0f4" },
  VendorAuthorized: { color: "#8764b8", bg: "#f2edf9", border: "#d6c7ec" },
  ReplacementReceived: { color: "#107c41", bg: "#dff6dd", border: "#92c353" },
  Closed: { color: "#107c41", bg: "#dff6dd", border: "#92c353" },
  Cancelled: { color: "#a80000", bg: "#fde7e9", border: "#f3b6b7" },
};

export const RmaCasePanel: React.FC<IRmaCasePanelProps> = ({ rmaCase, events, isSubmitting, onTransition }) => {
  const isMobile = useIsMobile(768);
  const transitions = getAvailableRmaTransitions(rmaCase.status);
  const [nextStatus, setNextStatus] = React.useState<AssetRmaStatus | undefined>(transitions[0]);
  const [replacementSerialNumber, setReplacementSerialNumber] = React.useState("");

  React.useEffect(() => setNextStatus(transitions[0]), [rmaCase.status]);
  const requiresReplacementSerial = nextStatus === "ReplacementReceived";
  const canSubmit = Boolean(nextStatus && (!requiresReplacementSerial || replacementSerialNumber.trim()));

  const submit = (): void => {
    if (!nextStatus || !onTransition || !canSubmit) return;
    void onTransition(rmaCase.id, nextStatus, replacementSerialNumber.trim() || undefined);
  };

  const currentBadgeStyle = RMA_STATUS_COLORS[rmaCase.status] || { color: "#323130", bg: "#f3f2f1", border: "#e1dfdd" };

  const transitionOptions = transitions.map((status) => ({
    value: status,
    label: RMA_STATUS_LABELS[status] || status,
  }));

  return (
    <article
      aria-label={`Hồ sơ RMA #${rmaCase.id}`}
      style={{
        border: "1px solid #e1dfdd",
        borderRadius: "8px",
        padding: isMobile ? "14px" : "18px",
        backgroundColor: "#ffffff",
        marginBottom: "16px",
        boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.04)",
        boxSizing: "border-box",
        width: "100%",
        maxWidth: "100%",
      }}
    >
      {/* Header Info Banner */}
      <div
        style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          justifyContent: "space-between",
          alignItems: isMobile ? "flex-start" : "center",
          gap: "10px",
          borderBottom: "1px solid #edebe9",
          paddingBottom: "12px",
          marginBottom: "14px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              backgroundColor: "#eff6fc",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#0078d4",
            }}
          >
            <Icon iconName="BuildQueue" style={{ fontSize: "18px" }} />
          </div>
          <div>
            <div style={{ fontSize: "16px", fontWeight: 700, color: "#323130" }}>
              Hồ sơ RMA #{rmaCase.id}
            </div>
            <div style={{ fontSize: "13px", color: "#605e5c", marginTop: "2px" }}>
              Serial gốc: <span style={{ fontWeight: 600, color: "#323130" }}>{rmaCase.originalSerialNumber}</span>
              {rmaCase.replacementSerialNumber && (
                <>
                  {" | "}Serial thay thế: <span style={{ fontWeight: 600, color: "#107c41" }}>{rmaCase.replacementSerialNumber}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <span
          style={{
            display: "inline-block",
            padding: "4px 12px",
            borderRadius: "16px",
            fontSize: "12px",
            fontWeight: 700,
            color: currentBadgeStyle.color,
            backgroundColor: currentBadgeStyle.bg,
            border: `1px solid ${currentBadgeStyle.border}`,
            whiteSpace: "nowrap",
          }}
        >
          {RMA_STATUS_LABELS[rmaCase.status] || rmaCase.status}
        </span>
      </div>

      {/* Workflow Transition Action Card */}
      {onTransition && transitions.length > 0 && (
        <div
          style={{
            background: "#f9f9fb",
            border: "1px solid #e1dfdd",
            borderRadius: "6px",
            padding: "14px 16px",
            marginBottom: "16px",
          }}
        >
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#0078d4", marginBottom: "10px" }}>
            CẬP NHẬT TIẾN ĐỘ RMA
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              flexWrap: "wrap",
              gap: "12px",
              alignItems: isMobile ? "stretch" : "flex-end",
            }}
          >
            <div style={{ flex: isMobile ? "1 1 100%" : "1 1 240px", minWidth: isMobile ? "100%" : "200px" }}>
              <DropdownField
                label="Trạng thái chuyển tiếp"
                value={nextStatus || ""}
                options={transitionOptions}
                onChange={(val) => setNextStatus(val as AssetRmaStatus)}
                disabled={isSubmitting}
              />
            </div>

            {requiresReplacementSerial && (
              <div style={{ flex: isMobile ? "1 1 100%" : "1 1 240px", minWidth: isMobile ? "100%" : "200px" }}>
                <CustomTextField
                  label="Serial Number mới thay thế"
                  required
                  value={replacementSerialNumber}
                  placeholder="Nhập Serial Number mới..."
                  onChange={setReplacementSerialNumber}
                  disabled={isSubmitting}
                />
              </div>
            )}

            <div style={{ flex: "0 0 auto" }}>
              <ActionButton
                variant="full"
                iconName="Refresh"
                label={isSubmitting ? "Đang cập nhật..." : "Cập nhật RMA"}
                disabled={!canSubmit || isSubmitting}
                onClick={submit}
              />
            </div>
          </div>
        </div>
      )}

      {/* Timeline Event Log History */}
      <div>
        <div style={{ fontSize: "13px", fontWeight: 600, color: "#605e5c", marginBottom: "10px" }}>
          Nhật ký tiến độ xử lý & Lịch sử trạng thái ({events.length})
        </div>

        <ol
          aria-label={`Lịch sử RMA #${rmaCase.id}`}
          style={{
            margin: 0,
            padding: "0 0 0 16px",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          {events.map((event) => (
            <li
              key={event.id}
              style={{
                fontSize: "13px",
                color: "#323130",
                lineHeight: "1.4",
              }}
            >
              <span style={{ fontWeight: 600 }}>
                {event.fromStatus ? `${RMA_STATUS_LABELS[event.fromStatus] || event.fromStatus} → ` : ""}
                <span style={{ color: "#0078d4" }}>{RMA_STATUS_LABELS[event.toStatus] || event.toStatus}</span>
              </span>
              <span style={{ color: "#605e5c", marginLeft: "8px", fontSize: "12px" }}>
                (Thực hiện bởi: <strong>{event.actor.displayName}</strong>)
              </span>
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
};
