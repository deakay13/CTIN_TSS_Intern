import * as React from "react";

import { ActionButton, ViewButton } from "@core/ui/buttons";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { Modal } from "@core/ui/Modal";
import { SearchBox } from "@core/ui/SearchBox";
import { useToast } from "@core/ui/Toast";

import type {
  ITicketSlaEvent,
  TicketSlaLifecycleState,
} from "../../models/ITicketSlaLifecycle";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaStateLabel } from "../SlaUiLabels";
import { SlaControlPanel } from "../events/SlaControlPanel";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import styles from "../../pages/SlaManagementPage.module.scss";

const FILTER_STATES: TicketSlaLifecycleState[] = [
  "OnTrack", "Warning", "AtRisk", "Breached",
  "Met", "Paused", "NotConfigured",
];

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

  return (
    <>
      <SlaMetricStrip metrics={[
        {
          label: "Ticket / CreatedAt",
          value: vm.ticketSlaReadModel.ticketCode,
          detail: vm.ticketSla.snapshot.createdAt.toLocaleString(),
        },
        {
          label: "Project / Severity",
          value: `${vm.ticketSla.snapshot.projectId} \u00b7 ${vm.ticketSla.snapshot.severity}`,
        },
        {
          label: "Policy snapshot",
          value: vm.ticketSlaReadModel.policyCode || "Not Configured",
          detail: `Version ${vm.ticketSlaReadModel.policyVersion || "\u2014"}`,
        },
        {
          label: "Tr\u1ea1ng th\u00e1i",
          value: slaStateLabel(vm.ticketSlaReadModel.state),
          detail: `${vm.ticketSlaReadModel.calendarName || "\u2014"} \u00b7 ${vm.ticketSlaReadModel.timeZone || "\u2014"}`,
          tone: vm.ticketSlaReadModel.state === "Breached"
            ? "danger"
            : vm.ticketSlaReadModel.state === "OnTrack" ||
              vm.ticketSlaReadModel.state === "Met"
              ? "success"
              : "warning",
        },
      ]} />

      {vm.ticketSlaReadModel.state === "NotConfigured" && (
        <InlineAlert
          message="Không tìm thấy Project Mapping hoặc SLA mặc định. Hãy kiểm tra danh mục Project Mapping."
          type="warning"
        />
      )}

      <SlaControlPanel vm={vm} />

      <div className={styles.actions}>
        <ActionButton
          iconName="Play"
          label="Chạy SLA monitor"
          onClick={() => runTicketCommand(
            vm.monitorTicket,
            "SLA monitor đã cập nhật trạng thái.",
          )}
          variant="ghost"
        />
        <ActionButton
          disabled={!!vm.ticketSla.snapshot.actuals.firstResponseAt}
          iconName="CheckMark"
          label={vm.ticketSla.snapshot.actuals.firstResponseAt
            ? "First response đã ghi"
            : "Ghi first response"}
          onClick={() => runTicketCommand(
            vm.recordFirstResponse,
            "Đã ghi first response.",
          )}
          variant="ghost"
        />
        <ActionButton
          disabled={!!vm.ticketSla.snapshot.actuals.resolvedAt}
          iconName="Completed"
          label={vm.ticketSla.snapshot.actuals.resolvedAt
            ? "Ticket đã resolved"
            : "Resolve ticket"}
          onClick={() => runTicketCommand(
            vm.resolveTicket,
            "Đã ghi resolved milestone.",
          )}
          variant="full"
        />
      </div>

      <div className={styles.targetGrid}>
        {vm.ticketSlaReadModel.targets.map((target) => (
          <article key={target.target}>
            <small>{target.target}</small>
            <strong>
              {Math.max(0, target.remainingMinutes)} phút còn lại
            </strong>
            <span>
              {slaStateLabel(target.state)} · Due {target.dueAt.toLocaleString()}
            </span>
          </article>
        ))}
      </div>

      <section className={styles.filterPanel} aria-label={"B\u1ed9 l\u1ecdc SLA Events"}>
        <div className={styles.filters}>
          <SearchBox
          placeholder="Tìm ticket, actor, detail..."
          value={keyword}
          onChange={setKeyword}
        />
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
