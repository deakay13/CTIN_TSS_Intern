import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaNotificationOutboxRecord } from "../../models/ISlaNotification";
import type { ISlaWarningPolicyDefinition } from "../../models/ISlaPolicyAdministration";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import {
  slaCatalogStatusLabel,
  slaNotificationChannelLabel,
  slaNotificationStatusLabel,
  slaWarningActionLabel,
  slaWarningMilestoneLabel,
} from "../SlaUiLabels";
import { SlaWarningFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaMobileCardList } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

type NotificationCommand =
  | { kind: "evaluate"; title: string; message: string }
  | {
    kind: "sent" | "fail" | "replay";
    key: string;
    title: string;
    message: string;
  };

const formatSlaThreshold = (thresholdMinutes: number): string => {
  if (thresholdMinutes >= 24 * 60) {
    return `${(thresholdMinutes / (24 * 60)).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ngày`;
  }
  if (thresholdMinutes >= 60) {
    return `${(thresholdMinutes / 60).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} giờ`;
  }
  return `${thresholdMinutes} phút`;
};

export const SlaWarningsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const toast = useToast();
  const [seed, setSeed] =
    React.useState<ISlaWarningPolicyDefinition>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [command, setCommand] =
    React.useState<NotificationCommand>();
  const [isRunningCommand, setIsRunningCommand] = React.useState(false);
  const [isImportingWarnings, setIsImportingWarnings] = React.useState(false);
  const warningImportInputRef = React.useRef<HTMLInputElement>(null);
  const [showNotificationLog, setShowNotificationLog] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [logSearchText, setLogSearchText] = React.useState("");
  const [selectedLogStatus, setSelectedLogStatus] = React.useState("all");
  const openCreate = React.useCallback((): void => {
    setSeed(undefined);
    setFormOpen(true);
  }, []);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "sla-warnings:create",
      label: "Tạo cảnh báo",
      iconName: "Add",
      intent: "primary",
      visible: vm.canManageNotifications && !showNotificationLog,
      onInvoke: openCreate,
      ariaLabel: "Tạo chính sách cảnh báo SLA",
    },
    {
      id: "sla-warnings:import",
      label: "Nhập Excel",
      iconName: "Upload",
      visible: vm.canManageNotifications && !showNotificationLog,
      disabled: isImportingWarnings,
      loading: isImportingWarnings,
      onInvoke: () => warningImportInputRef.current?.click(),
      ariaLabel: "Nhập chính sách cảnh báo SLA từ Excel",
    },
    {
      id: "sla-warnings:evaluate",
      label: showNotificationLog ? "Quay lại" : "Đánh giá hàng đợi",
      iconName: showNotificationLog ? "Back" : "Processing",
      visible: vm.canManageNotifications,
      loading: isRunningCommand && command?.kind === "evaluate",
      onInvoke: () => showNotificationLog
        ? setShowNotificationLog(false)
        : setCommand({
          kind: "evaluate",
          title: "Đánh giá hàng đợi thông báo?",
          message: "Hệ thống sẽ quét toàn bộ Ticket SLA đang hoạt động, kiểm tra ngưỡng, phân giải người nhận ADM và chỉ tạo thông báo chưa tồn tại.",
        }),
      ariaLabel: showNotificationLog ? "Quay lại danh sách cảnh báo" : "Đánh giá hàng đợi thông báo SLA",
    },
  ], [command, isImportingWarnings, isRunningCommand, openCreate, showNotificationLog, vm.canManageNotifications]);
  useRegisterMobileActions("sla-warnings", mobileActions);
  const filteredWarnings = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.warnings.filter((warning) => {
      const policy = vm.policies.find((item) => item.id === warning.slaDefinitionId);
      const matchesStatus = selectedStatus === "all" || (selectedStatus === "active" ? warning.isActive : !warning.isActive);
      const haystack = [
        policy?.code,
        warning.milestone,
        warning.action,
        warning.recipientPermissionSets.map((item) => `${item.code} ${item.title}`).join(" "),
        warning.notificationChannels.join(" "),
      ].join(" ").toLowerCase();
      return matchesStatus && (!query || haystack.indexOf(query) >= 0);
    });
  }, [searchText, selectedStatus, vm.policies, vm.warnings]);
  const filteredLogs = React.useMemo(() => {
    const query = logSearchText.trim().toLowerCase();
    return vm.notificationLogs.filter((log) => {
      const matchesStatus = selectedLogStatus === "all" || log.status === selectedLogStatus;
      const haystack = [
        log.ticketCode,
        log.action,
        log.target,
        log.channel,
        log.idempotencyKey,
        log.recipients.join(" "),
      ].join(" ").toLowerCase();
      return matchesStatus && (!query || haystack.indexOf(query) >= 0);
    });
  }, [logSearchText, selectedLogStatus, vm.notificationLogs]);
  const logStatuses = React.useMemo(
    () => Array.from(new Set(vm.notificationLogs.map((log) => log.status))).sort(),
    [vm.notificationLogs],
  );
  const warningPagination = usePagination(filteredWarnings, 10, [
    searchText,
    selectedStatus,
  ]);
  const logPagination = usePagination(filteredLogs, 10, [
    logSearchText,
    selectedLogStatus,
  ]);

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
      title: "Mốc SLA",
      width: "140px",
      render: (warning) => slaWarningMilestoneLabel(warning.milestone),
    },
    {
      id: "threshold",
      title: "Ngưỡng cảnh báo",
      width: "110px",
      render: (warning) => formatSlaThreshold(warning.thresholdMinutes),
    },
    {
      id: "action",
      title: "Hành động",
      width: "130px",
      render: (warning) => slaWarningActionLabel(warning.action),
    },
    {
      id: "recipients",
      title: "Người tiếp nhận",
      width: "220px",
      wrapText: true,
      render: (warning) => warning.recipientPermissionSets.length
        ? warning.recipientPermissionSets.map((item) => item.title || item.code).join(", ")
        : "Chưa cấu hình",
    },
    {
      id: "channels",
      title: "Kênh gửi",
      width: "140px",
      wrapText: true,
      render: (warning) => warning.notificationChannels
        .map((channel) => slaNotificationChannelLabel(channel))
        .join(", ") || "Chưa cấu hình",
    },
    {
      id: "status",
      title: "Trạng thái chính sách",
      width: "100px",
      render: (warning) => {
        const status = warning.isActive ? "Active" : "Inactive";
        return (
          <span className={styles.statusBadge} data-status={status}>
            {slaCatalogStatusLabel(status)}
          </span>
        );
      },
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (warning) => vm.canManageNotifications ? (
        <SlaOverflowActions
          ariaLabel="Thao tác với chính sách cảnh báo"
          actions={[{
            key: "edit",
            text: "Chỉnh sửa",
            iconName: "Edit",
            onClick: () => { setSeed(warning); setFormOpen(true); },
          }]}
        />
      ) : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
    },
  ], [vm.canManageNotifications, vm.policies]);

  const visibleWarningColumns = React.useMemo(
    () => isCompactViewport
      ? warningColumns.filter((column) => ["sla", "milestone", "threshold", "status", "actions"].includes(column.id || ""))
      : warningColumns,
    [warningColumns, isCompactViewport],
  );

  const logColumns = React.useMemo<
    Column<ISlaNotificationOutboxRecord>[]
  >(() => [
    {
      id: "ticket",
      title: "Phiếu yêu cầu",
      width: "180px",
      render: (log) => <strong>{log.ticketCode}</strong>,
    },
    {
      id: "action",
      title: "Hành động",
      width: "150px",
      render: (log) => slaWarningActionLabel(log.action),
    },
    {
      id: "target",
      title: "Mốc SLA",
      width: "140px",
      render: (log) => slaWarningMilestoneLabel(log.target),
    },
    {
      id: "channel",
      title: "Kênh gửi",
      width: "120px",
      render: (log) => slaNotificationChannelLabel(log.channel),
    },
    {
      id: "key",
      title: "Khóa chống trùng",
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
      title: "Người nhận",
      width: "200px",
      wrapText: true,
      render: (log) => log.recipients.join(", "),
    },
    {
      id: "status",
      title: "Trạng thái gửi",
      width: "130px",
      render: (log) => (
        <div className={styles.cellStack}>
          <span className={styles.deliveryStatus}>{slaNotificationStatusLabel(log.status)}</span>
          {log.lastError && <small>{log.lastError}</small>}
        </div>
      ),
    },
    {
      id: "retry",
      title: "Số lần thử lại",
      width: "80px",
      render: (log) => `${log.retryCount}/${log.maxRetries}`,
    },
    {
      id: "next",
      title: "Lần gửi tiếp theo",
      width: "170px",
      render: (log) => log.nextAttemptAt?.toLocaleString() || "—",
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (log) => {
        if (!vm.canManageNotifications) return <span title="Bạn chỉ có quyền xem">Chỉ xem</span>;
        const actions = [] as React.ComponentProps<typeof SlaOverflowActions>["actions"];
        if (log.status === "Pending" || log.status === "Failed") {
          actions.push({
            key: "sent", text: "Đánh dấu đã gửi", iconName: "CheckMark", disabled: isRunningCommand,
            onClick: () => setCommand({ kind: "sent", key: log.idempotencyKey, title: "Đánh dấu đã gửi?", message: `Thông báo của ${log.ticketCode} sẽ chuyển sang trạng thái đã gửi.` }),
          }, {
            key: "fail", text: "Đánh dấu thất bại", iconName: "ErrorBadge", disabled: isRunningCommand,
            onClick: () => setCommand({ kind: "fail", key: log.idempotencyKey, title: "Đánh dấu gửi thất bại?", message: `Thông báo của ${log.ticketCode} sẽ được ghi nhận gửi thất bại.` }),
          });
        }
        if (log.status === "DeadLetter") actions.push({
          key: "replay", text: "Đưa lại vào hàng đợi", iconName: "Refresh", disabled: isRunningCommand,
          onClick: () => setCommand({ kind: "replay", key: log.idempotencyKey, title: "Đưa lại vào hàng đợi?", message: `Thông báo của ${log.ticketCode} sẽ được đưa lại vào hàng đợi.` }),
        });
        return <SlaOverflowActions ariaLabel={`Thao tác với ${log.ticketCode}`} actions={actions} />;
      },
    },
  ], [isRunningCommand, vm.canManageNotifications]);

  const visibleLogColumns = React.useMemo(
    () => isCompactViewport
      ? logColumns.filter((column) => ["ticket", "action", "status", "actions"].includes(column.id || ""))
      : logColumns,
    [logColumns, isCompactViewport],
  );

  const runCommand = async (): Promise<void> => {
    if (!command) return;
    setIsRunningCommand(true);
    try {
      if (command.kind === "evaluate") {
        const result = await vm.evaluateNotifications();
        if (!result) {
          toast.error(vm.error || "Không thể đánh giá hàng đợi thông báo SLA.");
          return;
        }
        const message = `Đã quét ${result.totalTickets} Ticket SLA: ` +
          `${result.evaluatedTickets} được đánh giá, ` +
          `${result.createdNotifications} thông báo mới, ` +
          `${result.existingNotifications} thông báo đã tồn tại.`;
        if (result.failedTickets || result.issueCount) toast.warning(
          `${message} Có ${result.failedTickets} Ticket lỗi và ${result.issueCount} cảnh báo thiếu dữ liệu.`,
        );
        else toast.success(message);
        setShowNotificationLog(true);
        setCommand(undefined);
        return;
      }
      const success = command.kind === "sent"
        ? await vm.markNotificationSent(command.key)
        : command.kind === "fail"
          ? await vm.failNotification(command.key)
          : await vm.replayNotification(command.key);
      if (success) {
        toast.success(command.kind === "sent"
          ? "Đã đánh dấu thông báo là đã gửi."
          : command.kind === "fail"
            ? "Đã đánh dấu thông báo gửi thất bại."
            : "Đã đưa thông báo bị ngừng xử lý vào hàng đợi lại.");
        setCommand(undefined);
      } else {
        toast.error(vm.error || "Không thể thực hiện thao tác thông báo đã chọn.");
      }
    } finally {
      setIsRunningCommand(false);
    }
  };

  return (
    <>
      <SlaMetricStrip metrics={showNotificationLog ? [
        {
          label: "Đang chờ gửi",
          value: vm.notificationLogs.filter((item) => item.status === "Pending").length,
        },
        {
          label: "Đã gửi",
          value: vm.notificationLogs.filter((item) => item.status === "Sent").length,
          tone: "success",
        },
        {
          label: "Gửi thất bại",
          value: vm.notificationLogs.filter((item) => item.status === "Failed").length,
          tone: "warning",
        },
        {
          label: "Ngừng xử lý",
          value: vm.notificationLogs.filter((item) => item.status === "DeadLetter").length,
          tone: "danger",
        },
      ] : [
        { label: "T\u1ed5ng c\u1ea3nh b\u00e1o", value: vm.warnings.length },
        {
          label: "\u0110ang ho\u1ea1t \u0111\u1ed9ng",
          value: vm.warnings.filter((item) => item.isActive).length,
          tone: "success",
        },
        {
          label: "Quy t\u1eafc chuy\u1ec3n c\u1ea5p",
          value: vm.warnings.filter((item) => item.action !== "Warn").length,
        },
        {
          label: "Th\u00f4ng b\u00e1o c\u1ea7n x\u1eed l\u00fd",
          value: vm.notificationLogs.filter((item) =>
            item.status === "Failed" || item.status === "DeadLetter").length,
          tone: "warning",
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.catalogFilters}>
          {showNotificationLog ? (
            <>
              <select aria-label="Lọc trạng thái thông báo" value={selectedLogStatus} onChange={(event) => setSelectedLogStatus(event.target.value)}>
                <option value="all">Tất cả trạng thái</option>
                {logStatuses.map((status) => <option key={status} value={status}>{slaNotificationStatusLabel(status)}</option>)}
              </select>
            </>
          ) : (
            <>
              <select aria-label="Lọc trạng thái cảnh báo" value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value)}>
                <option value="all">Tất cả trạng thái</option>
                <option value="active">Đang hoạt động</option>
                <option value="inactive">Ngừng hoạt động</option>
              </select>
            </>
          )}
        </div>
        <div className={styles.catalogActions}>
          {showNotificationLog ? (
            <input className={styles.catalogSearch} aria-label="Tìm kiếm nhật ký thông báo" placeholder="Tìm phiếu yêu cầu, hành động, người nhận..." type="search" value={logSearchText} onChange={(event) => setLogSearchText(event.target.value)} />
          ) : (
            <input className={styles.catalogSearch} aria-label="Tìm kiếm chính sách cảnh báo" placeholder="Tìm kiếm cảnh báo..." type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          )}
          {!isMobile && !showNotificationLog && vm.canManageNotifications && (
            <ActionButton
              iconName="Add"
              label="Tạo cảnh báo"
              onClick={openCreate}
              variant="full"
            />
          )}
          {!isMobile && !showNotificationLog && vm.canManageNotifications && (
            <>
              <input
                ref={warningImportInputRef}
                accept=".xlsx"
                aria-label="Chọn file Excel chính sách cảnh báo SLA"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  setIsImportingWarnings(true);
                  void vm.importWarnings(file).then((result) => {
                    toast.success(`Đã nhập ${result.imported.length} chính sách cảnh báo; bỏ qua ${result.skipped.length}, lỗi ${result.invalid.length}.`);
                  }).catch((error) => {
                    toast.error(error instanceof Error ? error.message : "Không thể nhập chính sách cảnh báo từ Excel.");
                  }).finally(() => setIsImportingWarnings(false));
                }}
                style={{ display: "none" }}
                type="file"
              />
              <ActionButton
                iconName="Upload"
                label="Nhập cảnh báo Excel"
                loading={isImportingWarnings}
                onClick={() => warningImportInputRef.current?.click()}
                variant="ghost"
              />
            </>
          )}
          {!isMobile && vm.canManageNotifications && (
            <ActionButton
              iconName={showNotificationLog ? "Back" : "Processing"}
              label={showNotificationLog ? "Quay lại" : "Đánh giá hàng đợi"}
              loading={isRunningCommand && command?.kind === "evaluate"}
              onClick={() => showNotificationLog
                ? setShowNotificationLog(false)
                : setCommand({
                  kind: "evaluate",
                  title: "Đánh giá hàng đợi thông báo?",
                  message: "Hệ thống sẽ quét toàn bộ Ticket SLA đang hoạt động, kiểm tra ngưỡng, phân giải người nhận ADM và chỉ tạo thông báo chưa tồn tại.",
                })}
              variant="full"
            />
          )}
        </div>
      </div>

      {showNotificationLog ? (
        <>
          <h3 className={styles.subsectionTitle}>Nhật ký gửi thông báo</h3>
          {vm.notificationEvaluationSummary && (
            <div className={styles.queueEvaluationSummary} role="status" aria-live="polite">
              <strong>Kết quả lần đánh giá gần nhất</strong>
              <span>{vm.notificationEvaluationSummary.evaluatedTickets}/{vm.notificationEvaluationSummary.totalTickets} Ticket đã đánh giá</span>
              <span>{vm.notificationEvaluationSummary.createdNotifications} thông báo mới</span>
              <span>{vm.notificationEvaluationSummary.existingNotifications} thông báo đã tồn tại</span>
              <span>{vm.notificationEvaluationSummary.skippedTickets} Ticket bỏ qua</span>
              {(vm.notificationEvaluationSummary.failedTickets > 0 || vm.notificationEvaluationSummary.issueCount > 0) && (
                <span>{vm.notificationEvaluationSummary.failedTickets} Ticket lỗi · {vm.notificationEvaluationSummary.issueCount} cảnh báo thiếu dữ liệu</span>
              )}
            </div>
          )}
          {!isCompactViewport && <div className={styles.slaDesktopTable}>
            <DataTable
              columns={visibleLogColumns}
              emptyDescription="Đánh giá hàng đợi để tạo các thông báo dự kiến."
              emptyTitle="Chưa có thông báo dự kiến"
              items={logPagination.paginatedItems}
            />
          </div>}
          {isCompactViewport && <SlaMobileCardList
            cards={logPagination.paginatedItems.map((log) => {
              const actions = [] as React.ComponentProps<typeof SlaOverflowActions>["actions"];
              if (vm.canManageNotifications && (log.status === "Pending" || log.status === "Failed")) {
                actions.push({ key: "sent", text: "Đánh dấu đã gửi", iconName: "CheckMark", disabled: isRunningCommand, onClick: () => setCommand({ kind: "sent", key: log.idempotencyKey, title: "Đánh dấu đã gửi?", message: `Thông báo của ${log.ticketCode} sẽ chuyển sang trạng thái đã gửi.` }) });
                actions.push({ key: "fail", text: "Đánh dấu thất bại", iconName: "ErrorBadge", disabled: isRunningCommand, onClick: () => setCommand({ kind: "fail", key: log.idempotencyKey, title: "Đánh dấu gửi thất bại?", message: `Thông báo của ${log.ticketCode} sẽ được ghi nhận gửi thất bại.` }) });
              }
              if (vm.canManageNotifications && log.status === "DeadLetter") {
                actions.push({ key: "replay", text: "Đưa lại vào hàng đợi", iconName: "Refresh", disabled: isRunningCommand, onClick: () => setCommand({ kind: "replay", key: log.idempotencyKey, title: "Đưa lại vào hàng đợi?", message: `Thông báo của ${log.ticketCode} sẽ được đưa lại vào hàng đợi.` }) });
              }
              return {
                key: log.idempotencyKey,
                title: log.ticketCode,
                subtitle: slaWarningActionLabel(log.action),
                status: <span className={styles.deliveryStatus}>{slaNotificationStatusLabel(log.status)}</span>,
                actions: vm.canManageNotifications ? <SlaOverflowActions ariaLabel={`Thao tác với ${log.ticketCode}`} actions={actions} /> : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
                fields: [
                  { label: "Mốc SLA", value: slaWarningMilestoneLabel(log.target) },
                  { label: "Kênh gửi", value: slaNotificationChannelLabel(log.channel) },
                  { label: "Người nhận", value: log.recipients.join(", ") },
                  { label: "Số lần thử lại", value: `${log.retryCount}/${log.maxRetries}` },
                  { label: "Lần gửi tiếp theo", value: log.nextAttemptAt?.toLocaleString() || "—" },
                  { label: "Lỗi gần nhất", value: log.lastError || "—" },
                ],
                item: log,
              };
            })}
          />}
        </>
      ) : (
        <>
          {!isCompactViewport && <div className={styles.slaDesktopTable}>
            <DataTable
              columns={visibleWarningColumns}
              emptyDescription="Tạo quy tắc cảnh báo hoặc chuyển cấp cho SLA đã phát hành."
              emptyTitle="Chưa có chính sách cảnh báo"
              items={warningPagination.paginatedItems}
            />
          </div>}
          {isCompactViewport && <SlaMobileCardList
            cards={warningPagination.paginatedItems.map((warning) => {
            const status = warning.isActive ? "Active" : "Inactive";
            return {
              key: String(warning.id),
              title: vm.policies.find((item) => item.id === warning.slaDefinitionId)?.code || String(warning.slaDefinitionId),
              subtitle: slaWarningMilestoneLabel(warning.milestone),
              status: <span className={styles.statusBadge} data-status={status}>{slaCatalogStatusLabel(status)}</span>,
              actions: vm.canManageNotifications ? <SlaOverflowActions ariaLabel="Thao tác với chính sách cảnh báo" actions={[{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => { setSeed(warning); setFormOpen(true); } }]} /> : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
              fields: [
                { label: "Ngưỡng cảnh báo", value: formatSlaThreshold(warning.thresholdMinutes) },
                { label: "Hành động", value: slaWarningActionLabel(warning.action) },
                { label: "Người tiếp nhận", value: warning.recipientPermissionSets.length ? warning.recipientPermissionSets.map((item) => item.title || item.code).join(", ") : "Chưa cấu hình" },
                { label: "Kênh gửi", value: warning.notificationChannels.map((channel) => slaNotificationChannelLabel(channel)).join(", ") || "Chưa cấu hình" },
              ],
              item: warning,
            };
            })}
          />}
        </>
      )}
      {!showNotificationLog && (
        <PaginationControls
          currentPage={warningPagination.currentPage}
          onPageChange={warningPagination.setCurrentPage}
          onPageSizeChange={warningPagination.setPageSize}
          pageSize={warningPagination.pageSize}
          pageSizeOptions={[10, 20, 50]}
          totalItems={filteredWarnings.length}
          totalPages={warningPagination.totalPages}
          unit="chính sách cảnh báo"
        />
      )}
      {showNotificationLog && (
        <PaginationControls
          currentPage={logPagination.currentPage}
          onPageChange={logPagination.setCurrentPage}
          onPageSizeChange={logPagination.setPageSize}
          pageSize={logPagination.pageSize}
          pageSizeOptions={[10, 20, 50]}
          totalItems={filteredLogs.length}
          totalPages={logPagination.totalPages}
          unit="thông báo"
        />
      )}

      <SlaWarningFlow
        onCancel={() => setFormOpen(false)}
        onSave={async (warning) => {
          const saved = await vm.saveWarning(warning);
          if (saved) toast.success(seed
            ? "Cập nhật chính sách cảnh báo thành công."
            : "Tạo chính sách cảnh báo thành công.");
          else toast.error(vm.error || "Không thể lưu chính sách cảnh báo. Kiểm tra SLA đã phát hành và ngưỡng cảnh báo.");
          return saved;
        }}
        open={formOpen}
        policies={vm.policies}
        permissionSets={vm.recipientPermissionSets}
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
