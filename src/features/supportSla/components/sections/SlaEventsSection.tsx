import * as React from "react";
import { ActionButton, ViewButton } from "@core/ui/buttons";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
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
                                <div className={styles.ticketTableWrap}>
                                  <table className={styles.ticketTable}>
                                    <caption>Thông tin ticket và SLA</caption>
                                    <thead>
                                      <tr>
                                        <th scope="col">Ticket</th>
                                        <th scope="col">Project</th>
                                        <th scope="col">Severity</th>
                                        <th scope="col">SLA snapshot</th>
                                        <th scope="col">CreatedAt</th>
                                        <th scope="col">Response due</th>
                                        <th scope="col">Resolution due</th>
                                        <th scope="col">Trạng thái</th>
                                        <th scope="col" className={styles.ticketTableAction}>Thao tác</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      <tr>
                                        <td><strong>{vm.ticketSlaReadModel.ticketCode}</strong></td>
                                        <td>{vm.ticketSla.snapshot.projectId || "—"}</td>
                                        <td>{vm.ticketSla.snapshot.severity}</td>
                                        <td>
                                          {vm.ticketSlaReadModel.policyCode || "Not configured"}
                                          <small>v{vm.ticketSlaReadModel.policyVersion || "—"}</small>
                                        </td>
                                        <td>{vm.ticketSla.snapshot.createdAt.toLocaleString()}</td>
                                        <td>{vm.ticketSlaReadModel.targets.find((target) => target.target === "response")?.dueAt.toLocaleString() || "—"}</td>
                                        <td>{vm.ticketSlaReadModel.targets.find((target) => target.target === "resolution")?.dueAt.toLocaleString() || "—"}</td>
                                        <td><span className={styles.statusPill}>{slaStateLabel(vm.ticketSlaReadModel.state)}</span></td>
                                        <td className={styles.ticketTableAction}>
                                          <div className={styles.ticketTableActions}>
                                            <ActionButton iconName="Settings" label="Điều khiển" onClick={() => setActivePage("controls")} variant="ghost" />
                                            <ActionButton iconName="History" label="Lịch sử" onClick={() => setActivePage("history")} variant="ghost" />
                                          </div>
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
                    <ActionButton iconName="Play" label="Chạy SLA monitor" onClick={() => runTicketCommand(vm.monitorTicket, "SLA monitor đã cập nhật trạng thái.")} variant="ghost" />
                    <ActionButton disabled={!!vm.ticketSla.snapshot.actuals.firstResponseAt} iconName="CheckMark" label={vm.ticketSla.snapshot.actuals.firstResponseAt ? "First response đã ghi" : "Ghi first response"} onClick={() => runTicketCommand(vm.recordFirstResponse, "Đã ghi first response.")} variant="ghost" />
                    <ActionButton disabled={!!vm.ticketSla.snapshot.actuals.resolvedAt} iconName="Completed" label={vm.ticketSla.snapshot.actuals.resolvedAt ? "Ticket đã resolved" : "Resolve ticket"} onClick={() => runTicketCommand(vm.resolveTicket, "Đã ghi resolved milestone.")} variant="full" />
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

                                {!events.length ? (
                                  <InlineAlert
                                    message="Không có event phù hợp bộ lọc."
                                    type="info"
                                  />
                                ) : (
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
