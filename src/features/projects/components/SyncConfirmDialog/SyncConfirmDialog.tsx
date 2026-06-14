import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { formControlStyles } from "@core/ui";
import type { IAPCProject } from "../../models/IApcProject";
import { formatProjectPerson } from "../../utils/projectPeople";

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

  const [isMobile, setIsMobile] = React.useState(false);
  React.useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  React.useEffect(() => {
    setSelectedId(candidates.length === 1 ? candidates[0].id : null);
  }, [candidates]);

  const selected = candidates.find((candidate) => candidate.id === selectedId) ?? null;

  return (
    <>
      <div
        style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(0,0,0,0.35)",
          zIndex: 100200,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        onClick={onCancel}
      />

      <div
        style={{
          position: "fixed",
          zIndex: 100201,
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          backgroundColor: "#fff",
          borderRadius: 12,
          width: 620,
          maxWidth: "95vw",
          boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
          overflow: "hidden",
        }}
      >
        <div style={{ padding: "24px 24px 0", textAlign: "center" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              backgroundColor: "#eff6ff",
              margin: "0 auto 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon iconName="Sync" style={{ fontSize: 24, color: "#0f6cbd" }} />
          </div>

          <p style={{ margin: "0 0 6px", fontSize: 15, color: "#374151", lineHeight: 1.6 }}>
            AM <strong>{formatProjectPerson(amName) || "N/A"}</strong>, thuộc <strong>{bu || "N/A"}</strong>
          </p>
          <p
            style={{
              margin: 0,
              fontSize: 15,
              color: "#374151",
              fontWeight: 600,
              lineHeight: 1.6,
            }}
          >
            hiện đang có <strong style={{ color: "#0f6cbd" }}>{candidates.length}</strong> dự án
            có khách hàng là <strong>{customer || "N/A"}</strong>, hãy xác nhận?
          </p>
        </div>

        <div style={{ padding: "20px 24px", maxHeight: 300, overflowY: "auto" }}>
          {candidates.length === 0 ? (
            <div style={{ textAlign: "center", padding: "28px 0", color: "#9ca3af", fontSize: 13 }}>
              <Icon
                iconName="SearchIssue"
                style={{
                  fontSize: 28,
                  display: "block",
                  margin: "0 auto 10px",
                  color: "#d1d5db",
                }}
              />
              Không tìm thấy dự án phù hợp trong hệ thống cấp mã.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {candidates.map((candidate) => {
                const isSelected = candidate.id === selectedId;

                return (
                  <label
                    key={candidate.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 12,
                      padding: "14px 16px",
                      borderRadius: 10,
                      cursor: "pointer",
                      border: `1.5px solid ${isSelected ? "#93c5fd" : "#e5e7eb"}`,
                      backgroundColor: isSelected ? "#eff6ff" : "#ffffff",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <input
                      type="radio"
                      name="sync-candidate"
                      checked={isSelected}
                      onChange={() => setSelectedId(candidate.id)}
                      style={{
                        marginTop: isMobile ? 6 : 4,
                        accentColor: "#0f6cbd",
                        flexShrink: 0,
                        width: isMobile ? 20 : 13,
                        height: isMobile ? 20 : 13,
                        cursor: "pointer",
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>
                        {candidate.projectName}
                      </div>
                      <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>
                        Mã PMS: <strong>{candidate.projectId || "—"}</strong>
                        {candidate.amName && <> · AM: {formatProjectPerson(candidate.amName) || candidate.amName}</>}
                      </div>
                      {candidate.description && (
                        <div
                          style={{
                            fontSize: 12,
                            color: "#6b7280",
                            marginTop: 4,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {candidate.description}
                        </div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div
          style={{
            padding: isMobile ? "16px" : "14px 24px 20px",
            display: "flex",
            flexDirection: isMobile ? "column-reverse" : "row",
            justifyContent: "center",
            gap: 12,
            borderTop: "1px solid #f3f4f6",
          }}
        >
          <button
            type="button"
            className={formControlStyles.buttonSecondary}
            onClick={onCancel}
            style={isMobile ? { width: "100%", padding: "12px" } : undefined}
          >
            Để sau
          </button>
          <button
            type="button"
            className={formControlStyles.buttonPrimary}
            disabled={!selected}
            style={{
              opacity: selected ? 1 : 0.45,
              width: isMobile ? "100%" : "auto",
              padding: isMobile ? "12px" : "10px 15px",
            }}
            onClick={() => {
              if (selected) {
                onConfirm(selected);
              }
            }}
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
