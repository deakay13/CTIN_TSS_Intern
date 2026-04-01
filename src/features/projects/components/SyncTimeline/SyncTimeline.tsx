import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { ISyncTimelineStep } from "../../services/SyncService";

interface ISyncTimelineProps {
  steps: ISyncTimelineStep[];
}

const DOT_SIZE = 32;

function getStepVisual(step: ISyncTimelineStep): {
  bg: string;
  border: string;
  color: string;
  icon: string;
  labelColor: string;
} {
  if (step.key === "waiting_confirmation") {
    return {
      bg: "#fff7ed",
      border: "#fdba74",
      color: "#f97316",
      icon: "Clock",
      labelColor: "#f97316",
    };
  }

  if (step.key === "sync_success" && step.status === "done") {
    return {
      bg: "#ecfdf5",
      border: "#a7f3d0",
      color: "#16a34a",
      icon: "SkypeCircleCheck",
      labelColor: "#16a34a",
    };
  }

  if (step.status === "done") {
    return {
      bg: "#eff6ff",
      border: "#bfdbfe",
      color: "#2563eb",
      icon: "SkypeCircleCheck",
      labelColor: "#2563eb",
    };
  }

  if (step.status === "failed") {
    return {
      bg: "#fef2f2",
      border: "#fecaca",
      color: "#dc2626",
      icon: "ErrorBadge",
      labelColor: "#dc2626",
    };
  }

  return {
    bg: "#f9fafb",
    border: "#e5e7eb",
    color: "#9ca3af",
    icon: "CircleRing",
    labelColor: "#9ca3af",
  };
}

function StepDot({ step }: { step: ISyncTimelineStep }): React.ReactElement {
  const visual = getStepVisual(step);

  return (
    <div
      style={{
        width: DOT_SIZE,
        height: DOT_SIZE,
        borderRadius: "50%",
        backgroundColor: visual.bg,
        border: `2px solid ${visual.border}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        zIndex: 1,
      }}
    >
      <Icon iconName={visual.icon} style={{ fontSize: 16, color: visual.color }} />
    </div>
  );
}

const SyncTimeline: React.FC<ISyncTimelineProps> = ({ steps }) => {
  return (
    <div style={{ padding: "20px 0" }}>
      <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: 0 }}>
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;
          const visual = getStepVisual(step);
          const leftStep = index > 0 ? steps[index - 1] : null;
          const leftVisual = leftStep ? getStepVisual(leftStep) : null;

          return (
            <div
              key={step.key}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                position: "relative",
              }}
            >
              {index > 0 && (
                <div
                  style={{
                    position: "absolute",
                    top: DOT_SIZE / 2,
                    right: "50%",
                    width: "100%",
                    height: 2,
                    backgroundColor:
                      leftStep?.status === "done"
                        ? leftVisual?.border || "#bfdbfe"
                        : "#e5e7eb",
                    zIndex: 0,
                  }}
                />
              )}
              {!isLast && (
                <div
                  style={{
                    position: "absolute",
                    top: DOT_SIZE / 2,
                    left: "50%",
                    width: "100%",
                    height: 2,
                    backgroundColor:
                      step.status === "done" ? visual.border : "#e5e7eb",
                    zIndex: 0,
                  }}
                />
              )}

              <StepDot step={step} />

              <div style={{ marginTop: 8, textAlign: "center", padding: "0 4px" }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    lineHeight: 1.4,
                    color: visual.labelColor,
                  }}
                >
                  {step.label}
                </div>
                {step.date && (
                  <div style={{ fontSize: 10, color: "#9ca3af", marginTop: 2 }}>
                    {new Date(step.date).toLocaleDateString("vi-VN", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "2-digit",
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
