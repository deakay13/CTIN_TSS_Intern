import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import { ActionButton, ViewButton } from "@core/ui/buttons";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import type { IDropdownOption } from "@core/models";
import { Modal } from "@core/ui/Modal";
import { SearchBox } from "@core/ui/SearchBox";
import { SidePanel } from "@core/ui/SidePanel";
import { useToast } from "@core/ui/Toast";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { ListEmptyState } from "@core/ui/list";

import type {
  ITicketSlaEvent,
  TicketSlaLifecycleState,
} from "../../models/ITicketSlaLifecycle";
import type { ISlaNotificationPreview } from "../../models/ISlaNotification";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaEventTypeLabel, slaSeverityLabel, slaStateLabel } from "../SlaUiLabels";
import { SlaControlPanel } from "../events/SlaControlPanel";
import { SlaNotificationLogPanel } from "../events/SlaNotificationLogPanel";
import { SlaNotificationPreviewModal } from "../events/SlaNotificationPreviewModal";
import { SlaQuickActionPanel, type SlaQuickAction } from "../events/SlaQuickActionPanel";
import { SlaMobileCardList, SlaStatusDotBadge, type SlaStatusDotTone } from "../layout/SlaMobileCardList";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

export type SlaTicketQueueFilter = "all" | "my_tickets" | "in_progress" | "resolved" | "waiting" | "cancelled" | "closed";

export const matchesSlaTicketQueue = (
  snapshot: { ticketStatus?: string; primaryAssigneeEmail?: string; createdByEmail?: string },
  queue: SlaTicketQueueFilter,
  actorEmail: string,
): boolean => {
  const status = snapshot.ticketStatus || "";
  switch (queue) {
    case "my_tickets": {
      const email = actorEmail.trim().toLowerCase();
      return snapshot.primaryAssigneeEmail?.trim().toLowerCase() === email ||
        snapshot.createdByEmail?.trim().toLowerCase() === email;
    }
    case "in_progress": return ["New", "Triage", "Assigned", "InProgress"].includes(status);
    case "resolved": return status === "Resolved";
    case "waiting": return ["Waiting", "WaitingCustomer", "ApprovedHold", "PendingApproval"].includes(status);
    case "cancelled": return status === "Cancelled";
    case "closed": return status === "Closed";
    default: return true;
  }
};

const getTicketSlaStateTone = (state: TicketSlaLifecycleState): SlaStatusDotTone => {
  if (state === "Met" || state === "OnTrack") return "success";
  if (state === "AtRisk") return "warning";
  if (state === "Breached") return "danger";
  return "neutral";
};

const FILTER_STATES: TicketSlaLifecycleState[] = [
  "NotStarted", "OnTrack", "AtRisk", "Breached", "Met",
];

type SlaEventPage = "controls" | "history";

const SLA_EVENT_PAGE_META: Readonly<Record<SlaEventPage, {
  title: string;
  description: string;
}>> = {
  controls: {
    title: "\u0110i\u1ec1u khi\u1ec3n SLA",
    description: "Th\u1ef1c hi\u1ec7n t\u1ea1m d\u1eebng, ghi nh\u1eadn ph\u1ea3n h\u1ed3i, ho\u00e0n t\u1ea5t v\u00e0 t\u00ednh l\u1ea1i SLA theo quy\u1ec1n.",
  },
  history: {
    title: "L\u1ecbch s\u1eed s\u1ef1 ki\u1ec7n",
    description: "Tra c\u1ee9u nh\u1eadt k\u00fd s\u1ef1 ki\u1ec7n theo tr\u1ea1ng th\u00e1i, lo\u1ea1i s\u1ef1 ki\u1ec7n v\u00e0 th\u1eddi gian.",
  },
};

/**
 * PreviousValueJson/NewValueJson are SharePoint Note fields. Depending on the
 * list configuration, the API can return JSON wrapped in HTML entities and an
 * ExternalClass div. Always render the audit payload as readable JSON text.
 */
