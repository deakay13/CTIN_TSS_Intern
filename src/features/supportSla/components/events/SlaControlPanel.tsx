import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import {
  ConfirmDialog,
  CustomTextField,
  DropdownField,
} from "@core/ui/fields";
import { useToast } from "@core/ui/Toast";

import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaStateLabel } from "../SlaUiLabels";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import formStyles from "../forms/SlaForms.module.scss";
import styles from "../../pages/SlaManagementPage.module.scss";

type PauseDecision = "approve" | "reject" | "resume";

export interface ISlaControlPanelProps {
  vm: SlaAdministrationVM;
  /** Pause form state — lifted to parent so footer can host the submit button */
  pauseReason: string;
  onPauseReasonChange: (v: string) => void;
  waitingStatus: "WaitingCustomer" | "ApprovedHold";
  onWaitingStatusChange: (v: "WaitingCustomer" | "ApprovedHold") => void;
  expectedResumeAt: string;
  onExpectedResumeAtChange: (v: string) => void;
  /** Recalculate flow state — lifted so footer can host the trigger button */
  showRecalculation: boolean;
  onShowRecalculationChange: (v: boolean) => void;
}

export const SlaControlPanel: React.FC<ISlaControlPanelProps> = ({
  vm,
  pauseReason,
  onPauseReasonChange,
  waitingStatus,
  onWaitingStatusChange,
  expectedResumeAt,
  onExpectedResumeAtChange,
  showRecalculation,
  onShowRecalculationChange,
}) => {
  const toast = useToast();
  const [decisionNote, setDecisionNote] = React.useState("");
  const [decision, setDecision] = React.useState<PauseDecision>();
  const [isDeciding, setIsDeciding] = React.useState(false);
  const [recalculationReason, setRecalculationReason] = React.useState("");
  const [recalculationStep, setRecalculationStep] = React.useState(0);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const pause = vm.ticketSla.snapshot.activePause;
  const canApprove = vm.commandActor.role === "TeamLead" ||
    vm.commandActor.role === "SlaAdmin";

  const requestPause = async (): Promise<void> => {
    const detail = `${pauseReason}${expectedResumeAt
      ? ` · Expected resume: ${expectedResumeAt}`
      : ""}`;
    if (await vm.requestPause(detail, waitingStatus)) {
      toast.success("Đã gửi yêu cầu pause SLA.");
      onPauseReasonChange("");
      onExpectedResumeAtChange("");
    } else {
      toast.error(vm.error || "Không thể gửi yêu cầu pause.");
    }
  };

  const runDecision = async (): Promise<void> => {
    if (!decision) return;
    setIsDeciding(true);
    try {
      const success = decision === "approve"
        ? await vm.approvePause(decisionNote)
        : decision === "reject"
          ? await vm.rejectPause(decisionNote)
          : await vm.resumeSla();
      if (success) {
        toast.success(
          decision === "resume"
            ? "Đã resume và cộng bù deadline SLA."
            : "Đã cập nhật yêu cầu pause.",
        );
        setDecision(undefined);
        setDecisionNote("");
      } else {
        toast.error(vm.error || "Không thể cập nhật pause workflow.");
      }
    } finally {
      setIsDeciding(false);
    }
  };

  const recalculate = async (): Promise<void> => {
    setIsSubmitting(true);
    try {
      if (await vm.recalculateSla(recalculationReason)) {
        toast.success("Recalculate SLA thành công; audit đã được ghi.");
        setRecalculationReason("");
        onShowRecalculationChange(false);
        setRecalculationStep(0);
      } else {
        toast.error(vm.error || "Không thể recalculate SLA.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const decisionCopy = decision === "approve"
    ? {
      title: "Phê duyệt pause?",
      message: "Timer SLA sẽ chuyển sang trạng thái Paused.",
      label: "Phê duyệt",
    }
    : decision === "reject"
      ? {
        title: "Từ chối pause?",
        message: "Yêu cầu pause sẽ bị từ chối và SLA tiếp tục chạy.",
        label: "Từ chối",
      }
      : {
        title: "Resume SLA?",
        message: "Deadline sẽ được cộng bù theo thời gian pause và calendar snapshot.",
        label: "Resume",
      };

  return (
    <section className={styles.controlPanel}>
      {/* ── Info card ── */}
      <div className={styles.slaInfoCard}>
        <div className={styles.slaInfoItem}>
          <span className={styles.slaInfoLabel}>Quyền hiện tại</span>
          <span className={`${styles.slaInfoBadge} ${styles.slaInfoBadgeRole}`}>
            {vm.commandActor.role}
          </span>
        </div>
        <div className={styles.slaInfoItem}>
          <span className={styles.slaInfoLabel}>Pause workflow</span>
          <span
            className={styles.slaInfoBadge}
            data-pause={pause?.status ?? "none"}
          >
            {pause?.status ?? "Không có yêu cầu"}
          </span>
        </div>
        <div className={styles.slaInfoItem} style={{ borderRight: "none" }}>
          <span className={styles.slaInfoLabel}>Policy snapshot</span>
          <span className={styles.slaInfoValue}>
            {vm.ticketSlaReadModel.policyCode || "Not configured"}
            {" · "}v{vm.ticketSlaReadModel.policyVersion || "—"}
          </span>
        </div>
      </div>

      {/* ── Pause request form ── */}
      <div className={styles.slaControlBody}>
        {!pause && (
          <div className={formStyles.formGrid}>
            <DropdownField
              label="Trạng thái chờ"
              options={[
                { value: "WaitingCustomer", label: "Waiting customer" },
                { value: "ApprovedHold", label: "Approved hold" },
              ]}
              value={waitingStatus}
              onChange={(value) => onWaitingStatusChange(
                value as "WaitingCustomer" | "ApprovedHold",
              )}
            />
            <CustomTextField
              label="Lý do pause"
              required
              value={pauseReason}
              onChange={onPauseReasonChange}
            />
            {/* Time field — full width */}
            <div className={formStyles.fullWidth}>
              <CustomTextField
                label="Dự kiến resume"
                type="datetime-local"
                value={expectedResumeAt}
                onChange={onExpectedResumeAtChange}
              />
            </div>
          </div>
        )}

        {pause?.status === "PendingApproval" && (
          <div className={styles.pauseSummary}>
            <div>
              <small>Người yêu cầu</small>
              <strong>{pause.requestedBy.displayName}</strong>
            </div>
            <div>
              <small>Trạng thái chờ</small>
              <strong>{pause.ticketStatus}</strong>
            </div>
            <div>
              <small>Lý do</small>
              <strong>{pause.reason}</strong>
            </div>
          </div>
        )}

        {pause?.status === "PendingApproval" && canApprove && (
          <div className={styles.controlDecision}>
            <CustomTextField
              label="Ghi chú phê duyệt / từ chối"
              value={decisionNote}
              onChange={setDecisionNote}
            />
            <div className={styles.compactActions}>
              <button
                className={styles.slaDecisionBtn}
                data-variant="approve"
                type="button"
                onClick={() => setDecision("approve")}
              >
                ✓ Phê duyệt
              </button>
              <button
                className={styles.slaDecisionBtn}
                data-variant="reject"
                disabled={!decisionNote.trim()}
                type="button"
                onClick={() => setDecision("reject")}
              >
                ✕ Từ chối
              </button>
            </div>
          </div>
        )}

        {pause?.status === "Approved" && canApprove && (
          <div className={styles.controlRow}>
            <span>
              Đang pause từ {pause.pausedAt?.toLocaleString()}: {pause.reason}
            </span>
            <button
              className={styles.slaDecisionBtn}
              data-variant="resume"
              type="button"
              onClick={() => setDecision("resume")}
            >
              ▶ Resume SLA
            </button>
          </div>
        )}

        {/* ── Action row: Gửi pause + Recalculate ── */}
        <div className={styles.slaActionRow}>
          {!pause && (
            <ActionButton
              disabled={!pauseReason.trim()}
              iconName="Pause"
              label="Gửi yêu cầu pause"
              onClick={() => { void requestPause(); }}
              variant="ghost"
            />
          )}
          {canApprove && (
            <ActionButton
              iconName="Refresh"
              label="Recalculate SLA"
              onClick={() => onShowRecalculationChange(true)}
              variant="ghost"
            />
          )}
        </div>
      </div>

      <SlaFlowShell
        canContinue={recalculationStep < 2 ||
          !!recalculationReason.trim()}
        currentStep={recalculationStep}
        description="BR-09: bắt buộc permission, reason, confirm và audit before/after."
        flowId="SLA-RECALC"
        isDirty={!!recalculationReason}
        isSubmitting={isSubmitting}
        onCancel={() => onShowRecalculationChange(false)}
        onStepChange={setRecalculationStep}
        onSubmit={() => { void recalculate(); }}
        open={showRecalculation}
        steps={[
          { id: "current", label: "Hiện tại" },
          { id: "candidate", label: "Policy mới" },
          { id: "confirm", label: "Xác nhận" },
        ]}
        submitLabel="Xác nhận & ghi audit"
        title="Recalculate Ticket SLA"
      >
        {recalculationStep === 0 && (
          <SlaReviewGrid items={[
            { label: "Ticket", value: vm.ticketSlaReadModel.ticketCode },
            {
              label: "Policy hiện tại",
              value: `${vm.ticketSlaReadModel.policyCode || "—"} · v${vm.ticketSlaReadModel.policyVersion || "—"}`,
            },
            {
              label: "Trạng thái",
              value: slaStateLabel(vm.ticketSlaReadModel.state),
            },
            {
              label: "Calendar",
              value: `${vm.ticketSlaReadModel.calendarName || "—"} · ${vm.ticketSlaReadModel.timeZone || "—"}`,
            },
          ]} />
        )}
        {recalculationStep === 1 && (
          <div className={styles.previewCard}>
            <small>Resolver preview</small>
            <strong>
              {vm.preview(
                vm.ticketSla.snapshot.projectId,
                vm.ticketSla.snapshot.severity === "Major"
                  ? "High"
                  : vm.ticketSla.snapshot.severity,
              ).policy?.code || "SLA Not Configured"}
            </strong>
            <span>
              Resolver dùng catalog mới nhất từ adapter khi xác nhận.
            </span>
          </div>
        )}
        {recalculationStep === 2 && (
          <CustomTextField
            label="Lý do recalculation"
            multiline
            required
            rows={5}
            value={recalculationReason}
            onChange={setRecalculationReason}
          />
        )}
      </SlaFlowShell>

      <ConfirmDialog
        cancelDisabled={isDeciding}
        confirmDisabled={isDeciding}
        confirmLabel={isDeciding ? "Đang xử lý..." : decisionCopy.label}
        open={!!decision}
        subText={decisionCopy.message}
        title={decisionCopy.title}
        onCancel={() => setDecision(undefined)}
        onConfirm={() => { void runDecision(); }}
      />
    </section>
  );
};

export default SlaControlPanel;
