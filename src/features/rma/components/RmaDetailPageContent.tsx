import * as React from "react";
import {
  DefaultButton,
  Icon,
  Link,
  MessageBar,
  MessageBarType,
  PrimaryButton,
} from "@fluentui/react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import type { IRmaRuntime } from "../contracts/IRmaRuntime";
import type { IRmaCase, IRmaEvent } from "../domain/RmaTypes";
import { useRmaDetailVM } from "../viewmodels/useRmaDetailVM";
import type { IRmaActionDescriptor } from "../viewmodels/useRmaDetailVM";
import { RmaActionDialogs } from "./RmaActionDialogs";
import { RmaStatusBar } from "./RmaStatusBar";
import styles from "../styles/Rma.module.scss";

export interface IRmaDetailPageContentProps {
  readonly rmaCaseId: number;
  readonly runtime: IRmaRuntime;
  readonly onBack: () => void;
  readonly onOpenTicket?: (ticketId: number) => void;
}

const Field: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) => (
  <div className={styles.field}>
    <span className={styles.fieldLabel}>{label}</span>
    <div className={styles.fieldValue}>{value || "—"}</div>
  </div>
);

const RMA_STATUS_LABELS: Readonly<Record<string, string>> = {
  Draft: "Đang tạo",
  SubmittedToVendor: "Đã gửi hãng",
  VendorProcessing: "Hãng đang xử lý",
  GoodDeviceReceived: "Đã nhận thiết bị tốt",
  InstalledAndVerified: "Đã lắp đặt/xác minh",
  DefectiveDeviceReceived: "Đã nhận thiết bị lỗi",
  Closed: "Hoàn tất",
  VendorRejected: "Hãng từ chối",
  Cancelled: "CTIN hủy",
};

const RMA_OUTCOME_LABELS: Readonly<Record<string, string>> = {
  Pending: "Chưa xác định",
  Repair: "Sửa chữa",
  Replacement: "Thay thế",
};

const RMA_EVENT_LABELS: Readonly<Record<string, string>> = {
  Created: "Đã tạo hồ sơ",
  SubmittedToVendor: "Đã gửi hãng",
  VendorProcessingStarted: "Hãng bắt đầu xử lý",
  GoodDeviceReceived: "Đã nhận thiết bị tốt",
  ReplacementFinalized: "Đã hoàn tất thay thế",
  InstallationVerified: "Đã lắp đặt và xác minh",
  DefectiveDeviceReceived: "Đã nhận thiết bị lỗi",
  DefectiveDeviceReturned: "Đã trả thiết bị lỗi",
  Closed: "Đã hoàn tất RMA",
  VendorRejected: "Hãng từ chối",
  Cancelled: "Đã hủy RMA",
  Reopened: "Đã mở lại RMA",
  Correction: "Đã hiệu chỉnh",
  OperationFailed: "Thao tác thất bại",
};

const rmaStatusLabel = (status?: string): string => status ? RMA_STATUS_LABELS[status] || status : "—";
const rmaOutcomeLabel = (outcome?: string): string => outcome ? RMA_OUTCOME_LABELS[outcome] || outcome : "—";

const TimelineItem: React.FC<{ event: IRmaEvent }> = ({ event }) => (
  <li className={styles.timelineItem}>
    <strong>{RMA_EVENT_LABELS[event.eventType] || event.eventType}</strong>
    <div className={styles.timelineMeta}>
      {new Date(event.occurredAt).toLocaleString("vi-VN")} · {event.actorDisplayNameSnapshot || event.actorEmailSnapshot}
    </div>
    {event.reason && <div>Lý do: {event.reason}</div>}
    {event.statusAfter && <div>Chuyển sang: {rmaStatusLabel(event.statusAfter)}</div>}
    {event.persistenceState !== "Completed" && <div>Trạng thái lưu: {event.persistenceState}</div>}
  </li>
);

