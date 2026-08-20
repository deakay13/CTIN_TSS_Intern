import * as React from "react";
import { Icon, Spinner, SpinnerSize } from "@fluentui/react";
import ActionButton from "@core/ui/buttons/ActionButton";
import { useIsMobile } from "@core/hooks";
import { IImportCheckStep } from "../viewmodels/useProjectDataImportVM";

export interface IProjectImportProgressModalProps {
  isOpen: boolean;
  file: File | null;
  steps: readonly IImportCheckStep[];
  onClose: () => void;
  onSelectAnotherFile?: () => void;
}

const MODAL_ANIMATION_CSS = `
@keyframes tssProgressModalFadeIn {
  from {
    opacity: 0;
    transform: scale(0.96) translateY(-6px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}
@keyframes tssCheckPop {
  0% {
    transform: scale(0.5);
    opacity: 0;
  }
  70% {
    transform: scale(1.18);
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}
@keyframes tssSubtextFade {
  from {
    opacity: 0;
    transform: translateY(3px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes tssBarShimmer {
  0% { background-position: 0 0; }
  100% { background-position: 24px 0; }
}
.tss-progress-modal-card {
  animation: tssProgressModalFadeIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}
.tss-check-icon {
  animation: tssCheckPop 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}
.tss-step-detail {
  animation: tssSubtextFade 0.2s ease-out;
}
.tss-micro-bar {
  background-image: linear-gradient(
    135deg,
    rgba(255, 255, 255, 0.25) 25%,
    transparent 25%,
    transparent 50%,
    rgba(255, 255, 255, 0.25) 50%,
    rgba(255, 255, 255, 0.25) 75%,
    transparent 75%,
    transparent
  );
  background-size: 12px 12px;
  animation: tssBarShimmer 0.6s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .tss-progress-modal-card,
  .tss-check-icon,
  .tss-step-detail,
  .tss-micro-bar {
    animation: none !important;
  }
}
`;

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function renderStepBadge(status: IImportCheckStep["status"]): React.ReactNode {
  switch (status) {
    case "in_progress":
      return (
        <div
          style={{
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            backgroundColor: "#eff6fc",
            border: "1.5px solid #0078d4",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxSizing: "border-box",
            flexShrink: 0,
          }}
        >
          <Spinner size={SpinnerSize.xSmall} aria-label="Đang xử lý" />
        </div>
      );
    case "completed":
      return (
        <div
          style={{
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            backgroundColor: "#e7f4ea",
            border: "1.5px solid #bfe5c7",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxSizing: "border-box",
            flexShrink: 0,
          }}
        >
          <Icon
            iconName="CheckMark"
            className="tss-check-icon"
            style={{ fontSize: 13, color: "#107c41", fontWeight: "bold" }}
            aria-label="Đã hoàn thành"
          />
        </div>
      );
    case "error":
      return (
        <div
          style={{
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            backgroundColor: "#fde7e9",
            border: "1.5px solid #f3b2b6",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxSizing: "border-box",
            flexShrink: 0,
          }}
        >
          <Icon
            iconName="ErrorBadge"
            style={{ fontSize: 14, color: "#a80000" }}
            aria-label="Có lỗi"
          />
        </div>
      );
    case "pending":
    default:
      return (
        <div
          style={{
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            backgroundColor: "#f8f9fa",
            border: "1.5px solid #d2d0ce",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxSizing: "border-box",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              backgroundColor: "#a19f9d",
            }}
          />
        </div>
      );
  }
}

