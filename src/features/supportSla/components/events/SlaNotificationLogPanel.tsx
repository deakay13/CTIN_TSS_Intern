import * as React from "react";

import { useIsMobile } from "@core/hooks";
import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { useToast } from "@core/ui/Toast";

import type {
  ISlaNotificationOutboxRecord,
  ISlaRecipientIdentity,
} from "../../models/ISlaNotification";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import {
  slaNotificationChannelLabel,
  slaNotificationStatusLabel,
  slaWarningActionLabel,
  slaWarningMilestoneLabel,
} from "../SlaUiLabels";
import { SlaMobileCardList, SlaStatusDotBadge, type SlaStatusDotTone } from "../layout/SlaMobileCardList";
import { SlaRecipientIdentityList } from "../layout/SlaRecipientIdentityList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

const getDeliveryStatusTone = (status: string): SlaStatusDotTone => {
  if (status === "Sent") return "success";
  if (status === "DeadLetter") return "danger";
  if (status === "Retrying") return "warning";
  return "neutral";
};

const recipientIdentitiesForLog = (
  log: ISlaNotificationOutboxRecord,
  identitiesByEmail: Readonly<Record<string, ISlaRecipientIdentity>>,
): readonly ISlaRecipientIdentity[] => log.recipients
  .map((email) => {
    const normalizedEmail = email.trim().toLowerCase();
    return identitiesByEmail[normalizedEmail] || { email: normalizedEmail };
  })
  .filter((identity) => Boolean(identity.email));

interface IReplayCommand {
  key: string;
  title: string;
  message: string;
}

