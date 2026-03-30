import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { ISyncTimelineStep } from "../../services/SyncService";

interface ISyncTimelineProps {
  steps: ISyncTimelineStep[];
}

const DOT_SIZE = 32;

function StepDot({ status }: { status: ISyncTimelineStep["status"] }): React.ReactElement {
  const configs: Record<ISyncTimelineStep["status"], { bg: string; color: string; icon: string; border: string }> = {
    done:    { bg: "#eff6ff", color: "#006aad", icon: "SkypeCircleCheck", border: "#bfdbfe" },
    pending: { bg: "#f9fafb", color: "#9ca3af", icon: "CircleRing", border: "#e5e7eb" },
    failed:  { bg: "#fef2f2", color: "#dc2626", icon: "ErrorBadge",  border: "#fecaca" },
    skipped: { bg: "#f9fafb", color: "#d1d5db", icon: "CirclePause", border: "#e5e7eb" },
  };
  const cfg = configs[status];
  return (
    <div style={{
      width: DOT_SIZE, height: DOT_SIZE, borderRadius: "50%",
      backgroundColor: cfg.bg, border: `2px solid ${cfg.border}`,
      display: "flex", alignItems: "center", justifyContent: "center",
      flexShrink: 0, zIndex: 1,
    }}>
      <Icon iconName={cfg.icon} style={{ fontSize: 16, color: cfg.color }} />
    </div>
  );
}

const SyncTimeline: React.FC<ISyncTimelineProps> = ({ steps }) => {
  return (
    <div style={{ padding: "20px 0" }}>
      <p style={{ margin: "0 0 20px", fontWeight: 700, fontSize: 14, color: "#374151" }}>
        <Icon iconName="Timeline" style={{ marginRight: 8, color: "#006aad" }} />
        Tiến trình đồng bộ
      </p>

      <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: 0 }}>
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          const lineColor = step.status === "done" ? "#bfdbfe" : "#e5e7eb";
          return (
            <div key={step.key} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
              {/* Connector line (left) */}
              {idx > 0 && (
                <div style={{
                  position: "absolute", top: DOT_SIZE / 2, right: "50%",
                  width: "100%", height: 2,
                  backgroundColor: steps[idx - 1].status === "done" ? "#bfdbfe" : "#e5e7eb",
                  zIndex: 0,
                }} />
              )}
              {/* Connector line (right) */}
              {!isLast && (
                <div style={{
                  position: "absolute", top: DOT_SIZE / 2, left: "50%",
                  width: "100%", height: 2,
                  backgroundColor: lineColor,
                  zIndex: 0,
                }} />
              )}

              <StepDot status={step.status} />

              <div style={{ marginTop: 8, textAlign: "center", padding: "0 4px" }}>
                <div style={{
                  fontSize: 11, fontWeight: 600, lineHeight: 1.4,
                  color: step.status === "done"
                    ? "#006aad"
                    : step.status === "failed"
                      ? "#dc2626"
                      : "#9ca3af",
                }}>
                  {step.label}
                </div>
                {step.date && (
                  <div style={{ fontSize: 10, color: "#9ca3af", marginTop: 2 }}>
                    {new Date(step.date).toLocaleDateString("vi-VN", {
                      day: "2-digit", month: "2-digit", year: "2-digit",
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SyncTimeline;
