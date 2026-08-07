import * as React from "react";
import { ActionButton, ViewButton } from "@core/ui/buttons";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { Modal } from "@core/ui/Modal";
import { SearchBox } from "@core/ui/SearchBox";
import { SidePanel } from "@core/ui/SidePanel";
import { useToast } from "@core/ui/Toast";
import { PaginationControls, usePagination } from "@core/ui/pagination";

import type {
  ITicketSlaEvent,
  TicketSlaLifecycleState,
} from "../../models/ITicketSlaLifecycle";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaStateLabel } from "../SlaUiLabels";
import { SlaControlPanel } from "../events/SlaControlPanel";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../pages/SlaManagementPage.module.scss";

const FILTER_STATES: TicketSlaLifecycleState[] = [
  "OnTrack", "Warning", "AtRisk", "Breached",
  "Met", "Paused", "NotConfigured",
];

type SlaEventPage = "controls" | "history";

const SLA_EVENT_PAGE_META: Readonly<Record<SlaEventPage, {
  title: string;
  description: string;
}>> = {
  controls: {
    title: "\u0110i\u1ec1u khi\u1ec3n SLA",
    description: "Th\u1ef1c hi\u1ec7n pause, response, resolve v\u00e0 recalculation theo quy\u1ec1n.",
  },
  history: {
    title: "L\u1ecbch s\u1eed s\u1ef1 ki\u1ec7n",
    description: "Tra c\u1ee9u audit event theo tr\u1ea1ng th\u00e1i, lo\u1ea1i event v\u00e0 th\u1eddi gian.",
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
}> = ({ vm }) => {
  const toast = useToast();
  const [keyword, setKeyword] = React.useState("");
  const [state, setState] =
    React.useState<"All" | TicketSlaLifecycleState>("All");
  const [eventType, setEventType] = React.useState("All");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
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
  const isResolved = !!vm.ticketSla.snapshot.actuals.resolvedAt;

  const eventTypes = React.useMemo(() =>
    Array.from(new Set(vm.ticketSlaItems.reduce<string[]>((types, item) => [
      ...types,
      ...item.readModel.events.map((event) => event.type),
    ], []))), [vm.ticketSlaItems]);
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
      (eventType === "All" || readModel.events.some((event) =>
        event.type === eventType));
  });
  const events = vm.ticketSlaReadModel.events.filter((event) =>
    (!keyword ||
      `${event.ticketCode} ${event.actor} ${event.detail || ""}`
        .toLowerCase()
        .indexOf(keyword.toLowerCase()) >= 0) &&
    (state === "All" || event.state === state) &&
    (eventType === "All" || event.type === eventType) &&
    (!from || event.occurredAt >= new Date(`${from}T00:00:00`)) &&
    (!to || event.occurredAt <= new Date(`${to}T23:59:59`)));
  const ticketPagination = usePagination(ticketItems, 10, [
    keyword,
    state,
    eventType,
    from,
    to,
  ]);
  const eventPagination = usePagination(events, 10, [
    keyword,
    state,
    eventType,
    from,
    to,
  ]);

  const runTicketCommand = async (
    command: () => Promise<boolean>,
    successMessage: string,
  ): Promise<void> => {
    if (await command()) toast.success(successMessage);
    else toast.error(vm.error || "Không thể cập nhật Ticket SLA.");
  };

  const requestPause = async (): Promise<void> => {
    const detail = `${pauseReason}${expectedResumeAt
      ? ` \u00b7 Expected resume: ${expectedResumeAt}`
      : ""}`;
    if (await vm.requestPause(detail, waitingStatus)) {
      toast.success("\u0110\u00e3 g\u1eedi y\u00eau c\u1ea7u pause SLA.");
      setPauseReason("");
      setExpectedResumeAt("");
    } else {
      toast.error(vm.error || "Kh\u00f4ng th\u1ec3 g\u1eedi y\u00eau c\u1ea7u pause.");
    }
  };

  return (
    <>
      <section className={styles.eventPage} aria-label="SLA Events">
        <header className={styles.eventPageHeader}>
          <div>
            <span className={styles.eyebrow}>SLA EVENT VIEW</span>
            <h3>SLA Events</h3>
            <p>Thông tin ticket, điều khiển SLA và lịch sử sự kiện.</p>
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
          <section className={styles.eventPagePanel}>
            <div className={styles.sectionToolbar}>
              <div className={styles.eventFilters}>
                <select
                  aria-label="Lọc trạng thái sự kiện"
                  value={state}
                  onChange={(event) => setState(event.target.value as typeof state)}
                >
                  <option value="All">Tất cả trạng thái</option>
                  {FILTER_STATES.map((item) => <option key={item} value={item}>{slaStateLabel(item)}</option>)}
                </select>
                <select
                  aria-label="Lọc loại sự kiện"
                  value={eventType}
                  onChange={(event) => setEventType(event.target.value)}
                >
                  <option value="All">Tất cả sự kiện</option>
                  {eventTypes.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </div>
              <div className={styles.eventDateFilters}>
                <input
                  aria-label="Từ ngày"
                  type="date"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
                <input
                  aria-label="Đến ngày"
                  type="date"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </div>
              <div className={styles.catalogActions}>
                <SearchBox
                  placeholder="Tìm ticket, actor, chi tiết..."
                  value={keyword}
                  onChange={setKeyword}
                />
              </div>
            </div>
            <div className={styles.ticketTableWrap}>
              <table className={styles.ticketTable}>
                <caption>Thông tin ticket và SLA</caption>
                <thead>
                  <tr>
                    <th scope="col">Ticket</th>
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
                      <td>{aggregate.snapshot.severity}</td>
                      <td>
                        {readModel.policyCode || "Chưa cấu hình"}
                      </td>
                      <td>{aggregate.snapshot.createdAt.toLocaleString()}</td>
                      <td>{(readModel.targets.find((target) => target.target === "response")?.dueAt || aggregate.snapshot.persistedDueAt?.response)?.toLocaleString() || "—"}</td>
                      <td>{(readModel.targets.find((target) => target.target === "resolution")?.dueAt || aggregate.snapshot.persistedDueAt?.resolution)?.toLocaleString() || "—"}</td>
                      <td>
                        <span
                          className={styles.statusPill}
                          data-status={aggregate.snapshot.activePause?.status === "PendingApproval"
                            ? "PendingApproval"
                            : readModel.state}
                          aria-label={aggregate.snapshot.activePause?.status === "PendingApproval"
                            ? "Yêu cầu tạm dừng đang chờ phê duyệt"
                            : slaStateLabel(readModel.state)}
                        >
                          {aggregate.snapshot.activePause?.status === "PendingApproval"
                            ? "Chờ phê duyệt"
                            : slaStateLabel(readModel.state)}
                        </span>
                      </td>
                      <td className={styles.ticketTableAction}>
                        <SlaOverflowActions
                          ariaLabel={`Thao tác với ${readModel.ticketCode}`}
                          actions={[
                            {
                              key: "controls",
                              text: "Điều khiển SLA",
                              iconName: "Settings",
                              onClick: () => {
                                vm.selectTicketSla(aggregate);
                                setActivePage("controls");
                              },
                            },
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
                      <td colSpan={9}>Không có Ticket SLA phù hợp.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationControls
              currentPage={ticketPagination.currentPage}
              onPageChange={ticketPagination.setCurrentPage}
              onPageSizeChange={ticketPagination.setPageSize}
              pageSize={ticketPagination.pageSize}
              pageSizeOptions={[10, 20, 50]}
              totalItems={ticketItems.length}
              totalPages={ticketPagination.totalPages}
              unit="ticket"
            />
          </section>

          <SidePanel
              footer={(
                <div className={styles.slaEventPanelFooter}>
                  <ActionButton iconName="Cancel" label="Đóng" onClick={() => setActivePage(undefined)} variant="ghost" />
                  <div className={styles.slaEventPanelFooterActions}>
                    <ActionButton disabled={!vm.canOperateSla || isResolved} iconName="Play" label="Chạy SLA monitor" onClick={() => runTicketCommand(vm.monitorTicket, "SLA monitor đã cập nhật trạng thái.")} variant="ghost" />
                    <ActionButton disabled={!vm.canOperateSla || isResolved || !!vm.ticketSla.snapshot.actuals.firstResponseAt} iconName="CheckMark" label={vm.ticketSla.snapshot.actuals.firstResponseAt ? "Đã ghi phản hồi đầu tiên" : "Ghi phản hồi đầu tiên"} onClick={() => runTicketCommand(vm.recordFirstResponse, "Đã ghi phản hồi đầu tiên.")} variant="ghost" />
                    <ActionButton disabled={!vm.canOperateSla || !!vm.ticketSla.snapshot.actuals.resolvedAt} iconName="Completed" label={vm.ticketSla.snapshot.actuals.resolvedAt ? "Ticket đã hoàn tất" : "Hoàn tất Ticket"} onClick={() => runTicketCommand(vm.resolveTicket, "Đã ghi mốc hoàn tất Ticket.")} variant="full" />
                  </div>
                </div>
              )}
              headerIcon="Settings"
              isOpen={activePage === "controls"}
              onClose={() => setActivePage(undefined)}
              title="Điều khiển SLA"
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
                                <section className={styles.filterPanel} aria-label={"B\u1ed9 l\u1ecdc SLA Events"} style={{ display: "none" }}>
                                  <div className={styles.slaEventHistoryFilters}>
                                    <div className={styles.slaSearchWrapper}>
                                      <span className={styles.slaSearchLabel}>Tìm kiếm</span>
                                      <SearchBox
                                        placeholder="Tìm ticket, actor, detail..."
                                        value={keyword}
                                        onChange={setKeyword}
                                      />
                                    </div>
                                  <DropdownField
                                    label="Trạng thái"
                                    options={[
                                      { value: "All", label: "Tất cả trạng thái" },
                                      ...FILTER_STATES.map((item) => ({
                                        value: item,
                                        label: slaStateLabel(item),
                                      })),
                                    ]}
                                    value={state}
                                    onChange={(value) => setState(value as typeof state)}
                                  />
                                  <DropdownField
                                    label="Loại event"
                                    options={[
                                      { value: "All", label: "Tất cả event" },
                                      ...eventTypes.map((item) => ({
                                        value: item,
                                        label: item,
                                      })),
                                    ]}
                                    value={eventType}
                                    onChange={setEventType}
                                  />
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
                                    {eventPagination.paginatedItems.map((event) => (
                                      <li key={event.eventKey}>
                                        <span className={styles.timelineDot} />
                                        <div>
                                          <strong>{event.type}</strong>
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
                                <PaginationControls
                                  currentPage={eventPagination.currentPage}
                                  onPageChange={eventPagination.setCurrentPage}
                                  onPageSizeChange={eventPagination.setPageSize}
                                  pageSize={eventPagination.pageSize}
                                  pageSizeOptions={[10, 20, 50]}
                                  totalItems={events.length}
                                  totalPages={eventPagination.totalPages}
                                  unit="sự kiện"
                                />
          </SidePanel>
        </div>
      </section>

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
        title="Chi tiết SLA Event"
      >
        {selectedEvent && (
          <SlaReviewGrid items={[
            { label: "Event key", value: selectedEvent.eventKey },
            {
              label: "Loại / trạng thái",
              value: `${selectedEvent.type} / ${slaStateLabel(selectedEvent.state)}`,
            },
            {
              label: "Ticket / Project",
                      value: `${selectedEvent.ticketCode} / ${selectedEvent.projectName || selectedEvent.projectCode || selectedEvent.projectId}`,
            },
            {
              label: "Actor / thời gian",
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