export const SlaNotificationLogPanel: React.FC<{
  onBack: () => void;
  vm: SlaAdministrationVM;
}> = ({ onBack, vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const toast = useToast();
  const [searchText, setSearchText] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [command, setCommand] = React.useState<IReplayCommand>();
  const [isReplaying, setIsReplaying] = React.useState(false);

  const filteredLogs = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.notificationLogs.filter((log) => {
      const matchesStatus = selectedStatus === "all" || log.status === selectedStatus;
      const haystack = [
        log.ticketCode,
        log.action,
        log.target,
        log.channel,
        log.idempotencyKey,
        log.recipients.join(" "),
        log.recipients
          .map((email) => vm.notificationRecipientIdentities[email.trim().toLowerCase()]?.displayName || "")
          .join(" "),
      ].join(" ").toLowerCase();
      return matchesStatus && (!query || haystack.indexOf(query) >= 0);
    });
  }, [searchText, selectedStatus, vm.notificationLogs, vm.notificationRecipientIdentities]);
  const statuses = React.useMemo(
    () => Array.from(new Set(vm.notificationLogs.map((log) => log.status))).sort(),
    [vm.notificationLogs],
  );
  const pagination = usePagination(filteredLogs, 10, [searchText, selectedStatus]);

  const openReplayConfirmation = (log: ISlaNotificationOutboxRecord): void => {
    setCommand({
      key: log.idempotencyKey,
      title: "Đưa lại vào hàng đợi?",
      message: `Thông báo của ${log.ticketCode} sẽ được đưa lại vào hàng đợi.`,
    });
  };

  const columns = React.useMemo<Column<ISlaNotificationOutboxRecord>[]>(() => [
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
      id: "recipients",
      title: "Người nhận",
      width: "200px",
      wrapText: true,
      render: (log) => (
        <SlaRecipientIdentityList
          emptyLabel="Chưa có người nhận"
          identities={recipientIdentitiesForLog(log, vm.notificationRecipientIdentities)}
        />
      ),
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
      id: "sentAt",
      title: "Đã gửi lúc",
      width: "170px",
      render: (log) => log.sentAt?.toLocaleString() || "—",
    },
    {
      id: "next",
      title: "Lần gửi tiếp theo",
      width: "170px",
      render: (log) => log.status === "Sent" || log.status === "DeadLetter"
        ? "—"
        : (log.nextAttemptAt?.toLocaleString() || "—"),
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
        if (log.status === "DeadLetter") actions.push({
          key: "replay",
          text: "Đưa lại vào hàng đợi",
          iconName: "Refresh",
          disabled: isReplaying,
          onClick: () => openReplayConfirmation(log),
        });
        return <SlaOverflowActions ariaLabel={`Thao tác với ${log.ticketCode}`} actions={actions} />;
      },
    },
  ], [isReplaying, vm.canManageNotifications, vm.notificationRecipientIdentities]);
  const visibleColumns = React.useMemo(
    () => isCompactViewport
      ? columns.filter((column) => ["ticket", "action", "status", "actions"].includes(column.id || ""))
      : columns,
    [columns, isCompactViewport],
  );

  const replayNotification = async (): Promise<void> => {
    if (!command) return;
    setIsReplaying(true);
    try {
      const success = await vm.replayNotification(command.key);
      if (success) {
        toast.success("Đã đưa thông báo bị ngừng xử lý vào hàng đợi lại.");
        setCommand(undefined);
      } else {
        toast.error(vm.error || "Không thể thực hiện thao tác thông báo đã chọn.");
      }
    } finally {
      setIsReplaying(false);
    }
  };

  return (
    <section aria-label="Nhật ký cảnh báo SLA">
      <div className={styles.sectionToolbar}>
        <div className={styles.catalogFilters}>
          <select
            aria-label="Lọc trạng thái thông báo"
            value={selectedStatus}
            onChange={(event) => setSelectedStatus(event.target.value)}
          >
            <option value="all">Tất cả trạng thái</option>
            {statuses.map((status) => (
              <option key={status} value={status}>{slaNotificationStatusLabel(status)}</option>
            ))}
          </select>
        </div>
        <div className={styles.catalogActions}>
          <input
            className={styles.catalogSearch}
            aria-label="Tìm kiếm nhật ký cảnh báo"
            placeholder="Tìm phiếu yêu cầu, hành động, người nhận..."
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
          {!isMobile && (
            <ActionButton
              iconName="ChevronLeft"
              label="Quay lại Sự kiện SLA"
              onClick={onBack}
              variant="full"
              className={styles.backNavButton}
            />
          )}
        </div>
      </div>

      <h3 className={styles.subsectionTitle}>Nhật ký cảnh báo</h3>
      {vm.notificationEvaluationSummary && (
        <div className={styles.queueEvaluationSummary} role="status" aria-live="polite">
          <strong>Kết quả lần đánh giá gần nhất</strong>
          <span>{vm.notificationEvaluationSummary.evaluatedTickets}/{vm.notificationEvaluationSummary.totalTickets} Ticket đã đánh giá</span>
          <span>{vm.notificationEvaluationSummary.createdNotifications} thông báo mới</span>
          <span>{vm.notificationEvaluationSummary.sentNotifications} thông báo đã gửi</span>
          <span>{vm.notificationEvaluationSummary.existingNotifications} thông báo đã tồn tại</span>
          <span>{vm.notificationEvaluationSummary.skippedTickets} Ticket bỏ qua</span>
          {(vm.notificationEvaluationSummary.failedTickets > 0 || vm.notificationEvaluationSummary.failedNotifications > 0 || vm.notificationEvaluationSummary.issueCount > 0) && (
            <span>{vm.notificationEvaluationSummary.failedTickets} Ticket lỗi · {vm.notificationEvaluationSummary.failedNotifications} thông báo gửi lỗi · {vm.notificationEvaluationSummary.issueCount} cảnh báo thiếu dữ liệu</span>
          )}
        </div>
      )}

      {!isCompactViewport && (
        <div className={styles.slaDesktopTable}>
          <DataTable
            columns={visibleColumns}
            emptyDescription="Quét để tạo các thông báo chờ gửi."
            emptyTitle="Chưa có thông báo dự kiến"
            items={pagination.paginatedItems}
          />
        </div>
      )}
      {isCompactViewport && (
        <SlaMobileCardList
          cards={pagination.paginatedItems.map((log) => {
            const canReplay = vm.canManageNotifications && log.status === "DeadLetter";
            return {
              key: log.idempotencyKey,
              title: log.ticketCode,
              subtitle: slaWarningActionLabel(log.action),
              status: (
                <SlaStatusDotBadge
                  label={slaNotificationStatusLabel(log.status)}
                  tone={getDeliveryStatusTone(log.status)}
                />
              ),
              footerActions: canReplay ? [
                {
                  key: "replay",
                  label: "Đưa lại vào hàng đợi",
                  iconName: "Refresh",
                  disabled: isReplaying,
                  onClick: () => openReplayConfirmation(log),
                  isPrimary: true,
                },
              ] : undefined,
              fields: [
                { label: "Mốc SLA", value: slaWarningMilestoneLabel(log.target) },
                { label: "Kênh gửi", value: slaNotificationChannelLabel(log.channel) },
                {
                  label: "Người nhận",
                  value: (
                    <SlaRecipientIdentityList
                      emptyLabel="Chưa có người nhận"
                      identities={recipientIdentitiesForLog(log, vm.notificationRecipientIdentities)}
                    />
                  ),
                },
                { label: "Số lần thử lại", value: `${log.retryCount}/${log.maxRetries}` },
                { label: "Đã gửi lúc", value: log.sentAt?.toLocaleString() || "—" },
                {
                  label: "Lần gửi tiếp theo",
                  value: log.status === "Sent" || log.status === "DeadLetter"
                    ? "—"
                    : (log.nextAttemptAt?.toLocaleString() || "—"),
                },
                { label: "Lỗi gần nhất", value: log.lastError || "—" },
              ],
              item: log,
            };
          })}
        />
      )}
      <PaginationControls
        currentPage={pagination.currentPage}
        onPageChange={pagination.setCurrentPage}
        onPageSizeChange={pagination.setPageSize}
        pageSize={pagination.pageSize}
        pageSizeOptions={[10, 20, 50]}
        hideInfo
        totalItems={filteredLogs.length}
        totalPages={pagination.totalPages}
        unit="thông báo"
      />

      <ConfirmDialog
        cancelDisabled={isReplaying}
        confirmDisabled={isReplaying}
        confirmLabel={isReplaying ? "Đang xử lý..." : "Xác nhận"}
        isConfirmLoading={isReplaying}
        open={!!command}
        subText={command?.message || ""}
        title={command?.title || "Xác nhận thao tác"}
        onCancel={() => setCommand(undefined)}
        onConfirm={() => { void replayNotification(); }}
      />
    </section>
  );
};

export default SlaNotificationLogPanel;