const formatAuditValue = (value?: string): string => {
  if (!value || !value.trim()) return "—";
  let decoded = value.trim();
  for (let pass = 0; pass < 2; pass += 1) {
    decoded = decoded
      .replace(/<[^>]*>/g, "")
      .replace(/&quot;/gi, '"')
      .replace(/&#34;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&amp;/gi, "&")
      .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) =>
        String.fromCharCode(parseInt(code, 16)))
      .replace(/&#(\d+);/g, (_match, code: string) =>
        String.fromCharCode(Number(code)));
  }
  try {
    return JSON.stringify(JSON.parse(decoded) as unknown, null, 2);
  } catch (_error) {
    const start = decoded.indexOf("{");
    const end = decoded.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.stringify(JSON.parse(decoded.slice(start, end + 1)) as unknown, null, 2);
      } catch (_nestedError) {
        // Keep decoded historical text visible when it is not valid JSON.
      }
    }
    return decoded;
  }
};

export const SlaEventsSection: React.FC<{
  vm: SlaAdministrationVM;
  queueFilter: SlaTicketQueueFilter;
  showNotificationLog: boolean;
  onNotificationLogChange: (show: boolean) => void;
}> = ({ vm, queueFilter, showNotificationLog, onNotificationLogChange }) => {
  const toast = useToast();
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const [keyword, setKeyword] = React.useState("");
  const [state, setState] =
    React.useState<"All" | TicketSlaLifecycleState>("All");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");

  const eventStateOptions = React.useMemo<IDropdownOption[]>(() => [
    { value: "All", label: "Tất cả trạng thái" },
    ...FILTER_STATES.map((item) => ({
      value: item,
      label: slaStateLabel(item),
    })),
  ], []);
  const [selectedEvent, setSelectedEvent] =
    React.useState<ITicketSlaEvent>();
  const [activePage, setActivePage] = React.useState<SlaEventPage>();
  // Pause form state — lifted here so footer can host the submit button
  const [pauseReason, setPauseReason] = React.useState("");
  const [waitingStatus, setWaitingStatus] =
    React.useState<"WaitingCustomer" | "ApprovedHold">("WaitingCustomer");
  const [expectedResumeAt, setExpectedResumeAt] = React.useState("");
  // Recalculate flow open/close state — lifted here for the same reason
  const [showRecalculation, setShowRecalculation] = React.useState(false);
  const [quickAction, setQuickAction] = React.useState<SlaQuickAction>();
  const [recalculationReason, setRecalculationReason] = React.useState("");
  const [isNotificationPreviewOpen, setIsNotificationPreviewOpen] = React.useState(false);
  const [isLoadingNotificationPreview, setIsLoadingNotificationPreview] = React.useState(false);
  const [notificationPreview, setNotificationPreview] = React.useState<ISlaNotificationPreview>();
  const [notificationPreviewError, setNotificationPreviewError] = React.useState<string>();
  const [isEvaluatingNotifications, setIsEvaluatingNotifications] = React.useState(false);
  const isResolved = !!vm.ticketSla.snapshot.actuals.resolvedAt;

  const ticketItems = vm.ticketSlaItems.filter(({ aggregate, readModel }) => {
    const haystack = [
      readModel.ticketCode,
      aggregate.snapshot.projectId,
      aggregate.snapshot.projectName || aggregate.snapshot.projectCode || "",
      aggregate.snapshot.severity,
      readModel.policyCode || "",
    ].join(" ").toLowerCase();
    return (!keyword || haystack.indexOf(keyword.toLowerCase()) >= 0) &&
      (state === "All" || readModel.state === state) &&
      matchesSlaTicketQueue(aggregate.snapshot, queueFilter, vm.commandActor.id);
  });
  const events = vm.ticketSlaReadModel.events.filter((event) =>
    (!keyword ||
      `${event.ticketCode} ${event.actor} ${event.detail || ""}`
        .toLowerCase()
        .indexOf(keyword.toLowerCase()) >= 0) &&
    (state === "All" || event.state === state) &&
    (!from || event.occurredAt >= new Date(`${from}T00:00:00`)) &&
    (!to || event.occurredAt <= new Date(`${to}T23:59:59`)))
    .sort((left, right) =>
      right.occurredAt.getTime() - left.occurredAt.getTime() ||
      (right.id || 0) - (left.id || 0));
  const ticketPagination = usePagination(ticketItems, 10, [
    keyword,
    state,
    from,
    to,
  ]);

  const runTicketCommand = async (
    command: () => Promise<boolean>,
    successMessage: string,
  ): Promise<void> => {
    if (await command()) toast.success(successMessage);
    else toast.error(vm.error || "Không thể cập nhật SLA của phiếu yêu cầu.");
  };

  const requestPause = async (): Promise<boolean> => {
    const detail = `${pauseReason}${expectedResumeAt
      ? ` \u00b7 D\u1ef1 ki\u1ebfn ti\u1ebfp t\u1ee5c: ${expectedResumeAt}`
      : ""}`;
    if (await vm.requestPause(detail, waitingStatus)) {
      toast.success("\u0110\u00e3 g\u1eedi y\u00eau c\u1ea7u t\u1ea1m d\u1eebng SLA.");
      setPauseReason("");
      setExpectedResumeAt("");
      return true;
    } else {
      toast.error(vm.error || "Kh\u00f4ng th\u1ec3 g\u1eedi y\u00eau c\u1ea7u t\u1ea1m d\u1eebng.");
    }
    return false;
  };

  const recalculate = async (): Promise<boolean> => {
    if (isResolved || vm.ticketSla.snapshot.activePause) {
      toast.error("Không thể tính lại SLA khi yêu cầu tạm dừng đang chờ hoặc SLA đang tạm dừng.");
      return false;
    }
    const saved = await vm.recalculateSla(recalculationReason);
    if (saved) {
      toast.success("Tính lại SLA thành công; nhật ký đã được ghi.");
      setRecalculationReason("");
      return true;
    }
    toast.error(vm.error || "Không thể tính lại SLA.");
    return false;
  };

  const openQuickAction = (aggregate: typeof ticketItems[number]["aggregate"], action: SlaQuickAction): void => {
    vm.selectTicketSla(aggregate);
    setQuickAction(action);
  };

  const evaluateNotifications = async (selectedKeys?: readonly string[]): Promise<void> => {
    setIsEvaluatingNotifications(true);
    try {
      const result = await vm.evaluateNotifications(selectedKeys);
      if (!result) {
        toast.error(vm.error || "Không thể quét và gửi cảnh báo SLA.");
        return;
      }
      const message = `Đã quét ${result.totalTickets} Ticket SLA: ` +
        `${result.evaluatedTickets} được đánh giá, ` +
        `${result.createdNotifications} thông báo mới, ` +
        `${result.existingNotifications} thông báo đã tồn tại, ` +
        `${result.sentNotifications} thông báo đã gửi.`;
      if (result.failedTickets || result.failedNotifications || result.issueCount) {
        toast.warning(
          `${message} Có ${result.failedTickets} Ticket lỗi, ${result.failedNotifications} thông báo gửi lỗi và ${result.issueCount} cảnh báo thiếu dữ liệu.`,
        );
      } else {
        toast.success(message);
      }
      setIsNotificationPreviewOpen(false);
      onNotificationLogChange(true);
    } finally {
      setIsEvaluatingNotifications(false);
    }
  };

  const loadNotificationPreview = async (): Promise<void> => {
    setIsLoadingNotificationPreview(true);
    setNotificationPreview(undefined);
    setNotificationPreviewError(undefined);
    try {
      const result = await vm.previewNotifications();
      if (!result) {
        setNotificationPreviewError(vm.error || "Không thể quét cảnh báo SLA.");
        return;
      }
      setNotificationPreview(result);
    } finally {
      setIsLoadingNotificationPreview(false);
    }
  };

  const openNotificationPreview = (): void => {
    setIsNotificationPreviewOpen(true);
    void loadNotificationPreview();
  };

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "sla-events:evaluate-notifications",
      label: "Quét và gửi cảnh báo",
      iconName: "Processing",
      intent: "primary",
      visible: vm.canManageNotifications,
      disabled: isEvaluatingNotifications || isLoadingNotificationPreview,
      loading: isEvaluatingNotifications || isLoadingNotificationPreview,
      onInvoke: openNotificationPreview,
      ariaLabel: "Quét và gửi cảnh báo SLA",
    },
    {
      id: "sla-events:notification-log",
      label: showNotificationLog ? "Quay lại sự kiện" : "Nhật ký cảnh báo",
      iconName: showNotificationLog ? "Back" : "History",
      visible: vm.canManageNotifications,
      onInvoke: () => onNotificationLogChange(!showNotificationLog),
      ariaLabel: showNotificationLog ? "Quay lại danh sách sự kiện SLA" : "Xem nhật ký cảnh báo SLA",
    },
  ], [isEvaluatingNotifications, isLoadingNotificationPreview, onNotificationLogChange, openNotificationPreview, showNotificationLog, vm.canManageNotifications]);
  useRegisterMobileActions("sla-events", mobileActions);

  const quickActions = (aggregate: typeof ticketItems[number]["aggregate"]) => ([
    { key: "pause", text: "Gửi yêu cầu tạm dừng", iconName: "Pause", disabled: !vm.canOperateSla || !!aggregate.snapshot.actuals.resolvedAt, onClick: () => openQuickAction(aggregate, "pause") },
    { key: "firstResponse", text: aggregate.snapshot.actuals.firstResponseAt ? "Đã gửi phản hồi đầu tiên" : "Ghi phản hồi đầu tiên", iconName: "CheckMark", disabled: !vm.canOperateSla || !!aggregate.snapshot.actuals.resolvedAt || !!aggregate.snapshot.actuals.firstResponseAt, onClick: () => openQuickAction(aggregate, "firstResponse") },
    { key: "recalculate", text: "Tính lại SLA", iconName: "Refresh", disabled: !vm.canRecalculateSla || !!aggregate.snapshot.actuals.resolvedAt || !!aggregate.snapshot.activePause, onClick: () => openQuickAction(aggregate, "recalculate") },
    { key: "monitor", text: "Chạy giám sát SLA", iconName: "Play", disabled: !vm.canOperateSla || !!aggregate.snapshot.actuals.resolvedAt, onClick: () => { vm.selectTicketSla(aggregate); void runTicketCommand(vm.monitorTicket, "Giám sát SLA đã cập nhật trạng thái."); } },
  ].filter((action) => !action.disabled));

  return (
    <>
      <section className={styles.eventPage} aria-label={showNotificationLog ? "Nhật ký cảnh báo SLA" : "Sự kiện SLA"}>
        <header className={styles.eventPageHeader}>
          <div>
            <span className={styles.eyebrow}>THEO DÕI SLA</span>
            <h3>{showNotificationLog ? "Nhật ký cảnh báo" : "Sự kiện SLA"}</h3>
            <p>{showNotificationLog
              ? "Theo dõi kết quả quét, trạng thái gửi và xử lý lại thông báo SLA."
              : "Thông tin phiếu yêu cầu, điều khiển SLA và lịch sử sự kiện."}</p>
          </div>
          <div className={styles.eventPageSelector}>
            {activePage ? (
              <ActionButton
                iconName="ChevronLeft"
                label="Đóng bảng bên"
                onClick={() => setActivePage(undefined)}
                variant="ghost"
              />
            ) : null}
          </div>
        </header>

        <div
          aria-label="Tổng quan SLA"
          className={styles.eventPageContent}
          id="sla-event-overview"
          role="tabpanel"
        >
          {showNotificationLog ? (
            <SlaNotificationLogPanel
              onBack={() => onNotificationLogChange(false)}
              vm={vm}
            />
          ) : (
            <>
          <section className={styles.eventPagePanel}>
            <div className={`${styles.sectionToolbar} ${styles.eventToolbar}`}>
              <div className={styles.toolbarSearchField}>
                <SearchBox
                  placeholder="Tìm phiếu yêu cầu, người thực hiện, chi tiết..."
                  value={keyword}
                  onChange={setKeyword}
                />
              </div>
              <div className={`${styles.toolbarControlsGroup} ${styles.catalogActions}`}>
                <div className={styles.eventFilters}>
                  <DropdownField
                    placeholder="Tất cả trạng thái"
                    value={state}
                    options={eventStateOptions}
                    onChange={(value) => setState(value as typeof state)}
                  />
                </div>
                <div className={styles.eventDateFilters}>
                  <input
                    aria-label="Từ ngày"
                    className={styles.filterDateInput}
                    type="date"
                    value={from}
                    onChange={(event) => setFrom(event.target.value)}
                  />
                  <input
                    aria-label="Đến ngày"
                    className={styles.filterDateInput}
                    type="date"
                    value={to}
                    onChange={(event) => setTo(event.target.value)}
                  />
                </div>
                {!isMobile && vm.canManageNotifications && (
                  <ActionButton
                    iconName="Processing"
                    label="Quét và gửi cảnh báo"
                    loading={isEvaluatingNotifications || isLoadingNotificationPreview}
                    onClick={openNotificationPreview}
                    variant="full"
                  />
                )}
                {!isMobile && vm.canManageNotifications && (
                  <ActionButton
                    iconName="History"
                    label="Nhật ký cảnh báo"
                    onClick={() => onNotificationLogChange(true)}
                    variant="full"
                  />
                )}
              </div>
            </div>
            {!isCompactViewport && <div className={`${styles.ticketTableWrap} ${styles.slaDesktopTable}`}>
              <table className={styles.ticketTable}>
                <caption>Thông tin phiếu yêu cầu và SLA</caption>
                <thead>
                  <tr>
                    <th scope="col">Phiếu yêu cầu</th>
                    <th scope="col">Dự án</th>
                    <th scope="col">Mức độ</th>
                    <th scope="col">Bản chụp SLA</th>
                    <th scope="col">Thời điểm tạo</th>
                    <th scope="col">Hạn phản hồi</th>
                    <th scope="col">Hạn xử lý</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col" className={styles.ticketTableAction}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {ticketPagination.paginatedItems.map(({ aggregate, readModel }) => (
                    <tr key={aggregate.snapshot.ticketId}>
                      <td><strong>{readModel.ticketCode}</strong></td>
                      <td>{aggregate.snapshot.projectName || aggregate.snapshot.projectCode || aggregate.snapshot.projectId || "—"}</td>
                      <td>{slaSeverityLabel(aggregate.snapshot.severity)}</td>
                      <td>
                        {readModel.policyCode || "Chưa cấu hình"}
                      </td>
                      <td>{aggregate.snapshot.createdAt.toLocaleString()}</td>
                      <td>{(readModel.targets.find((target) => target.target === "response")?.dueAt || aggregate.snapshot.persistedDueAt?.response)?.toLocaleString() || "—"}</td>
                      <td>{(readModel.targets.find((target) => target.target === "resolution")?.dueAt || aggregate.snapshot.persistedDueAt?.resolution)?.toLocaleString() || "—"}</td>
                      <td>
                        <span
                          className={styles.statusPill}
                          data-status={readModel.state}
                          aria-label={slaStateLabel(readModel.state)}
                        >
                          {slaStateLabel(readModel.state)}
                        </span>
                      </td>
                      <td className={styles.ticketTableAction}>
                        <SlaOverflowActions
                          ariaLabel={`Thao tác với ${readModel.ticketCode}`}
                          actions={[
                            ...quickActions(aggregate),
                            ...(!vm.canOperateSla || aggregate.snapshot.actuals.resolvedAt ? [] : [{
                              key: "controls",
                              text: "Hoàn tất phiếu yêu cầu",
                              iconName: "Settings",
                              onClick: () => {
                                vm.selectTicketSla(aggregate);
                                setActivePage("controls");
                              },
                            }]),
                            {
                              key: "history",
                              text: "Lịch sử sự kiện",
                              iconName: "History",
                              onClick: () => {
                                vm.selectTicketSla(aggregate);
                                setActivePage("history");
                              },
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                  {!ticketItems.length && (
                    <tr>
                      <td
                        colSpan={9}
                        style={{ padding: "20px", textAlign: "center", borderBottom: "none" }}
                      >
                        <ListEmptyState
                          title="Không có dữ liệu"
                          description="Không tìm thấy kết quả phù hợp với điều kiện tìm kiếm hoặc dữ liệu đang trống."
                          iconName="SearchData"
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>}
            {isCompactViewport && (
              ticketItems.length > 0 ? (
                <SlaMobileCardList
                  cards={ticketPagination.paginatedItems.map(({ aggregate, readModel }) => ({
                    key: String(aggregate.snapshot.ticketId),
                    title: readModel.ticketCode,
                    subtitle: aggregate.snapshot.projectName || aggregate.snapshot.projectCode || aggregate.snapshot.projectId || "—",
                    status: (
                      <SlaStatusDotBadge
                        label={slaStateLabel(readModel.state)}
                        tone={getTicketSlaStateTone(readModel.state)}
                      />
                    ),
                    footerActions: [
                      {
                        key: "history",
                        label: "Lịch sử",
                        iconName: "History",
                        onClick: () => { vm.selectTicketSla(aggregate); setActivePage("history"); },
                      },
                      ...(!vm.canOperateSla || aggregate.snapshot.actuals.resolvedAt ? [] : [{
                        key: "controls",
                        label: "Hoàn tất",
                        iconName: "Completed",
                        isPrimary: true,
                        onClick: () => { vm.selectTicketSla(aggregate); setActivePage("controls"); },
                      }]),
                    ],
                    fields: [
                      { label: "Mức độ", value: slaSeverityLabel(aggregate.snapshot.severity) },
                      { label: "Bản chụp SLA", value: readModel.policyCode || "Chưa cấu hình" },
                      { label: "Thời điểm tạo", value: aggregate.snapshot.createdAt.toLocaleString() },
                      { label: "Hạn phản hồi", value: (readModel.targets.find((target) => target.target === "response")?.dueAt || aggregate.snapshot.persistedDueAt?.response)?.toLocaleString() || "—" },
                      { label: "Hạn xử lý", value: (readModel.targets.find((target) => target.target === "resolution")?.dueAt || aggregate.snapshot.persistedDueAt?.resolution)?.toLocaleString() || "—" },
                    ],
                    item: aggregate,
                  }))}
                />
              ) : (
                <div style={{ padding: "16px 0" }}>
                  <ListEmptyState
                    title="Không có dữ liệu"
                    description="Không tìm thấy kết quả phù hợp với điều kiện tìm kiếm hoặc dữ liệu đang trống."
                    iconName="SearchData"
                  />
                </div>
              )
            )}
            {ticketItems.length > 0 && (
              <PaginationControls
                currentPage={ticketPagination.currentPage}
                onPageChange={ticketPagination.setCurrentPage}
                onPageSizeChange={ticketPagination.setPageSize}
                pageSize={ticketPagination.pageSize}
                pageSizeOptions={[10, 20, 50]}
                totalItems={ticketItems.length}
                totalPages={ticketPagination.totalPages}
                unit="phiếu yêu cầu"
              />
            )}
          </section>

          <SidePanel
              footer={(
                <div className={styles.slaEventPanelFooter}>
                  <div className={styles.slaEventPanelFooterActions}>
                    <ActionButton disabled={!vm.canOperateSla || !!vm.ticketSla.snapshot.actuals.resolvedAt} iconName="Completed" label={vm.ticketSla.snapshot.actuals.resolvedAt ? "Phiếu yêu cầu đã hoàn tất" : "Hoàn tất phiếu yêu cầu"} onClick={() => runTicketCommand(vm.resolveTicket, "Đã ghi mốc hoàn tất phiếu yêu cầu.")} variant="full" />
                  </div>
                </div>
              )}
              headerIcon="Settings"
              isOpen={activePage === "controls"}
              onClose={() => setActivePage(undefined)}
              title="Hoàn tất phiếu yêu cầu"
              width="extra-wide"
            >
                                <SlaControlPanel
                                  vm={vm}
                                  pauseReason={pauseReason}
                                  onPauseReasonChange={setPauseReason}
                                  waitingStatus={waitingStatus}
                                  onWaitingStatusChange={setWaitingStatus}
                                  expectedResumeAt={expectedResumeAt}
                                  onExpectedResumeAtChange={setExpectedResumeAt}
                                  showRecalculation={showRecalculation}
                                  onShowRecalculationChange={setShowRecalculation}
                                />
          </SidePanel>

          <SlaQuickActionPanel
            action={quickAction}
            vm={vm}
            onClose={() => setQuickAction(undefined)}
            pauseReason={pauseReason}
            onPauseReasonChange={setPauseReason}
            waitingStatus={waitingStatus}
            onWaitingStatusChange={setWaitingStatus}
            expectedResumeAt={expectedResumeAt}
            onExpectedResumeAtChange={setExpectedResumeAt}
            onRequestPause={requestPause}
            onApprovePause={(note) => vm.approvePause(note)}
            onRejectPause={(note) => vm.rejectPause(note)}
            onResumeSla={vm.resumeSla}
            recalculationReason={recalculationReason}
            onRecalculationReasonChange={setRecalculationReason}
            onRecalculate={recalculate}
            onCommand={runTicketCommand}
          />

          <SidePanel
              footer={(
                <ActionButton iconName="Cancel" label="Đóng" onClick={() => setActivePage(undefined)} variant="ghost" />
              )}
              headerIcon="History"
              isOpen={activePage === "history"}
              onClose={() => setActivePage(undefined)}
              title="Lịch sử sự kiện SLA"
              width="extra-wide"
            >
                                <section className={styles.filterPanel} aria-label={"B\u1ed9 l\u1ecdc s\u1ef1 ki\u1ec7n SLA"} style={{ display: "none" }}>
                                  <div className={styles.slaEventHistoryFilters}>
                                    <div className={styles.slaSearchWrapper}>
                                      <span className={styles.slaSearchLabel}>Tìm kiếm</span>
                                      <SearchBox
                                        placeholder="Tìm phiếu yêu cầu, người thực hiện, chi tiết..."
                                        value={keyword}
                                        onChange={setKeyword}
                                      />
                                    </div>
                                  </div>
                                  <div className={styles.slaEventHistoryFiltersDateRow}>
                                  <CustomTextField
                                    label="Từ ngày"
                                    type="date"
                                    value={from}
                                    onChange={setFrom}
                                  />
                                  <CustomTextField
                                    error={to && from && to < from
                                      ? "Ngày kết thúc phải sau ngày bắt đầu."
                                      : undefined}
                                    label="Đến ngày"
                                    type="date"
                                    value={to}
                                    onChange={setTo}
                                  />
                                  </div>
                                </section>

                                {events.length > 0 && (
                                  <ol className={styles.timeline}>
                                    {events.map((event) => (
                                      <li key={event.eventKey}>
                                        <span className={styles.timelineDot} />
                                        <div>
                                          <strong>{slaEventTypeLabel(event.type)}</strong>
                                          <p>{event.ticketCode} · {event.actor}</p>
                                          <time>{event.occurredAt.toLocaleString()}</time>
                                        </div>
                                        <ViewButton
                                          item={event}
                                          label="Xem chi tiết"
                                          variant="ghost"
                                          onClick={(item) => {
                                            setActivePage(undefined);
                                            setSelectedEvent(item as ITicketSlaEvent);
                                          }}
                                        />
                                      </li>
                                    ))}
                                  </ol>
                                )}
          </SidePanel>
            </>
          )}
        </div>
      </section>

      <SlaNotificationPreviewModal
        error={notificationPreviewError}
        isLoading={isLoadingNotificationPreview}
        isOpen={isNotificationPreviewOpen}
        isSending={isEvaluatingNotifications}
        onClose={() => {
          if (!isEvaluatingNotifications) setIsNotificationPreviewOpen(false);
        }}
        onConfirm={(selectedKeys) => { void evaluateNotifications(selectedKeys); }}
        onRetry={loadNotificationPreview}
        preview={notificationPreview}
      />

      <Modal
        footer={(
          <ActionButton
            iconName="Cancel"
            label="Đóng"
            onClick={() => setSelectedEvent(undefined)}
            variant="full"
          />
        )}
        headerIcon="History"
        isOpen={!!selectedEvent}
        onClose={() => setSelectedEvent(undefined)}
        size="medium"
        title="Chi tiết sự kiện SLA"
      >
        {selectedEvent && (
          <SlaReviewGrid items={[
            { label: "Mã sự kiện", value: selectedEvent.eventKey },
            {
              label: "Loại / trạng thái",
              value: `${slaEventTypeLabel(selectedEvent.type)} / ${slaStateLabel(selectedEvent.state)}`,
            },
            {
              label: "Phiếu yêu cầu / Dự án",
                      value: `${selectedEvent.ticketCode} / ${selectedEvent.projectName || selectedEvent.projectCode || selectedEvent.projectId}`,
            },
            {
              label: "Người thực hiện / Thời gian",
              value: `${selectedEvent.actor} / ${selectedEvent.occurredAt.toLocaleString()}`,
            },
            { label: "Chi tiết", value: selectedEvent.detail || "—" },
            {
              label: "Giá trị trước",
              value: <pre className={styles.auditJson}>{formatAuditValue(selectedEvent.previousValueJson)}</pre>,
            },
            {
              label: "Giá trị sau",
              value: <pre className={styles.auditJson}>{formatAuditValue(selectedEvent.newValueJson)}</pre>,
            },
          ]} />
        )}
      </Modal>
    </>
  );
};

export default SlaEventsSection;
