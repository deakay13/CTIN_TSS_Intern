import * as React from "react";
import { Icon } from "@fluentui/react";

import { InlineAlert } from "@core/ui/InlineAlert";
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
      <section className={styles.workspace} aria-label="Quản trị SLA">
        <div className={styles.stateSurface}>
          <PageState kind="loading" message="Đang tải dữ liệu SLA..." />
        </div>
      </section>
    );
  }

  if (vm.error && vm.ticketSla.snapshot.ticketId === 0) {
    return (
      <section className={styles.workspace} aria-label="Quản trị SLA">
        <div className={styles.stateSurface}>
          <PageState kind="error" message={vm.error} />
        </div>
      </section>
    );
  }

  return (
    <section className={styles.workspace} aria-label="Quản trị SLA">
      <h1 className={styles.visuallyHidden}>Quản trị SLA</h1>
      <div className={styles.shell}>
        <SlaSectionNavigation active={active} onChange={setActive} />
        <main
          aria-labelledby={`sla-title-${active}`}
          className={styles.content}
          id={`sla-panel-${active}`}
          role="tabpanel"
        >
          <div className={styles.sectionHeader}>
            <div>
              <span className={styles.eyebrow}>SLA MANAGEMENT</span>
              <h2 id={`sla-title-${active}`}>
                {SLA_SECTION_META[active].label}
              </h2>
              <p>{SLA_SECTION_META[active].description}</p>
            </div>
            <div className={styles.sectionMeta}>
              <span className={styles.actorBadge}>
                <Icon iconName="Contact" aria-hidden="true" />
                {vm.commandActor.displayName} · {vm.commandActor.role}
              </span>
              <span className={styles.resultCount}>
                {counts[active]} bản ghi
              </span>
            </div>
          </div>

          {vm.error && <InlineAlert message={vm.error} type="error" />}

          {active === "definitions" && <SlaDefinitionsSection vm={vm} />}
          {active === "mappings" && <SlaMappingsSection vm={vm} />}
          {active === "calendars" && <SlaCalendarsSection vm={vm} />}
          {active === "warnings" && <SlaWarningsSection vm={vm} />}
          {active === "events" && <SlaEventsSection vm={vm} />}
        </main>
      </div>
    </section>
  );
};