const CommunicationCard: React.FC<{
  vm: ReturnType<typeof useRmaDetailVM>;
}> = ({ vm }) => (
  <section className={`${styles.surface} ${styles.fullWidth}`} aria-labelledby="rma-communication-title">
    <div className={styles.communicationHeader}>
      <h2 id="rma-communication-title" style={{ fontSize: 18, margin: 0 }}>Trao đổi với hãng</h2>
      {vm.communicationState === "unavailable" && <DefaultButton text="Thử lại" iconProps={{ iconName: "Refresh" }} onClick={() => void vm.retryCommunication()} />}
    </div>
    {vm.communicationState === "loading" && <PageState kind="loading" message="Đang tải trao đổi với hãng..." />}
    {vm.communicationState === "empty" && <PageState kind="empty" message="Chưa liên kết luồng trao đổi với hãng." />}
    {vm.communicationState === "forbidden" && <MessageBar messageBarType={MessageBarType.warning}>Bạn không có quyền xem trao đổi với hãng.</MessageBar>}
    {vm.communicationState === "unavailable" && <MessageBar messageBarType={MessageBarType.info}>Dịch vụ Trao đổi với hãng tạm thời không khả dụng. Hồ sơ RMA vẫn có thể xem và xử lý.</MessageBar>}
    {vm.communicationState === "available" && vm.communicationSummary && (
      <div className={styles.detailGrid} style={{ marginTop: 12 }}>
        <Field label="Trạng thái luồng" value={<span><Icon iconName="Mail" aria-hidden="true" /> {vm.communicationSummary.status}</span>} />
        <Field label="Phản hồi mới" value={vm.communicationSummary.hasNewInbound ? "Có phản hồi mới" : "Chưa có phản hồi mới"} />
        <Field label="Gửi gần nhất" value={vm.communicationSummary.lastOutboundAt?.slice(0, 16).replace("T", " ")} />
        <Field label="Nhận gần nhất" value={vm.communicationSummary.lastInboundAt?.slice(0, 16).replace("T", " ")} />
        <Field label="Mở trao đổi" value={<Link className={styles.wrapLink} href={vm.communicationSummary.openThreadUrl} target="_blank" rel="noopener noreferrer">Mở trong Ticket Communication</Link>} />
      </div>
    )}
  </section>
);

