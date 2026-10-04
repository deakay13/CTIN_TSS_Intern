import * as React from "react";
import { useSearchParams } from "react-router-dom";

import { useIsMobile } from "@core/hooks";
import { ActionButton } from "@core/ui/buttons";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { useToast } from "@core/ui/Toast";
import { InlineAlert } from "@core/ui/InlineAlert";

import {
  SLA_SECTION_META,
  type SlaSection,
} from "../components/layout/SlaSectionNavigation";
import { SlaMetricStrip } from "../components/layout/SlaMetricStrip";
import { useSlaSectionMetrics } from "../hooks/useSlaSectionMetrics";
import {
  SlaCalendarsSection,
  CalendarExceptionsSection,
  SlaDefinitionsSection,
  SlaEventsSection,
  SlaMappingsSection,
  SlaWarningsSection,
} from "../components/sections";
import {
  matchesSlaTicketQueue,
  type SlaTicketQueueFilter,
} from "../components/sections/SlaEventsSection";
import type { ISlaAdministrationViewModel } from "../viewmodels/useSlaAdministrationVM";
import styles from "../styles/SlaManagementPage.module.scss";

export interface ISlaManagementPageProps {
  viewModel: ISlaAdministrationViewModel;
}

const TICKET_QUEUE_METRICS = [
  { id: "all", label: "Tất cả", tone: "info", icon: "Ticket" },
  { id: "my_tickets", label: "Phiếu của tôi", tone: "primary", icon: "Contact" },
  { id: "in_progress", label: "Đang xử lý", tone: "warning", icon: "Sync" },
  { id: "resolved", label: "Đã xử lý", tone: "success", icon: "Completed" },
  { id: "waiting", label: "Đang chờ", tone: "neutral", icon: "Clock" },
  { id: "cancelled", label: "Đã huỷ", tone: "danger", icon: "Cancel" },
  { id: "closed", label: "Đã đóng", tone: "neutral", icon: "Lock" },
] as const;

const SlaTicketQueueNavigation: React.FC<{
  active: SlaTicketQueueFilter;
  metrics: ReadonlyArray<{ id: SlaTicketQueueFilter; label: string; value: number }>;
  onChange: (queue: SlaTicketQueueFilter) => void;
}> = ({ active, metrics, onChange }) => (
  <nav aria-label="Danh mục phiếu SLA" className={styles.categoryTabs}>
    <div className={styles.categoryTabsNav} role="tablist">
      {metrics.map((metric) => {
        const isActive = active === metric.id;
        return (
          <button
            aria-controls="sla-panel-events"
            aria-selected={isActive}
            className={isActive ? styles.categoryTabActive : styles.categoryTab}
            id={`sla-queue-tab-${metric.id}`}
            key={metric.id}
            onClick={() => onChange(metric.id)}
            role="tab"
            type="button"
          >
            <span>{metric.label}</span>
            <span className={styles.queueCountBadge}>{metric.value}</span>
          </button>
        );
      })}
    </div>
  </nav>
);

export const SlaManagementPage: React.FC<ISlaManagementPageProps> = ({
  viewModel,
}) => {
  const vm = viewModel;
  const isMobile = useIsMobile();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSection = searchParams.get("section") as SlaSection | null;
  const active: SlaSection = requestedSection && requestedSection in SLA_SECTION_META ? requestedSection : "definitions";
  const [showNotificationLog, setShowNotificationLog] = React.useState(false);
  const [ticketQueueFilter, setTicketQueueFilter] = React.useState<SlaTicketQueueFilter>("all");
  const lastToastError = React.useRef<string>();

  React.useEffect(() => {
    if (active !== "events") setShowNotificationLog(false);
  }, [active]);

  const handleSectionChange = React.useCallback(
    (section: SlaSection): void => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("section", section);
        return next;
      });
    },
    [setSearchParams],
  );

  const handleTicketQueueChange = React.useCallback((queue: SlaTicketQueueFilter): void => {
    setTicketQueueFilter(queue);
    setShowNotificationLog(false);
    handleSectionChange("events");
  }, [handleSectionChange]);

  React.useEffect(() => {
    if (!vm.error) {
      lastToastError.current = undefined;
      return;
    }
    if (lastToastError.current !== vm.error) {
      toast.error(vm.error);
      lastToastError.current = vm.error;
    }
  }, [toast, vm.error]);
  if (vm.error && vm.ticketSla.snapshot.ticketId === 0) {
    return (
      <PageLayout
        title={SLA_SECTION_META[active].label}
        description={SLA_SECTION_META[active].description}
      >
        <section className={styles.workspace} aria-label="Quản trị SLA">
          <div className={styles.stateSurface}>
            <PageState
              kind="error"
              message={vm.error}
              action={{ label: "Thử lại", onClick: () => { void vm.reload(); } }}
            />
          </div>
        </section>
      </PageLayout>
    );
  }

  const metrics = useSlaSectionMetrics(active, vm, active === "events" && showNotificationLog);
  const queueMetrics = React.useMemo(() => TICKET_QUEUE_METRICS.map((metric) => ({
    ...metric,
    value: vm.ticketSlaItems.filter(({ aggregate }) =>
      matchesSlaTicketQueue(aggregate.snapshot, metric.id, vm.commandActor.id)).length,
  })), [vm.commandActor.id, vm.ticketSlaItems]);

  return (
    <PageLayout
      title={SLA_SECTION_META[active].label}
      description={SLA_SECTION_META[active].description}
      actions={!isMobile && (
        <div className={styles.headerActions}>
          <ActionButton
            aria-label="Tải lại dữ liệu SLA"
            iconName="Refresh"
            label="Làm mới"
            onClick={() => { void vm.reload(); }}
            variant="ghost"
            loading={vm.isLoading}
            disabled={vm.isLoading}
          />
        </div>
      )}
    >
      <section className={styles.workspace} aria-label="Quản trị SLA">
        <h1 className={styles.visuallyHidden}>Quản trị SLA</h1>
        {vm.error && <InlineAlert type="error" message={vm.error} />}
        <SlaMetricStrip metrics={metrics} />
        <div className={styles.shell}>
          {active === "events" && (
            <SlaTicketQueueNavigation
              active={ticketQueueFilter}
              metrics={queueMetrics}
              onChange={handleTicketQueueChange}
            />
          )}
          <main
            aria-label={`${active} SLA table`}
            className={styles.content}
            id={`sla-panel-${active}`}
            role="tabpanel"
          >
            {active === "definitions" && <SlaDefinitionsSection vm={vm} />}
            {active === "mappings" && <SlaMappingsSection vm={vm} />}
            {active === "calendars" && <SlaCalendarsSection vm={vm} />}
            {active === "calendarExceptions" && <CalendarExceptionsSection vm={vm} />}
            {active === "warnings" && <SlaWarningsSection vm={vm} />}
            {active === "events" && (
              <SlaEventsSection
                onNotificationLogChange={setShowNotificationLog}
                queueFilter={ticketQueueFilter}
                showNotificationLog={showNotificationLog}
                vm={vm}
              />
            )}
          </main>
        </div>
      </section>
    </PageLayout>
  );
};
