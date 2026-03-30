import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { formControlStyles } from "@core/ui";
import type { IAPCProject } from "../../repositories/SyncRepository";

interface ISyncConfirmDialogProps {
  amName: string;
  bu: string;
  customer: string;
  candidates: IAPCProject[];
  onConfirm: (selected: IAPCProject) => void;
  onCancel: () => void;
}

const SyncConfirmDialog: React.FC<ISyncConfirmDialogProps> = ({
  amName,
  bu,
  customer,
  candidates,
  onConfirm,
  onCancel,
}) => {
  const [selectedId, setSelectedId] = React.useState<number | null>(
    candidates.length === 1 ? candidates[0].id : null,
  );

  const selected = candidates.find((c) => c.id === selectedId) ?? null;

  return (
    <>
      {/* Overlay */}
      <div
        style={{
          position: "fixed", inset: 0,
          backgroundColor: "rgba(0,0,0,0.35)",
          zIndex: 1100,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
        onClick={onCancel}
      />

      {/* Dialog */}
      <div style={{
        position: "fixed", zIndex: 1101,
        top: "50%", left: "50%",
        transform: "translate(-50%, -50%)",
        backgroundColor: "#fff",
        borderRadius: 12,
        width: 520,
        maxWidth: "95vw",
        boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
        overflow: "hidden",
      }}>
        {/* Header */}
        <div style={{ padding: "20px 24px 0", textAlign: "center" }}>
          <div style={{
            width: 48, height: 48, borderRadius: "50%",
            backgroundColor: "#eff6ff", margin: "0 auto 12px",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Icon iconName="Sync" style={{ fontSize: 22, color: "#006aad" }} />
          </div>
          <p style={{ margin: "0 0 4px", fontSize: 14, color: "#374151", lineHeight: 1.6 }}>
            AM <strong>{amName || "N/A"}</strong>, thuộc <strong>{bu}</strong>
          </p>
          <p style={{ margin: 0, fontSize: 14, color: "#374151", fontWeight: 600 }}>
            hiện đang có <strong style={{ color: "#006aad" }}>{candidates.length}</strong> dự án có khách hàng là{" "}
            <strong>{customer}</strong>, hãy xác nhận?
          </p>
        </div>

        {/* Candidate list */}
        <div style={{ padding: "16px 24px", maxHeight: 280, overflowY: "auto" }}>
          {candidates.length === 0 ? (
            <div style={{ textAlign: "center", padding: "24px 0", color: "#9ca3af", fontSize: 13 }}>
              <Icon iconName="SearchIssue" style={{ fontSize: 28, display: "block", margin: "0 auto 8px", color: "#d1d5db" }} />
              Không tìm thấy dự án phù hợp trong hệ thống cấp mã.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {candidates.map((c) => {
                const isSelected = c.id === selectedId;
                return (
                  <label
                    key={c.id}
                    style={{
                      display: "flex", alignItems: "flex-start", gap: 12,
                      padding: "10px 14px", borderRadius: 8, cursor: "pointer",
                      border: `1.5px solid ${isSelected ? "#006aad" : "#e5e7eb"}`,
                      backgroundColor: isSelected ? "#eff6ff" : "#fafafa",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => setSelectedId(isSelected ? null : c.id)}
                      style={{ marginTop: 2, accentColor: "#006aad", flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>
                        {c.projectName}
                      </div>
                      {c.description && (
                        <div style={{
                          fontSize: 12, color: "#6b7280", marginTop: 2,
                          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                        }}>
                          {c.description}
                        </div>
                      )}
                      <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 4 }}>
                        Mã PMS: <strong>{c.projectId || "—"}</strong>
                        {c.amName && <> · AM: {c.amName}</>}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: "12px 24px 20px",
          display: "flex", justifyContent: "center", gap: 12,
          borderTop: "1px solid #f3f4f6",
        }}>
          <button
            type="button"
            className={formControlStyles.buttonSecondary}
            onClick={onCancel}
          >
            Để sau
          </button>
          <button
            type="button"
            className={formControlStyles.buttonPrimary}
            disabled={!selected}
            style={{ opacity: selected ? 1 : 0.45 }}
            onClick={() => { if (selected) onConfirm(selected); }}
          >
            <Icon iconName="CheckMark" style={{ marginRight: 6, fontSize: 12 }} />
            Xác nhận
          </button>
        </div>
      </div>
    </>
  );
};

export default SyncConfirmDialog;
