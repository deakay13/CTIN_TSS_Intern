import * as React from "react";
import { Icon } from "@fluentui/react";

import { useIsMobile } from "@core/hooks";
import { ActionButton } from "@core/ui/buttons";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { InlineAlert } from "@core/ui/InlineAlert";
import { Modal } from "@core/ui/Modal";
import DataTable, { type Column } from "@core/ui/table/DataTable";

import type {
  ISlaNotificationPreview,
  ISlaNotificationPreviewItem,
  ISlaRecipientIdentity,
  SlaNotificationPreviewItemStatus,
} from "../../models/ISlaNotification";
import {
  slaNotificationChannelLabel,
  slaStateLabel,
  slaWarningActionLabel,
  slaWarningMilestoneLabel,
  slaWarningRecipientTargetLabel,
} from "../SlaUiLabels";
import { SlaMobileCardList, SlaStatusDotBadge, type SlaStatusDotTone } from "../layout/SlaMobileCardList";
import { SlaRecipientIdentityList } from "../layout/SlaRecipientIdentityList";
import styles from "../../styles/SlaManagementPage.module.scss";

const previewStatusLabel = (status: SlaNotificationPreviewItemStatus): string => ({
  New: "Sẽ tạo và gửi",
  Existing: "Đã có trong hàng đợi",
  Blocked: "Chưa thể gửi",
}[status]);

const previewStatusTone = (status: SlaNotificationPreviewItemStatus): SlaStatusDotTone =>
  status === "Blocked" ? "danger" : status === "Existing" ? "success" : "neutral";

const milestoneLabel = (item: ISlaNotificationPreviewItem): string =>
  item.target || item.milestone
    ? slaWarningMilestoneLabel(item.target || item.milestone || "")
    : "—";

const actionLabel = (item: ISlaNotificationPreviewItem): string =>
  item.action ? slaWarningActionLabel(item.action) : "—";

const recipientTargetLabel = (item: ISlaNotificationPreviewItem): string =>
  item.recipientTargets.length
    ? item.recipientTargets.map(slaWarningRecipientTargetLabel).join(", ")
    : "—";

const issueLabel = (item: ISlaNotificationPreviewItem): string | undefined => {
  switch (item.issueCode) {
    case "MISSING_TARGET":
      return "Mốc SLA chưa được cấu hình.";
    case "MISSING_RECIPIENT":
      return "Chưa có người nhận hợp lệ.";
    default:
      return undefined;
  }
};

const uniqueRecipientCount = (items: readonly ISlaNotificationPreviewItem[]): number => {
  const recipients = new Set<string>();
  items.forEach((item) => item.recipients.forEach((email) => recipients.add(email.toLowerCase())));
  return recipients.size;
};

const uniqueTicketCount = (items: readonly ISlaNotificationPreviewItem[]): number =>
  new Set(items.map((item) => item.ticketId)).size;

const recipientIdentitiesForDisplay = (item: ISlaNotificationPreviewItem): readonly ISlaRecipientIdentity[] => {
  const identities = item.recipientIdentities || [];
  return identities.length ? identities : item.recipients.map((email) => ({ email }));
};

export interface ISlaNotificationPreviewModalProps {
  isOpen: boolean;
  preview?: ISlaNotificationPreview;
  isLoading: boolean;
  isSending: boolean;
  error?: string;
  onClose: () => void;
  onRetry: () => void | Promise<void>;
  onConfirm: (selectedKeys: string[]) => void | Promise<void>;
}

