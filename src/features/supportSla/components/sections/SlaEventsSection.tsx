import * as React from "react";
import { IconButton, type IContextualMenuItem } from "@fluentui/react";
import { ActionButton, ViewButton } from "@core/ui/buttons";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { Modal } from "@core/ui/Modal";
import { SearchBox } from "@core/ui/SearchBox";
import { SidePanel } from "@core/ui/SidePanel";
import { useToast } from "@core/ui/Toast";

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
  const [hiddenColumns, setHiddenColumns] = React.useState<string[]>([]);
  const isResolved = !!vm.ticketSla.snapshot.actuals.resolvedAt;
  const eventColumns = React.useMemo(() => [
    ["ticket", "Ticket"], ["project", "Project"], ["severity", "Severity"],
    ["snapshot", "SLA snapshot"], ["created", "CreatedAt"], ["response", "Response due"],
    ["resolution", "Resolution due"], ["status", "Trạng thái"],
  ] as const, []);
  const columnMenuItems = React.useMemo<IContextualMenuItem[]>(() => eventColumns.map(([id, text]) => ({
    key: id, text, canCheck: true, isChecked: !hiddenColumns.includes(id),
    onClick: () => setHiddenColumns((current) => current.includes(id) ? current.filter((columnId) => columnId !== id) : [...current, id]),
  })), [eventColumns, hiddenColumns]);
  const isColumnVisible = (id: string): boolean => !hiddenColumns.includes(id);

  const eventTypes = React.useMemo(() =>
    Array.from(new Set(vm.ticketSlaReadModel.events.map((event) =>
      event.type))), [vm.ticketSlaReadModel.events]);
  const events = vm.ticketSlaReadModel.events.filter((event) =>
    (!keyword ||
      `${event.ticketCode} ${event.actor} ${event.detail || ""}`
        .toLowerCase()
        .indexOf(keyword.toLowerCase()) >= 0) &&
    (state === "All" || event.state === state) &&
    (eventType === "All" || event.type === eventType) &&
    (!from || event.occurredAt >= new Date(`${from}T00:00:00`)) &&
    (!to || event.occurredAt <= new Date(`${to}T23:59:59`)));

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
          {!activePage && (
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
                                    <caption>Thông tin ticket và SLA <IconButton ariaLabel="Chọn cột hiển thị" iconProps={{ iconName: "ColumnOptions" }} menuIconProps={{ hidden: true }} menuProps={{ items: columnMenuItems }} title="Chọn cột hiển thị" /></caption>
                                    <thead>
                                      <tr>
                                        {isColumnVisible("ticket") && <th scope="col">Ticket</th>}
                                        {isColumnVisible("project") && <th scope="col">Dự án</th>}
                                        {isColumnVisible("severity") && <th scope="col">Mức độ</th>}
                                        {isColumnVisible("snapshot") && <th scope="col">Bản chụp SLA</th>}
                                        {isColumnVisible("created") && <th scope="col">Thời điểm tạo</th>}
                                        {isColumnVisible("response") && <th scope="col">Hạn phản hồi</th>}
                                        {isColumnVisible("resolution") && <th scope="col">Hạn xử lý</th>}
                                        {isColumnVisible("status") && <th scope="col">Trạng thái</th>}
                                        <th scope="col" className={styles.ticketTableAction}>Thao tác</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      <tr>
                                        {isColumnVisible("ticket") && <td><strong>{vm.ticketSlaReadModel.ticketCode}</strong></td>}
                                        {isColumnVisible("project") && <td>{vm.ticketSla.snapshot.projectId || "—"}</td>}
                                        {isColumnVisible("severity") && <td>{vm.ticketSla.snapshot.severity}</td>}
                                        {isColumnVisible("snapshot") && <td>
                                          {vm.ticketSlaReadModel.policyCode || "Chưa cấu hình"}
                                          <small>Phiên bản {vm.ticketSlaReadModel.policyVersion || "—"}</small>
                                        </td>}
                                        {isColumnVisible("created") && <td>{vm.ticketSla.snapshot.createdAt.toLocaleString()}</td>}
                                        {isColumnVisible("response") && <td>{vm.ticketSlaReadModel.targets.find((target) => target.target === "response")?.dueAt.toLocaleString() || "—"}</td>}
                                        {isColumnVisible("resolution") && <td>{vm.ticketSlaReadModel.targets.find((target) => target.target === "resolution")?.dueAt.toLocaleString() || "—"}</td>}
                                        {isColumnVisible("status") && <td><span className={styles.statusPill}>{slaStateLabel(vm.ticketSlaReadModel.state)}</span></td>}
                                          <td className={styles.ticketTableAction}>
                                            <SlaOverflowActions
                                              ariaLabel={`Thao tác với ${vm.ticketSlaReadModel.ticketCode}`}
                                              actions={[
                                                {
                                                  key: "controls",
                                                  text: "Điều khiển SLA",
                                                  iconName: "Settings",
                                                  onClick: () => setActivePage("controls"),
                                                },
                                                {
                                                  key: "history",
                                                  text: "Lịch sử sự kiện",
                                                  iconName: "History",
                                                  onClick: () => setActivePage("history"),
                                                },
                                              ]}
                                            />
                                          </td>
                                      </tr>
                                    </tbody>
                                  </table>
                                </div>
            </section>
          )}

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
                                <section className={styles.filterPanel} aria-label={"B\u1ed9 l\u1ecdc SLA Events"}>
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
                                    {events.map((event) => (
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
                                          onClick={(item) => setSelectedEvent(
                                            item as ITicketSlaEvent,
                                          )}
                                        />
                                      </li>
                                    ))}
                                  </ol>
                                )}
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
              value: `${selectedEvent.ticketCode} / ${selectedEvent.projectId}`,
            },
            {
              label: "Actor / thời gian",
              value: `${selectedEvent.actor} / ${selectedEvent.occurredAt.toLocaleString()}`,
            },
            { label: "Chi tiết", value: selectedEvent.detail || "—" },
          ]} />
        )}
      </Modal>
    </>
  );
};

export default SlaEventsSection;
