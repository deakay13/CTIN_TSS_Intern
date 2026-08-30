import * as React from "react";
import { useSearchParams } from "react-router-dom";

import { PageState } from "@core/ui/page/PageState";
import { useToast } from "@core/ui/Toast";

import { SLA_SECTION_META, type SlaSection } from "../components/layout/SlaSectionNavigation";
import {
  SlaCalendarsSection,
  CalendarExceptionsSection,
  SlaDefinitionsSection,
  SlaEventsSection,
  SlaMappingsSection,
  SlaWarningsSection,
} from "../components/sections";
import type { ISlaAdministrationViewModel } from "../viewmodels/useSlaAdministrationVM";
import styles from "../styles/SlaManagementPage.module.scss";

export interface ISlaManagementPageProps {
  viewModel: ISlaAdministrationViewModel;
}

export const SlaManagementPage: React.FC<ISlaManagementPageProps> = ({
  viewModel,
}) => {
  const vm = viewModel;
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const requestedSection = searchParams.get("section") as SlaSection | null;
  const active: SlaSection = requestedSection && requestedSection in SLA_SECTION_META ? requestedSection : "definitions";
  const lastToastError = React.useRef<string>();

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
        <main
          aria-label={`${active} SLA table`}
          className={styles.content}
          id={`sla-panel-${active}`}
          role="tabpanel"
        >
          <header className={styles.sectionHeader}>
            <div>
              <h2>{SLA_SECTION_META[active].label}</h2>
              <p>{SLA_SECTION_META[active].description}</p>
            </div>
          </header>
          {active === "definitions" && <SlaDefinitionsSection vm={vm} />}
          {active === "mappings" && <SlaMappingsSection vm={vm} />}
          {active === "calendars" && <SlaCalendarsSection vm={vm} />}
          {active === "calendarExceptions" && <CalendarExceptionsSection vm={vm} />}
          {active === "warnings" && <SlaWarningsSection vm={vm} />}
          {active === "events" && <SlaEventsSection vm={vm} />}
        </main>
      </div>
    </section>
  );
};