export const SlaNotificationPreviewModal: React.FC<ISlaNotificationPreviewModalProps> = ({
  isOpen,
  preview,
  isLoading,
  isSending,
  error,
  onClose,
  onRetry,
  onConfirm,
}) => {
  const isCompactViewport = useIsMobile(1024);
  const sendableItems = preview?.items.filter((item) => item.status !== "Blocked") || [];
  const blockedCount = preview?.items.filter((item) => item.status === "Blocked").length || 0;
  const ticketCount = preview ? uniqueTicketCount(preview.items) : 0;

  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(new Set());

  React.useEffect(() => {
    setSelectedKeys(new Set(sendableItems.map((item) => item.idempotencyKey)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  const selectedItems = sendableItems.filter((item) => selectedKeys.has(item.idempotencyKey));
  const recipientCount = uniqueRecipientCount(selectedItems);
  const allSelected = sendableItems.length > 0 && selectedItems.length === sendableItems.length;
  const someSelected = selectedItems.length > 0 && !allSelected;

  const toggleAll = React.useCallback((checked?: boolean): void => {
    setSelectedKeys(checked ? new Set(sendableItems.map((item) => item.idempotencyKey)) : new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendableItems]);

  const toggleOne = React.useCallback((key: string, checked?: boolean): void => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  const columns = React.useMemo<Column<ISlaNotificationPreviewItem>[]>(() => [
    {
      id: "select",
      title: (
        <CustomCheckbox
          ariaLabel="Chọn tất cả"
          checked={allSelected}
          indeterminate={someSelected}
          onChange={(_e, checked) => toggleAll(checked)}
        />
      ),
      width: "44px",
      align: "center",
      pinnable: false,
      render: (item) => (
        <CustomCheckbox
          ariaLabel={`Chọn ${item.ticketCode}`}
          checked={selectedKeys.has(item.idempotencyKey)}
          disabled={item.status === "Blocked"}
          onChange={(_e, checked) => toggleOne(item.idempotencyKey, checked)}
        />
      ),
    },
    {
      id: "ticket",
      title: "Ticket đang cảnh báo",
      width: "190px",
      render: (item) => (
        <div className={styles.cellStack}>
          <strong>{item.ticketCode}</strong>
        </div>
      ),
    },
    {
      id: "sla",
      title: "Mốc / hành động",
      width: "190px",
      render: (item) => (
        <div className={styles.cellStack}>
          <strong>{milestoneLabel(item)}</strong>
          <small>{actionLabel(item)}</small>
        </div>
      ),
    },
    {
      id: "assignee",
      title: "Người đang đảm nhận",
      width: "235px",
      wrapText: true,
      render: (item) => <SlaRecipientIdentityList emptyLabel="Chưa phân công" identities={item.assignees} />,
    },
    {
      id: "recipients",
      title: "Người sẽ nhận",
      width: "290px",
      wrapText: true,
      render: (item) => (
        <div className={styles.cellStack}>
          <SlaRecipientIdentityList
            emptyLabel="Chưa có người nhận hợp lệ"
            identities={recipientIdentitiesForDisplay(item)}
          />
          <small>{recipientTargetLabel(item)}</small>
        </div>
      ),
    },
    {
      id: "state",
      title: "Trạng thái SLA",
      width: "135px",
      render: (item) => (
        <span className={styles.statusPill} data-status={item.state}>
          {slaStateLabel(item.state)}
        </span>
      ),
    },
    {
      id: "status",
      title: "Tình trạng gửi",
      width: "170px",
      render: (item) => {
        const issue = issueLabel(item);
        return (
          <div className={styles.cellStack}>
            <span className={styles.statusPill} data-status={previewStatusTone(item.status)}>
              {previewStatusLabel(item.status)}
            </span>
            {issue && <small>{issue}</small>}
            {item.channel && <small>{slaNotificationChannelLabel(item.channel)}</small>}
          </div>
        );
      },
    },
  ], [allSelected, selectedKeys, someSelected, toggleAll, toggleOne]);

  const cards = React.useMemo(() => (preview?.items || []).map((item) => ({
    key: item.idempotencyKey,
    title: item.ticketCode,
    status: (
      <SlaStatusDotBadge
        label={previewStatusLabel(item.status)}
        tone={previewStatusTone(item.status)}
      />
    ),
    actions: (
      <CustomCheckbox
        ariaLabel={`Chọn ${item.ticketCode}`}
        checked={selectedKeys.has(item.idempotencyKey)}
        disabled={item.status === "Blocked"}
        onChange={(_e, checked) => toggleOne(item.idempotencyKey, checked)}
      />
    ),
    fields: [
      { label: "Trạng thái SLA", value: slaStateLabel(item.state) },
      { label: "Mốc / hành động", value: `${milestoneLabel(item)} · ${actionLabel(item)}` },
      { label: "Người đang đảm nhận", value: <SlaRecipientIdentityList emptyLabel="Chưa phân công" identities={item.assignees} /> },
      { label: "Người sẽ nhận", value: <SlaRecipientIdentityList emptyLabel="Chưa có người nhận hợp lệ" identities={recipientIdentitiesForDisplay(item)} /> },
      { label: "Nhóm người nhận", value: recipientTargetLabel(item) },
      { label: "Kênh gửi", value: item.channel ? slaNotificationChannelLabel(item.channel) : "—" },
      ...(issueLabel(item) ? [{ label: "Lý do chưa gửi", value: issueLabel(item) }] : []),
    ],
    item,
  })), [preview, selectedKeys, toggleOne]);

  return (
    <Modal
      closeOnEscape={!isSending}
      closeOnOverlayClick={false}
      footer={(
        <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", width: "100%" }}>
          <ActionButton
            disabled={isSending}
            iconName="Cancel"
            label="Hủy"
            onClick={onClose}
            variant="ghost"
          />
          <ActionButton
            disabled={isLoading || !!error || !selectedItems.length || isSending}
            iconName="Send"
            label={selectedItems.length ? `Xác nhận gửi (${selectedItems.length})` : "Chưa chọn dòng nào để gửi"}
            loading={isSending}
            onClick={() => onConfirm(Array.from(selectedKeys))}
            variant="full"
          />
        </div>
      )}
      headerIcon="Processing"
      isOpen={isOpen}
      onClose={onClose}
      size={isCompactViewport ? "fullscreen" : "xlarge"}
      title="Kiểm tra cảnh báo SLA trước khi gửi"
    >
      {isLoading && (
        <div aria-live="polite" role="status" style={{ padding: "40px 16px", textAlign: "center", color: "#0f6cbd" }}>
          <Icon iconName="Spinner" style={{ fontSize: 22, marginRight: "8px" }} />
          Đang quét Ticket SLA và xác định người nhận...
        </div>
      )}

      {!isLoading && error && (
        <div>
          <InlineAlert message={error} type="error" />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "12px" }}>
            <ActionButton iconName="Refresh" label="Thử lại" onClick={onRetry} variant="full" />
          </div>
        </div>
      )}

      {!isLoading && !error && preview && (
        <>
          <div
            aria-live="polite"
            role="status"
            style={{ background: "#f5f9fc", border: "1px solid #cfe0ee", borderRadius: "8px", color: "#334e68", display: "flex", flexWrap: "wrap", gap: "8px 20px", marginBottom: "12px", padding: "12px 14px" }}
          >
            <strong>Ảnh chụp lúc {preview.asOf.toLocaleString()}</strong>
            <span>{ticketCount} Ticket đang có cảnh báo</span>
            <span>{selectedItems.length}/{sendableItems.length} dòng được chọn để gửi</span>
            <span>{recipientCount} người nhận duy nhất</span>
            <span>Hệ thống sẽ kiểm tra lại ngay trước khi gửi</span>
          </div>

          {preview.failedTickets > 0 && (
            <InlineAlert
              message={`${preview.failedTickets} Ticket không thể đánh giá; vui lòng kiểm tra dữ liệu SLA trước khi gửi.`}
              type="warning"
            />
          )}
          {blockedCount > 0 && (
            <div style={{ marginTop: preview.failedTickets > 0 ? "8px" : undefined }}>
              <InlineAlert
                message={`${blockedCount} dòng cảnh báo chưa thể gửi vì thiếu dữ liệu nhận hoặc cấu hình SLA. Các dòng này sẽ không được gửi.`}
                type="warning"
              />
            </div>
          )}

          {!preview.items.length ? (
            <div style={{ color: "#526779", padding: "40px 16px", textAlign: "center" }}>
              Không có Ticket nào đang chạm ngưỡng cảnh báo trong phạm vi của bạn.
            </div>
          ) : isCompactViewport ? (
            <SlaMobileCardList cards={cards} />
          ) : (
            <div className={styles.slaDesktopTable}>
              <DataTable
                columns={columns}
                emptyDescription="Không có dòng cảnh báo phù hợp."
                emptyTitle="Chưa có cảnh báo"
                items={preview.items.slice()}
                scrollMode="page"
              />
            </div>
          )}
        </>
      )}
    </Modal>
  );
};

export default SlaNotificationPreviewModal;