export const RmaDetailPageContent: React.FC<IRmaDetailPageContentProps> = ({ rmaCaseId, runtime, onBack, onOpenTicket }) => {
  const vm = useRmaDetailVM({
    rmaCaseId,
    actor: runtime.actor,
    caseService: runtime.caseService,
    tickets: runtime.tickets,
    events: runtime.events,
    attachments: runtime.attachments,
    authorization: runtime.authorization,
    communication: runtime.communication,
    workflow: runtime.workflowService,
    replacement: runtime.replacementCoordinator,
    getOperationWarnings: runtime.getOperationWarnings,
  });
  const [selectedAction, setSelectedAction] = React.useState<IRmaActionDescriptor>();

  if (vm.state === "loading" && !vm.rmaCase) return <PageState kind="loading" message="Đang tải hồ sơ RMA..." />;
  if (vm.state === "error" && !vm.rmaCase) return <PageState kind="error" message={vm.error || "Không thể tải hồ sơ RMA."} action={{ label: "Thử lại", onClick: () => void vm.reload() }} />;
  if (!vm.rmaCase) return <PageState kind="empty" message="Không tìm thấy hồ sơ RMA." />;
  const item: IRmaCase = vm.rmaCase;

  return (
    <PageLayout
      title={item.code}
      description={`RMA của Ticket ${item.ticketCode || `#${item.ticketId}`}`}
      actions={<DefaultButton text="Quay lại danh sách" iconProps={{ iconName: "Back" }} onClick={onBack} />}
    >
      {vm.error && <MessageBar messageBarType={MessageBarType.error} actions={<DefaultButton text="Tải lại" onClick={() => void vm.reload()} />}>{vm.error}</MessageBar>}
      {vm.operationWarnings.length > 0 && <MessageBar messageBarType={MessageBarType.warning} data-testid="rma-operation-warnings">
        Hồ sơ RMA đã lưu, nhưng một số bước liên kết chưa hoàn tất:
        <ul>{vm.operationWarnings.map((message) => <li key={message}>{message}</li>)}</ul>
      </MessageBar>}
      {vm.consistencyAlert && <MessageBar
        messageBarType={vm.consistencyAlert.state === "Failed" ? MessageBarType.error : MessageBarType.warning}
        actions={<DefaultButton
          data-testid="rma-sync-button"
          disabled={Boolean(vm.mutationKey)}
          iconProps={{ iconName: "Sync" }}
          text={vm.canReconcile ? "Thử đồng bộ RMA" : "Tải lại hồ sơ"}
          onClick={() => void (vm.canReconcile ? vm.reconcilePending() : vm.reload())}
        />}
      >
        Hồ sơ đang ở trạng thái đồng bộ {vm.consistencyAlert.state}. Khóa thao tác: {vm.consistencyAlert.operationKey || "—"}. {vm.consistencyAlert.errorCode || ""}
      </MessageBar>}
      <section className={styles.surface}>
        <div className={styles.detailHeader}>
          <div><span className={styles.statusBadge} aria-label={`Trạng thái RMA: ${rmaStatusLabel(item.status)}`}><Icon iconName="Repair" aria-hidden="true" />{rmaStatusLabel(item.status)}</span></div>
          <div className={styles.detailActions} aria-label="Thao tác RMA">
            {vm.actions.map((action, index) => (index === 0
              ? <PrimaryButton key={action.key} text={action.label} iconProps={{ iconName: action.iconName }} onClick={() => setSelectedAction(action)} disabled={Boolean(vm.mutationKey || action.disabledReason)} title={action.disabledReason} />
              : <DefaultButton key={action.key} text={action.label} iconProps={{ iconName: action.iconName }} onClick={() => setSelectedAction(action)} disabled={Boolean(vm.mutationKey || action.disabledReason)} title={action.disabledReason} />
            ))}
          </div>
        </div>
        <RmaStatusBar source={item} />
      </section>

      <div className={styles.detailSections}>
        <section className={styles.surface} aria-labelledby="rma-vendor-heading">
          <h2 id="rma-vendor-heading" style={{ fontSize: 18, marginTop: 0 }}>Thông tin hãng</h2>
          <div className={styles.detailGrid}>
            <Field label="Hãng" value={item.vendorName || item.vendorCode || `#${item.vendorId}`} />
            <Field label="SR hãng" value={item.vendorSrNumber} />
            <Field label="Mã RMA hãng" value={item.vendorRmaNumber} />
            <Field label="Kết quả" value={rmaOutcomeLabel(item.outcomeType)} />
          </div>
        </section>
        <section className={styles.surface} aria-labelledby="rma-ticket-heading">
          <h2 id="rma-ticket-heading" style={{ fontSize: 18, marginTop: 0 }}>Ticket & SLA (chỉ đọc)</h2>
          <div className={styles.detailGrid}>
            <Field label="Ticket" value={<Link onClick={() => onOpenTicket?.(item.ticketId)}>{vm.ticket?.code || item.ticketCode || `#${item.ticketId}`}</Link>} />
            <Field label="Trạng thái Ticket" value={vm.ticket?.status} />
            <Field label="Lý do chờ" value={vm.ticket?.waitingReason} />
            <Field label="SLA" value={vm.ticket?.slaState} />
            <Field label="Hạn SLA" value={vm.ticket?.slaDeadline?.slice(0, 16).replace("T", " ")} />
          </div>
        </section>
        <section className={styles.surface} aria-labelledby="rma-device-heading">
          <h2 id="rma-device-heading" style={{ fontSize: 18, marginTop: 0 }}>Thiết bị</h2>
          <div className={styles.detailGrid}>
            <Field label="Thiết bị cũ" value={item.oldDeviceCode || `#${item.oldDeviceId}`} />
            <Field label="Serial cũ" value={item.oldSerialSnapshot} />
            <Field label="Thiết bị thay thế" value={item.newDeviceCode || (item.newDeviceId ? `#${item.newDeviceId}` : undefined)} />
            <Field label="Serial mới" value={item.newSerialCandidate} />
          </div>
        </section>
        <section className={styles.surface} aria-labelledby="rma-milestone-heading">
          <h2 id="rma-milestone-heading" style={{ fontSize: 18, marginTop: 0 }}>Các mốc nghiệp vụ</h2>
          <div className={styles.milestoneGrid}>
            <Field label="Tạo RMA" value={item.rmaCreatedAt} />
            <Field label="Gửi hãng" value={item.submittedToVendorAt} />
            <Field label="Hãng xử lý" value={item.vendorProcessingAt} />
            <Field label="Nhận thiết bị tốt" value={item.goodDeviceReceivedAt} />
            <Field label="Lắp đặt/xác minh" value={item.customerInstalledAt} />
            <Field label="Nhập kho hàng lỗi" value={item.defectiveDeviceReceivedAt} />
            <Field label="Trả hàng lỗi" value={item.defectiveDeviceReturnedAt} />
            <Field label="Đóng" value={item.closedAt} />
          </div>
        </section>
        <section className={`${styles.surface} ${styles.fullWidth}`} aria-labelledby="rma-notes-heading">
          <h2 id="rma-notes-heading" style={{ fontSize: 18, marginTop: 0 }}>Ghi chú & bằng chứng</h2>
          <p>{item.notes || "Chưa có ghi chú."}</p>
          <div className={styles.evidenceList}>
            {vm.attachments.map((attachment) => <Link key={attachment.uniqueId || attachment.url} href={attachment.url} target="_blank" rel="noopener noreferrer">{attachment.name}</Link>)}
            {vm.attachments.length === 0 && <span>Chưa có tệp đính kèm.</span>}
          </div>
        </section>
        <CommunicationCard vm={vm} />
        <section className={`${styles.surface} ${styles.fullWidth}`} aria-labelledby="rma-timeline-heading">
          <h2 id="rma-timeline-heading" style={{ fontSize: 18, marginTop: 0 }}>Dòng thời gian</h2>
          {vm.timeline.length ? <ol className={styles.timeline}>{vm.timeline.map((event) => <TimelineItem key={event.id} event={event} />)}</ol> : <PageState kind="empty" message="Chưa có sự kiện RMA." />}
        </section>
      </div>
      <RmaActionDialogs
        action={selectedAction}
        rmaCase={item}
        evidenceCandidates={vm.evidenceCandidates}
        selectedEvidenceKeys={vm.selectedEvidenceKeys}
        toggleEvidence={vm.toggleEvidence}
        loadEvidence={vm.loadEvidence}
        submitAction={vm.submitAction}
        onDismiss={() => setSelectedAction(undefined)}
      />
    </PageLayout>
  );
};
