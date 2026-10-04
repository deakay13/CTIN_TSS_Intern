import * as React from "react";

import {
  createMockSlaPolicyCatalog,
  getMockBusinessCalendars,
  MockSlaAdministrationDataSource,
  MockSlaCalendarProvider,
} from "@features/supportMock";
import type {
  ISlaAdministrationDataSource,
  ISlaPolicy,
  ISlaPolicyCatalog,
} from "@features/supportSla";
import type { SlaTicketGatewayAdapter, SlaTicketResolutionFacade } from "@features/supportSla";
import { useMockSlaPolicySnapshot } from "../useMockSlaPolicySnapshot";

export interface ISlaRuntime {
  slaCalendarProvider: MockSlaCalendarProvider;
  slaAdministrationDataSource: ISlaAdministrationDataSource;
  slaPolicies: readonly ISlaPolicy[];
  slaPolicyCatalog: ISlaPolicyCatalog;
  slaTicketFacade?: SlaTicketResolutionFacade;
  slaTicketGateway?: SlaTicketGatewayAdapter;
  resolvePrimaryTeamLeadEmails?(teamId: number): Promise<readonly { email: string; displayName?: string }[]>;
}

/**
 * Owner: feature/sla-management.
 * AI scope: compose SLA mock dependencies here; do not extend the root runtime.
 */
export const useMockSlaRuntime = (): ISlaRuntime => {
  const slaPolicyCatalog = React.useMemo(createMockSlaPolicyCatalog, []);
  const slaAdministrationDataSource = React.useMemo(
    () => new MockSlaAdministrationDataSource(slaPolicyCatalog),
    [slaPolicyCatalog],
  );
  const slaPolicies = useMockSlaPolicySnapshot(slaPolicyCatalog);
  const slaCalendarProvider = React.useMemo(
    () => new MockSlaCalendarProvider(getMockBusinessCalendars()),
    [],
  );

  return {
    slaCalendarProvider,
    slaAdministrationDataSource,
    slaPolicies,
    slaPolicyCatalog,
  };
};

export type MockSlaRuntime = ReturnType<typeof useMockSlaRuntime>;