export const ProjectImportProgressModal: React.FC<IProjectImportProgressModalProps> = ({
  isOpen,
  file,
  steps,
  onClose,
  onSelectAnotherFile,
}) => {
  const isMobile = useIsMobile(768);

  const hasError = React.useMemo(() => {
    return steps.some((step) => step.status === "error");
  }, [steps]);

  // Overall progress calculation (0 to 100)
  const progressPercent = React.useMemo(() => {
    if (!steps.length) return 0;
    const completed = steps.filter((s) => s.status === "completed").length;
    const inProgress = steps.some((s) => s.status === "in_progress");
    const pct = Math.round(((completed + (inProgress ? 0.5 : 0)) / steps.length) * 100);
    return Math.min(100, Math.max(0, pct));
  }, [steps]);

  // Handle escape key
  React.useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const isExcel = file?.name ? /\.(xlsx|xls|csv)$/i.test(file.name) : false;
  const fileIconName = isExcel ? "ExcelDocument" : "Page";
  const allCompleted = steps.length > 0 && steps.every((s) => s.status === "completed");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tss-progress-modal-title"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(0, 0, 0, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10000,
        padding: isMobile ? "16px" : "24px",
        boxSizing: "border-box",
        backdropFilter: "blur(2px)",
      }}
    >
      <style>{MODAL_ANIMATION_CSS}</style>
      <div
        className="tss-progress-modal-card"
        style={{
          background: "#ffffff",
          borderRadius: "10px",
          border: "1px solid #edebe9",
          boxShadow: "0 12px 36px rgba(0, 0, 0, 0.15)",
          width: "100%",
          maxWidth: isMobile ? "100%" : "480px",
          padding: isMobile ? "20px 18px" : "26px 24px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Top Micro Progress Bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "3px",
            backgroundColor: "#f3f2f1",
          }}
        >
          <div
            className={allCompleted ? "" : "tss-micro-bar"}
            style={{
              width: `${progressPercent}%`,
              height: "100%",
              backgroundColor: allCompleted ? "#107c41" : hasError ? "#a80000" : "#0078d4",
              transition: "width 0.3s cubic-bezier(0.4, 0, 0.2, 1), background-color 0.3s ease",
            }}
          />
        </div>

        {/* Header */}
        <div style={{ marginBottom: file ? "14px" : "18px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h3
              id="tss-progress-modal-title"
              style={{
                margin: 0,
                fontSize: "16px",
                fontWeight: 600,
                color: "#201f1e",
                lineHeight: "22px",
              }}
            >
              Chuẩn bị dữ liệu nhập
            </h3>
            {allCompleted && (
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#107c41",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <Icon iconName="CheckMark" style={{ fontSize: 11 }} /> Hoàn tất
              </span>
            )}
          </div>

          {file && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginTop: "10px",
                padding: "8px 12px",
                background: "#f8f9fa",
                borderRadius: "6px",
                border: "1px solid #edebe9",
                boxSizing: "border-box",
              }}
            >
              <Icon
                iconName={fileIconName}
                style={{
                  fontSize: 16,
                  color: isExcel ? "#107c41" : "#0078d4",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "#323130",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  flex: 1,
                }}
                title={file.name}
              >
                {file.name}
              </span>
              <span
                style={{
                  fontSize: "12px",
                  color: "#605e5c",
                  fontWeight: 500,
                  flexShrink: 0,
                }}
              >
                ({formatFileSize(file.size)})
              </span>
            </div>
          )}
        </div>

        {/* Steps List with Vertical Stepper Connector Line */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            paddingTop: "4px",
            paddingBottom: "4px",
          }}
        >
          {steps.map((step, index) => {
            const isStepError = step.status === "error";
            const isStepActive = step.status === "in_progress";
            const isStepCompleted = step.status === "completed";
            const isLastStep = index === steps.length - 1;

            return (
              <div
                key={step.id}
                style={{
                  display: "flex",
                  alignItems: "stretch",
                  gap: "12px",
                }}
              >
                {/* Left Column: Badge + Connector Line */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    width: "24px",
                    flexShrink: 0,
                  }}
                >
                  {renderStepBadge(step.status)}
                  {!isLastStep && (
                    <div
                      style={{
                        width: "2px",
                        flex: 1,
                        minHeight: "18px",
                        backgroundColor: isStepCompleted ? "#107c41" : "#edebe9",
                        transition: "background-color 0.3s ease",
                        marginTop: "4px",
                        marginBottom: "4px",
                      }}
                    />
                  )}
                </div>

                {/* Right Column: Step Info */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    minWidth: 0,
                    paddingBottom: isLastStep ? "0" : "14px",
                    justifyContent: "center",
                  }}
                >
                  <div
                    style={{
                      fontSize: "14px",
                      fontWeight: 600,
                      color: isStepError
                        ? "#a80000"
                        : isStepActive
                        ? "#0078d4"
                        : isStepCompleted
                        ? "#323130"
                        : "#797775",
                      lineHeight: "24px",
                      transition: "color 0.2s ease",
                    }}
                  >
                    {step.title}
                  </div>
                  {step.detail && (
                    <div
                      className="tss-step-detail"
                      style={{
                        fontSize: "12.5px",
                        color: isStepError
                          ? "#a80000"
                          : isStepActive
                          ? "#0078d4"
                          : "#605e5c",
                        marginTop: "1px",
                        lineHeight: "17px",
                        wordBreak: "break-word",
                      }}
                    >
                      {step.detail}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer actions when error occurs */}
        {hasError && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: "8px",
              marginTop: "20px",
              paddingTop: "14px",
              borderTop: "1px solid #edebe9",
              flexWrap: "wrap",
            }}
          >
            {onSelectAnotherFile && (
              <ActionButton
                variant="ghost"
                iconName="OpenFile"
                label="Chọn tập tin khác"
                onClick={onSelectAnotherFile}
              />
            )}
            <ActionButton
              variant="full"
              iconName="Cancel"
              label="Đóng"
              onClick={onClose}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectImportProgressModal;
