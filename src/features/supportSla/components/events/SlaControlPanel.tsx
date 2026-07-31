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
import styles from "../../pages/SlaManagementPage.module.scss";

type PauseDecision = "approve" | "reject" | "resume";

export const SlaControlPanel: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const toast = useToast();
  const [pauseReason, setPauseReason] = React.useState("");
  const [waitingStatus, setWaitingStatus] =
    React.useState<"WaitingCustomer" | "ApprovedHold">("WaitingCustomer");
  const [expectedResumeAt, setExpectedResumeAt] = React.useState("");
  const [decisionNote, setDecisionNote] = React.useState("");
  const [decision, setDecision] = React.useState<PauseDecision>();
  const [isDeciding, setIsDeciding] = React.useState(false);
  const [recalculationReason, setRecalculationReason] = React.useState("");
  const [recalculationStep, setRecalculationStep] = React.useState(0);
  const [showRecalculation, setShowRecalculation] = React.useState(false);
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
      setPauseReason("");
      setExpectedResumeAt("");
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
        setShowRecalculation(false);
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
      <header>
        <div>
          <small>Quyền hiện tại</small>
          <strong>{vm.commandActor.role}</strong>
        </div>
        <div>
          <small>Pause workflow</small>
          <strong>{pause?.status || "Không có yêu cầu"}</strong>
        </div>
        <div>
          <small>Policy snapshot</small>
          <strong>
            {vm.ticketSlaReadModel.policyCode || "Not configured"} ·
            v{vm.ticketSlaReadModel.policyVersion || "—"}
          </strong>
        </div>
      </header>

      {!pause && (
        <div className={styles.controlForm}>
          <DropdownField
            label="Trạng thái chờ"
            options={[
              { value: "WaitingCustomer", label: "Waiting customer" },
              { value: "ApprovedHold", label: "Approved hold" },
            ]}
            value={waitingStatus}
            onChange={(value) => setWaitingStatus(
              value as typeof waitingStatus,
            )}
          />
          <CustomTextField
            label="Lý do pause"
            required
            value={pauseReason}
            onChange={setPauseReason}
          />
          <CustomTextField
            label="Dự kiến resume"
            type="datetime-local"
            value={expectedResumeAt}
            onChange={setExpectedResumeAt}
          />
          <ActionButton
            disabled={!pauseReason.trim()}
            iconName="Pause"
            label="Gửi yêu cầu pause"
            onClick={requestPause}
            variant="ghost"
          />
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
            <ActionButton
              iconName="Accept"
              label="Phê duyệt"
              onClick={() => setDecision("approve")}
              variant="full"
            />
            <ActionButton
              disabled={!decisionNote.trim()}
              iconName="Cancel"
              label="Từ chối"
              onClick={() => setDecision("reject")}
              variant="ghost"
            />
          </div>
        </div>
      )}

      {pause?.status === "Approved" && canApprove && (
        <div className={styles.controlRow}>
          <span>
            Đang pause từ {pause.pausedAt?.toLocaleString()}: {pause.reason}
          </span>
          <ActionButton
            iconName="Play"
            label="Resume SLA"
            onClick={() => setDecision("resume")}
            variant="full"
          />
        </div>
      )}

      {canApprove && (
        <ActionButton
          iconName="Refresh"
          label="Recalculate SLA"
          onClick={() => setShowRecalculation(true)}
          variant="ghost"
        />
      )}

      <SlaFlowShell
        canContinue={recalculationStep < 2 ||
          !!recalculationReason.trim()}
        currentStep={recalculationStep}
        description="BR-09: bắt buộc permission, reason, confirm và audit before/after."
        flowId="SLA-RECALC"
        isDirty={!!recalculationReason}
        isSubmitting={isSubmitting}
        onCancel={() => setShowRecalculation(false)}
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
