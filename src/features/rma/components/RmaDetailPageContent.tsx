import * as React from "react";
import { EMAIL_PHASE_2_UI } from "../../../config/emailPhase2Ui";
import {
  DefaultButton,
  Icon,
  Link,
  MessageBar,
  MessageBarType,
  PrimaryButton,
} from "@fluentui/react";

import { useIsMobile } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import { getVendorSupportStatus, getVendorSupportStatusPresentation } from "@features/supportCatalog/helpers/VendorSupportStatus";
import { CustomerServiceWarningPolicy } from "@features/supportCatalog/policies/CustomerServiceWarningPolicy";
import { formatSupportDataAccessMessage } from "@features/supportCore";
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

const formatDate = (value?: string): string | undefined => {
  if (!value) return undefined;
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("vi-VN");
};

const formatMilestone = (date?: string, events: readonly IRmaEvent[] = [], eventType?: string): string | undefined => {
  if (!date) return undefined;
  const event = events.filter((entry) => entry.eventType === eventType && entry.persistenceState === "Completed")
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))[0];
  if (!event || event.occurredAt.slice(0, 10) !== date.slice(0, 10)) return formatDate(date);
  const occurredAt = new Date(event.occurredAt);
  return Number.isNaN(occurredAt.getTime()) ? formatDate(date) : occurredAt.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
};

const SupportDeadline: React.FC<{ date?: string; source: "customer" | "vendor" }> = ({ date, source }) => {
  const parsed = date ? new Date(date) : undefined;
  const end = parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined;
  const status = source === "customer" ? CustomerServiceWarningPolicy.calculate(end) : getVendorSupportStatus(end);
  const presentation = getVendorSupportStatusPresentation(status);
  return <span style={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
    <span>{formatDate(date) || "—"}</span>
    <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 12, fontSize: 11, fontWeight: 600, color: presentation.color, backgroundColor: presentation.backgroundColor, whiteSpace: "nowrap" }}>{presentation.label}</span>
  </span>;
};

const TimelineItem: React.FC<{ event: IRmaEvent }> = ({ event }) => (
  <li className={styles.timelineItem}>
    <div className={styles.timelineHeader}>
      <strong className={styles.timelineActor}>
        {event.actorDisplayNameSnapshot || event.actorEmailSnapshot || "Hệ thống"}
      </strong>
      {event.statusAfter && (
        <span className={styles.timelineStatusBadge}>
          {rmaStatusLabel(event.statusAfter)}
        </span>
      )}
    </div>
    <div className={styles.timelineEventName}>
      {RMA_EVENT_LABELS[event.eventType] || event.eventType}
    </div>
    <div className={styles.timelineMeta}>
      {new Date(event.occurredAt).toLocaleString("vi-VN")}
    </div>
    {event.reason && (
      <div className={styles.timelineReason}>
        <strong>Lý do:</strong> {event.reason}
      </div>
    )}
    {event.statusAfter && (
      <div className={styles.timelineTransition}>
        Chuyển sang: {rmaStatusLabel(event.statusAfter)}
      </div>
    )}
    {event.persistenceState !== "Completed" && (
      <div>Trạng thái lưu: {event.persistenceState}</div>
    )}
  </li>
);

