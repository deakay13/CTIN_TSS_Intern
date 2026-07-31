import * as React from "react";
import { Icon } from "@fluentui/react";

import { InlineAlert } from "@core/ui/InlineAlert";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import type { ISupportAccess } from "@features/supportAccess";

import {
  SLA_SECTION_META,
  SlaSectionNavigation,
  type SlaSection,
} from "../components/layout/SlaSectionNavigation";
import {
  SlaCalendarsSection,
  SlaDefinitionsSection,
  SlaEventsSection,
  SlaMappingsSection,
  SlaWarningsSection,
} from "../components/sections";
import type { ISlaAdministrationDataSource } from "../models/ISlaAdministrationDataSource";
import { useSlaAdministrationVM } from "../viewmodels/useSlaAdministrationVM";
import styles from "./SlaManagementPage.module.scss";

export interface ISlaManagementPageProps {
  actor: ISupportAccess;
  dataSource: ISlaAdministrationDataSource;
}

export const SlaManagementPage: React.FC<ISlaManagementPageProps> = ({
  actor,
  dataSource,
}) => {
  const vm = useSlaAdministrationVM(actor, dataSource);
  const [active, setActive] = React.useState<SlaSection>("definitions");
  const counts: Readonly<Record<SlaSection, number>> = {
    definitions: vm.policies.length,
    mappings: vm.mappings.length,
    calendars: vm.calendars.length,
    warnings: vm.warnings.length,
    events: vm.ticketSlaReadModel.events.length,
  };

  if (vm.isLoading) {
    return (
      <PageLayout
        description="Quản trị policy, calendar, mapping, cảnh báo và vòng đời Ticket SLA."
        title="Chính sách SLA"
      >
        <PageState kind="loading" message="Đang tải dữ liệu SLA..." />
      </PageLayout>
    );
  }

  if (vm.error && vm.ticketSla.snapshot.ticketId === 0) {
    return (
      <PageLayout
        description="Quản trị policy, calendar, mapping, cảnh báo và vòng đời Ticket SLA."
        title="Chính sách SLA"
      >
        <PageState kind="error" message={vm.error} />
      </PageLayout>
    );
  }

  return (
    <PageLayout
      description="Quản trị policy, calendar, mapping, cảnh báo và vòng đời Ticket SLA."
      title="Chính sách SLA"
    >
      <div className={styles.shell}>
        <SlaSectionNavigation
          active={active}
          counts={counts}
          onChange={setActive}
        />
        <main
          aria-labelledby={`sla-title-${active}`}
          className={styles.content}
          id={`sla-panel-${active}`}
          role="tabpanel"
        >
          <header className={styles.contextBar}>
            <span>
              TSS <b>/</b> Admin <b>/</b> <strong>SLA</strong>
            </span>
            <span className={styles.actorBadge}>
              <Icon iconName="Contact" aria-hidden="true" />
              {vm.commandActor.displayName} · {vm.commandActor.role}
            </span>
          </header>

          <div className={styles.sectionHeader}>
            <div>
              <span className={styles.eyebrow}>SLA MANAGEMENT</span>
              <h2 id={`sla-title-${active}`}>
                {SLA_SECTION_META[active].label}
              </h2>
              <p>{SLA_SECTION_META[active].description}</p>
            </div>
            <span className={styles.resultCount}>
              {counts[active]} bản ghi
            </span>
          </div>

          {vm.error && (
            <InlineAlert message={vm.error} type="error" />
          )}

          {active === "definitions" && (
            <SlaDefinitionsSection vm={vm} />
          )}
          {active === "mappings" && (
            <SlaMappingsSection vm={vm} />
          )}
          {active === "calendars" && (
            <SlaCalendarsSection vm={vm} />
          )}
          {active === "warnings" && (
            <SlaWarningsSection vm={vm} />
          )}
          {active === "events" && (
            <SlaEventsSection vm={vm} />
          )}
        </main>
      </div>
    </PageLayout>
  );
};
