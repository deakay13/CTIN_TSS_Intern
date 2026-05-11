import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { ISyncTimelineStep } from "../../services/SyncService";

interface ISyncTimelineProps {
  steps: ISyncTimelineStep[];
  /** Layout direction: horizontal (desktop stepper) or vertical (mobile/compact) */
  direction?: "horizontal" | "vertical";
  /** Show placeholder steps when there are no real steps */
  placeholderSteps?: string[];
}

const DOT_SIZE = 32;
const VERTICAL_DOT_SIZE = 14;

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

// ── Vertical Layout ───────────────────────────────────────────────────────────
const VerticalTimeline: React.FC<{ steps: ISyncTimelineStep[] }> = ({ steps }) => (
  <div style={{ position: "relative", paddingLeft: 12 }}>
    {steps.map((step, idx, arr) => {
      const isFailed = step.status === "failed";
      const isPending = step.status === "pending";
      const isCompleted = step.status === "done";

      const nodeBorder = isFailed ? "#ef4444"
        : isPending ? "#f97316"
          : isCompleted ? "#006aad"
            : "#d1d5db";
      const nodeBg = isCompleted ? "#006aad" : "#fff";
      const textColor = isFailed ? "#ef4444"
        : isPending ? "#f97316"
          : isCompleted ? "#1f2937"
            : "#9ca3af";

      return (
        <div key={step.key || idx} style={{ position: "relative", marginBottom: 16, paddingLeft: 28 }}>
          {/* Segment */}
          {idx < arr.length - 1 && (
            <div style={{
              position: "absolute", left: 6, top: 10, bottom: -26, width: 2,
              backgroundColor: "#e5e7eb", zIndex: 0
            }} />
          )}
          {/* Node */}
          <div style={{
            position: "absolute", left: 0, top: 3,
            width: VERTICAL_DOT_SIZE, height: VERTICAL_DOT_SIZE, borderRadius: "50%",
            border: `2px solid ${nodeBorder}`,
            backgroundColor: nodeBg,
            zIndex: 1,
          }} />
          {/* Label */}
          <p style={{
            margin: 0,
            fontSize: 13,
            fontWeight: isPending || isFailed ? 600 : 400,
            color: textColor,
            lineHeight: 1.4,
          }}>
            {step.label}
          </p>
          {step.date && (
            <span style={{ fontSize: 11, color: "#9ca3af" }}>
              {new Date(step.date).toLocaleDateString("vi-VN", {
                day: "2-digit", month: "2-digit", year: "2-digit",
              })}
            </span>
          )}
        </div>
      );
    })}
  </div>
);

// ── Vertical Placeholder ──────────────────────────────────────────────────────
const VerticalPlaceholder: React.FC<{ labels: string[] }> = ({ labels }) => (
  <div style={{ position: "relative", paddingLeft: 12 }}>
    {labels.map((label, idx, arr) => (
      <div key={idx} style={{ position: "relative", marginBottom: 16, paddingLeft: 28 }}>
        {idx < arr.length - 1 && (
          <div style={{
            position: "absolute", left: 6, top: 10, bottom: -26, width: 2,
            backgroundColor: "#f3f4f6", zIndex: 0
          }} />
        )}
        <div style={{
          position: "absolute", left: 0, top: 3,
          width: VERTICAL_DOT_SIZE, height: VERTICAL_DOT_SIZE, borderRadius: "50%",
          border: "2px solid #e5e7eb",
          backgroundColor: "#fff",
          zIndex: 1,
        }} />
        <p style={{ margin: 0, fontSize: 13, color: "#d1d5db" }}>{label}</p>
      </div>
    ))}
  </div>
);

// ── Horizontal Layout ─────────────────────────────────────────────────────────
const HorizontalTimeline: React.FC<{ steps: ISyncTimelineStep[] }> = ({ steps }) => (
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

// ── Horizontal Placeholder ───────────────────────────────────────────────────
const HorizontalPlaceholder: React.FC<{ labels: string[] }> = ({ labels }) => (
  <div style={{ padding: "20px 0" }}>
    <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: 0 }}>
      {labels.map((label, index) => {
        const isLast = index === labels.length - 1;
        return (
          <div
            key={index}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              position: "relative",
            }}
          >
            {index > 0 && (
              <div style={{
                position: "absolute",
                top: DOT_SIZE / 2,
                right: "50%",
                width: "100%",
                height: 2,
                backgroundColor: "#e5e7eb",
                zIndex: 0,
              }} />
            )}
            {!isLast && (
              <div style={{
                position: "absolute",
                top: DOT_SIZE / 2,
                left: "50%",
                width: "100%",
                height: 2,
                backgroundColor: "#e5e7eb",
                zIndex: 0,
              }} />
            )}
            <div style={{
              width: DOT_SIZE,
              height: DOT_SIZE,
              borderRadius: "50%",
              backgroundColor: "#f9fafb",
              border: "2px solid #e5e7eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              zIndex: 1,
            }}>
              <Icon iconName="CircleRing" style={{ fontSize: 16, color: "#d1d5db" }} />
            </div>
            <div style={{ marginTop: 8, textAlign: "center", padding: "0 4px",
              fontSize: 11, fontWeight: 600, lineHeight: 1.4, color: "#d1d5db" }}>
              {label}
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

// ── Main Component ────────────────────────────────────────────────────────────
const SyncTimeline: React.FC<ISyncTimelineProps> = ({
  steps,
  direction = "horizontal",
  placeholderSteps,
}) => {
  // Show placeholder if no steps and placeholderSteps provided
  if (steps.length === 0 && placeholderSteps && placeholderSteps.length > 0) {
    return direction === "vertical"
      ? <VerticalPlaceholder labels={placeholderSteps} />
      : <HorizontalPlaceholder labels={placeholderSteps} />;
  }

  if (steps.length === 0) {
    return null;
  }

  if (direction === "vertical") {
    return <VerticalTimeline steps={steps} />;
  }

  return <HorizontalTimeline steps={steps} />;
};

export default SyncTimeline;
