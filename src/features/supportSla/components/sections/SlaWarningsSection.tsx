import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaNotificationOutboxRecord } from "../../models/ISlaNotification";
import type { ISlaWarningPolicyDefinition } from "../../models/ISlaPolicyAdministration";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { SlaWarningFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import styles from "../../pages/SlaManagementPage.module.scss";

type NotificationCommand =
  | { kind: "evaluate"; title: string; message: string }
  | {
    kind: "sent" | "fail" | "replay";
    key: string;
    title: string;
    message: string;
  };

export const SlaWarningsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const toast = useToast();
  const [seed, setSeed] =
    React.useState<ISlaWarningPolicyDefinition>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [command, setCommand] =
    React.useState<NotificationCommand>();
  const [isRunningCommand, setIsRunningCommand] = React.useState(false);

  const warningColumns = React.useMemo<
    Column<ISlaWarningPolicyDefinition>[]
  >(() => [
    {
      id: "sla",
      title: "SLA",
      width: "160px",
      render: (warning) => (
        <strong>
          {vm.policies.find((item) =>
            item.id === warning.slaDefinitionId)?.code ||
            warning.slaDefinitionId}
        </strong>
      ),
    },
    {
      id: "milestone",
      title: "Milestone",
      width: "140px",
      render: (warning) => warning.milestone,
    },
    {
      id: "threshold",
      title: "Threshold",
      width: "110px",
      render: (warning) => warning.thresholdPercent
        ? `${warning.thresholdPercent}%`
        : `${warning.thresholdMinutes}m`,
    },
    {
      id: "action",
      title: "Action",
      width: "130px",
      render: (warning) => warning.action,
    },
    {
      id: "recipients",
      title: "Recipients",
      width: "220px",
      wrapText: true,
      render: (warning) => warning.recipients.length
        ? warning.recipients.join(", ")
        : "Theo workflow",
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "100px",
      render: (warning) => warning.isActive ? "Active" : "Inactive",
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "120px",
      render: (warning) => vm.canManageCatalog ? (
        <ActionButton
          iconName="Edit"
          label="Chỉnh sửa"
          onClick={() => {
            setSeed(warning);
            setFormOpen(true);
          }}
          size="small"
          variant="ghost"
        />
      ) : null,
    },
  ], [vm.canManageCatalog, vm.policies]);

  const logColumns = React.useMemo<
    Column<ISlaNotificationOutboxRecord>[]
  >(() => [
    {
      id: "ticket",
      title: "Ticket",
      width: "180px",
      render: (log) => <strong>{log.ticketCode}</strong>,
    },
    {
      id: "action",
      title: "Action",
      width: "150px",
      render: (log) => log.action,
    },
    {
      id: "target",
      title: "Milestone",
      width: "140px",
      render: (log) => log.target,
    },
    {
      id: "channel",
      title: "Channel",
      width: "120px",
      render: (log) => log.channel,
    },
    {
      id: "key",
      title: "Idempotency",
      width: "190px",
      render: (log) => (
        <code title={log.idempotencyKey}>
          {log.idempotencyKey.length > 22
            ? `${log.idempotencyKey.slice(0, 22)}…`
            : log.idempotencyKey}
        </code>
      ),
    },
    {
      id: "recipients",
      title: "Recipients",
      width: "200px",
      wrapText: true,
      render: (log) => log.recipients.join(", "),
    },
    {
      id: "status",
      title: "Status",
      width: "130px",
      render: (log) => (
        <div className={styles.cellStack}>
          <span className={styles.deliveryStatus}>{log.status}</span>
          {log.lastError && <small>{log.lastError}</small>}
        </div>
      ),
    },
    {
      id: "retry",
      title: "Retry",
      width: "80px",
      render: (log) => `${log.retryCount}/${log.maxRetries}`,
    },
    {
      id: "next",
      title: "Next attempt",
      width: "170px",
      render: (log) => log.nextAttemptAt?.toLocaleString() || "—",
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "200px",
      render: (log) => (
        <div className={styles.compactActions}>
          {(log.status === "Pending" || log.status === "Failed") && (
            <>
              <ActionButton
                disabled={isRunningCommand}
                iconName="CheckMark"
                label="Sent"
                onClick={() => setCommand({
                  kind: "sent",
                  key: log.idempotencyKey,
                  title: "Đánh dấu Sent?",
                  message: `Notification của ${log.ticketCode} sẽ chuyển sang Sent.`,
                })}
                size="small"
                variant="ghost"
              />
              <ActionButton
                disabled={isRunningCommand}
                iconName="ErrorBadge"
                label="Fail"
                onClick={() => setCommand({
                  kind: "fail",
                  key: log.idempotencyKey,
                  title: "Đánh dấu Failed?",
                  message: `Notification của ${log.ticketCode} sẽ được ghi nhận thất bại.`,
                })}
                size="small"
                variant="ghost"
              />
            </>
          )}
          {log.status === "DeadLetter" && (
            <ActionButton
              disabled={isRunningCommand}
              iconName="Refresh"
              label="Replay"
              onClick={() => setCommand({
                kind: "replay",
                key: log.idempotencyKey,
                title: "Replay dead-letter?",
                message: `Notification của ${log.ticketCode} sẽ được đưa lại vào hàng đợi.`,
              })}
              size="small"
              variant="ghost"
            />
          )}
        </div>
      ),
    },
  ], [isRunningCommand]);

  const runCommand = async (): Promise<void> => {
    if (!command) return;
    setIsRunningCommand(true);
    try {
      const success = command.kind === "evaluate"
        ? await vm.evaluateNotifications()
        : command.kind === "sent"
          ? await vm.markNotificationSent(command.key)
          : command.kind === "fail"
            ? await vm.failNotification(command.key)
            : await vm.replayNotification(command.key);
      if (success) {
        toast.success("Cập nhật notification thành công.");
        setCommand(undefined);
      } else {
        toast.error(vm.error || "Không thể cập nhật notification.");
      }
    } finally {
      setIsRunningCommand(false);
    }
  };

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "T\u1ed5ng warning", value: vm.warnings.length },
        {
          label: "\u0110ang ho\u1ea1t \u0111\u1ed9ng",
          value: vm.warnings.filter((item) => item.isActive).length,
          tone: "success",
        },
        {
          label: "Escalation rule",
          value: vm.warnings.filter((item) => item.action !== "Warn").length,
        },
        {
          label: "Delivery c\u1ea7n x\u1eed l\u00fd",
          value: vm.notificationLogs.filter((item) =>
            item.status === "Failed" || item.status === "DeadLetter").length,
          tone: "warning",
        },
      ]} />
      <div className={styles.automationHeader}>
        <div>
          <small>Next SLA action</small>
          <strong>
            {vm.nextSlaActionAt?.toLocaleString() || "Không có lịch"}
          </strong>
        </div>
        <div className={styles.compactActions}>
          {vm.canManageCatalog && (
            <ActionButton
              iconName="Add"
              label="Tạo warning"
              onClick={() => {
                setSeed(undefined);
                setFormOpen(true);
              }}
              variant="ghost"
            />
          )}
          {(vm.commandActor.role === "SlaAdmin" ||
            vm.commandActor.role === "TeamLead") && (
            <ActionButton
              iconName="Processing"
              label="Evaluate outbox"
              loading={isRunningCommand && command?.kind === "evaluate"}
              onClick={() => setCommand({
                kind: "evaluate",
                title: "Evaluate notification outbox?",
                message: "Hệ thống sẽ đánh giá candidate theo snapshot và warning policy hiện tại.",
              })}
              variant="full"
            />
          )}
        </div>
      </div>

      <DataTable
        columns={warningColumns}
        emptyDescription="Tạo rule warning/escalation cho SLA Published."
        emptyTitle="Chưa có Warning Policy"
        items={[...vm.warnings]}
      />

      <h3 className={styles.subsectionTitle}>Notification delivery log</h3>
      {vm.notificationIssues.map((issue) => (
        <InlineAlert
          key={`${issue.warningRuleId}-${issue.code}`}
          message={issue.message}
          type="error"
        />
      ))}
      <DataTable
        columns={logColumns}
        emptyDescription="Chạy Evaluate outbox để sinh notification candidate."
        emptyTitle="Chưa có notification candidate"
        items={[...vm.notificationLogs]}
      />

      <SlaWarningFlow
        onCancel={() => setFormOpen(false)}
        onSave={async (warning) => {
          const saved = await vm.saveWarning(warning);
          if (saved) toast.success("Lưu Warning Policy thành công.");
          else toast.error(vm.error || "Không thể lưu warning.");
          return saved;
        }}
        open={formOpen}
        policies={vm.policies}
        seed={seed}
      />

      <ConfirmDialog
        cancelDisabled={isRunningCommand}
        confirmDisabled={isRunningCommand}
        confirmLabel={isRunningCommand ? "Đang xử lý..." : "Xác nhận"}
        open={!!command}
        subText={command?.message || ""}
        title={command?.title || "Xác nhận thao tác"}
        onCancel={() => setCommand(undefined)}
        onConfirm={() => { void runCommand(); }}
      />
    </>
  );
};

export default SlaWarningsSection;