const CommunicationCard: React.FC<{
  vm: ReturnType<typeof useRmaDetailVM>;
}> = ({ vm }) => (
  <section className={styles.surface} aria-labelledby="rma-communication-title">
    <div className={styles.communicationHeader}>
      <h2 id="rma-communication-title" className={styles.sectionTitle}>
        <Icon iconName="Mail" className={styles.sectionIcon} aria-hidden="true" />
        Trao đổi với hãng
      </h2>
      {vm.communicationState === "unavailable" && <DefaultButton text="Thử lại" iconProps={{ iconName: "Refresh" }} onClick={() => void vm.retryCommunication()} />}
    </div>
    {vm.communicationState === "loading" && <PageState kind="loading" message="Đang tải trao đổi với hãng..." />}
    {vm.communicationState === "empty" && <PageState kind="empty" message="Chưa liên kết luồng trao đổi với hãng." />}
    {vm.communicationState === "forbidden" && <MessageBar messageBarType={MessageBarType.warning}>{formatSupportDataAccessMessage("RMA")}</MessageBar>}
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

export const RmaDetailPageContent: React.FC<IRmaDetailPageContentProps> = ({ rmaCaseId, runtime, onOpenTicket }) => {
  const vm = useRmaDetailVM({
    rmaCaseId,
    actor: runtime.actor,
    caseService: runtime.caseService,
    tickets: runtime.tickets,
    mdm: runtime.mdm,
    events: runtime.events,
    attachments: runtime.attachments,
    authorization: runtime.authorization,
    communication: runtime.communication,
    workflow: runtime.workflowService,
    replacement: runtime.replacementCoordinator,
    getOperationWarnings: runtime.getOperationWarnings,
  });
  const isMobile = useIsMobile(768);
  const [selectedAction, setSelectedAction] = React.useState<IRmaActionDescriptor>();
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => vm.actions.map((action) => ({
    id: `rma:detail:${rmaCaseId}:${action.key}`,
    label: action.label,
    iconName: action.iconName,
    intent: action.key === "cancel" || action.key === "reject"
      ? "danger"
      : action.key === "correct" ? "neutral" : "primary",
    loading: vm.mutationKey === action.key,
    disabled: Boolean(action.disabledReason || (vm.mutationKey && vm.mutationKey !== action.key)),
    onInvoke: () => setSelectedAction(action),
    ariaLabel: `Mở thao tác ${action.label} cho RMA`,
  })), [rmaCaseId, vm.actions, vm.mutationKey]);
  useRegisterMobileActions(`rma:detail:${rmaCaseId}`, mobileActions);

  const orderedActions = React.useMemo(() => {
    const primary: IRmaActionDescriptor[] = [];
    const secondary: IRmaActionDescriptor[] = [];
    const danger: IRmaActionDescriptor[] = [];
    for (const a of vm.actions) {
      if (a.key === "cancel" || a.key === "reject") danger.push(a);
      else if (a.key === "correct") secondary.push(a);
      else primary.push(a);
    }
    return [...primary, ...secondary, ...danger];
  }, [vm.actions]);

  if (vm.state === "loading" && !vm.rmaCase) return <PageState kind="loading" message="Đang tải hồ sơ RMA..." />;
  if (vm.state === "error" && !vm.rmaCase) return <PageState kind="error" message={vm.error || "Không thể tải hồ sơ RMA."} action={{ label: "Thử lại", onClick: () => void vm.reload() }} />;
  if (!vm.rmaCase) return <PageState kind="empty" message="Không tìm thấy hồ sơ RMA." />;
  const item: IRmaCase = vm.rmaCase;

  return (
    <div className={styles.rmaDetailPage}>
      <PageLayout
        title={item.code}
        description={`RMA của Ticket ${item.ticketCode || `#${item.ticketId}`}`}
        actions={
          <div className={styles.headerRight}>
            <span className={styles.statusBadge} aria-label={`Trạng thái RMA: ${rmaStatusLabel(item.status)}`}>
              <Icon iconName="Repair" aria-hidden="true" />
              {rmaStatusLabel(item.status)}
            </span>
            {!isMobile && orderedActions.length > 0 && (
              <>
                <div className={styles.headerDivider} aria-hidden="true" />
                <div className={styles.detailActions} aria-label="Thao tác RMA">
                  {orderedActions.map((action) => {
                    if (action.key === "cancel" || action.key === "reject") {
                      return (
                        <DefaultButton
                          key={action.key}
                          text={action.label}
                          iconProps={{ iconName: action.iconName }}
                          className={styles.dangerActionBtn}
                          onClick={() => setSelectedAction(action)}
                          disabled={Boolean(vm.mutationKey || action.disabledReason)}
                          title={action.disabledReason}
                        />
                      );
                    }
                    if (action.key === "correct") {
                      return (
                        <DefaultButton
                          key={action.key}
                          text={action.label}
                          iconProps={{ iconName: action.iconName }}
                          className={styles.secondaryActionBtn}
                          onClick={() => setSelectedAction(action)}
                          disabled={Boolean(vm.mutationKey || action.disabledReason)}
                          title={action.disabledReason}
                        />
                      );
                    }
                    return (
                      <PrimaryButton
                        key={action.key}
                        text={action.label}
                        iconProps={{ iconName: action.iconName }}
                        className={styles.primaryActionBtn}
                        onClick={() => setSelectedAction(action)}
                        disabled={Boolean(vm.mutationKey || action.disabledReason)}
                        title={action.disabledReason}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </div>
        }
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
      <section className={styles.statusBarCard}>
        <div className={styles.statusBarCardHeader}>
          <span className={styles.statusBarCardTitle}>
            <Icon iconName="ProgressLoopOuter" className={styles.statusBarCardIcon} aria-hidden="true" />
            Tiến trình xử lý RMA
          </span>
        </div>
        <RmaStatusBar source={item} />
      </section>

      <div className={styles.detailLayout}>
        <div className={styles.detailMainColumn}>
          <section className={styles.surface} aria-labelledby="rma-vendor-device-heading">
            <h2 id="rma-vendor-device-heading" className={styles.sectionTitle}>
              <Icon iconName="Devices3" className={styles.sectionIcon} aria-hidden="true" />
              Thông tin chi tiết
            </h2>
            <div className={styles.subBlock}>
              <h3 className={styles.subBlockTitle}>Khách hàng & dự án</h3>
              <div className={styles.detailGrid}>
                <Field label="Khách hàng" value={item.customerName || vm.ticket?.customerCode || item.customerCode} />
                <Field label="Dự án" value={vm.project?.name || item.projectName || item.projectCode} />
                <Field label="Hạn hỗ trợ khách hàng" value={<SupportDeadline date={vm.project?.serviceEndDate} source="customer" />} />
                <Field label="Hạn hỗ trợ hãng" value={<SupportDeadline date={vm.device?.supportEndAt} source="vendor" />} />
              </div>
            </div>
            <div className={styles.subBlock}>
              <h3 className={styles.subBlockTitle}>Thông tin hãng</h3>
              <div className={styles.detailGrid}>
                <Field label="Hãng" value={item.vendorName || item.vendorCode || `#${item.vendorId}`} />
                <Field label="SR hãng" value={item.vendorSrNumber} />
                <Field label="Mã RMA hãng" value={item.vendorRmaNumber} />
                <Field label="Kết quả" value={rmaOutcomeLabel(item.outcomeType)} />
              </div>
            </div>
            <div className={styles.subBlock}>
              <h3 className={styles.subBlockTitle}>Thiết bị</h3>
              <div className={styles.detailGrid}>
                <Field label="Tên thiết bị cũ" value={item.oldDeviceName || vm.device?.name || item.oldDeviceCode} />
                <Field label="Serial cũ" value={item.oldSerialSnapshot} />
                <Field label="Tên thiết bị mới" value={item.newDeviceName || item.newDeviceCode} />
                <Field label="Serial mới" value={item.newSerialCandidate} />
              </div>
            </div>
          </section>

          <section className={styles.surface} aria-labelledby="rma-milestone-heading">
            <h2 id="rma-milestone-heading" className={styles.sectionTitle}>
              <Icon iconName="Milestone" className={styles.sectionIcon} aria-hidden="true" />
              Các mốc nghiệp vụ
            </h2>
            <div className={styles.milestoneGrid}>
              <Field label="Tạo RMA" value={formatMilestone(item.rmaCreatedAt, vm.timeline, "Created")} />
              <Field label="Gửi hãng" value={formatMilestone(item.submittedToVendorAt, vm.timeline, "SubmittedToVendor")} />
              <Field label="Hãng xử lý" value={formatMilestone(item.vendorProcessingAt, vm.timeline, "VendorProcessingStarted")} />
              <Field label="Nhận thiết bị tốt" value={formatMilestone(item.goodDeviceReceivedAt, vm.timeline, "GoodDeviceReceived")} />
              <Field label="Lắp đặt/xác minh" value={formatMilestone(item.customerInstalledAt, vm.timeline, "InstallationVerified")} />
              <Field label="Nhập kho hàng lỗi" value={formatMilestone(item.defectiveDeviceReceivedAt, vm.timeline, "DefectiveDeviceReceived")} />
              <Field label="Trả hàng lỗi" value={formatMilestone(item.defectiveDeviceReturnedAt, vm.timeline, "DefectiveDeviceReturned")} />
              <Field label="Đóng" value={formatMilestone(item.closedAt, vm.timeline, "Closed")} />
            </div>
          </section>

          <section className={styles.surface} aria-labelledby="rma-notes-heading">
            <h2 id="rma-notes-heading" className={styles.sectionTitle}>
              <Icon iconName="FileComment" className={styles.sectionIcon} aria-hidden="true" />
              Ghi chú & bằng chứng
            </h2>
            <p className={styles.notesText}>{item.notes || "Chưa có ghi chú."}</p>
            <div className={styles.evidenceList}>
              {vm.attachments.map((attachment) => (
                <Link key={attachment.uniqueId || attachment.url} href={attachment.url} target="_blank" rel="noopener noreferrer" className={styles.attachmentChip}>
                  <Icon iconName="Attach" aria-hidden="true" />
                  <span>{attachment.name}</span>
                </Link>
              ))}
              {vm.attachments.length === 0 && <span>Chưa có tệp đính kèm.</span>}
            </div>
          </section>

          {EMAIL_PHASE_2_UI.ticketConversations && <CommunicationCard vm={vm} />}
        </div>

        <div className={styles.detailSideColumn}>
          <section className={styles.surface} aria-labelledby="rma-ticket-heading">
            <h2 id="rma-ticket-heading" className={styles.sectionTitle}>
              <Icon iconName="Ticket" className={styles.sectionIcon} aria-hidden="true" />
              Ticket & SLA (chỉ đọc)
            </h2>
            <div className={styles.sideFields}>
              <Field
                label="Ticket"
                value={
                  <Link onClick={() => onOpenTicket?.(item.ticketId)} className={styles.ticketLink}>
                    <Icon iconName="NavigateExternalInline" aria-hidden="true" />
                    <strong>{vm.ticket?.code || item.ticketCode || `#${item.ticketId}`}</strong>
                  </Link>
                }
              />
              <Field
                label="Trạng thái Ticket"
                value={
                  vm.ticket?.status ? (
                    <span className={styles.ticketStatusBadge}>{vm.ticket.status}</span>
                  ) : undefined
                }
              />
              {vm.ticket?.waitingReason && (
                <Field label="Lý do chờ" value={vm.ticket.waitingReason} />
              )}
              <Field
                label="SLA"
                value={
                  vm.ticket?.slaState ? (
                    <span className={styles.slaBadge}>
                      <Icon iconName="Clock" aria-hidden="true" />
                      {vm.ticket.slaState}
                    </span>
                  ) : undefined
                }
              />
              <Field
                label="Hạn SLA"
                value={vm.ticket?.slaDeadline?.slice(0, 16).replace("T", " ")}
              />
            </div>
          </section>

          <section className={styles.surface} aria-labelledby="rma-timeline-heading">
            <div className={styles.timelineCardHeader}>
              <h2 id="rma-timeline-heading" className={styles.sectionTitle}>
                <Icon iconName="History" className={styles.sectionIcon} aria-hidden="true" />
                Dòng thời gian
              </h2>
              <span className={styles.timelineCountBadge}>{vm.timeline.length} sự kiện</span>
            </div>
            {vm.timeline.length ? (
              <ol className={styles.timeline}>
                {vm.timeline.map((event) => <TimelineItem key={event.id} event={event} />)}
              </ol>
            ) : (
              <PageState kind="empty" message="Chưa có sự kiện RMA." />
            )}
          </section>
        </div>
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
    </div>
  );
};
