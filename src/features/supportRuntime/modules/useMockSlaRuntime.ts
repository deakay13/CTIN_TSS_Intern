import * as React from "react";

import {
  createMockSlaPolicyCatalog,
  getMockBusinessCalendars,
  MockSlaCalendarProvider,
} from "@features/supportMock";
import { useMockSlaPolicySnapshot } from "../useMockSlaPolicySnapshot";

/**
 * Owner: feature/sla-management.
 * AI scope: compose SLA mock dependencies here; do not extend the root runtime.
 */
export const useMockSlaRuntime = () => {
  const slaPolicyCatalog = React.useMemo(createMockSlaPolicyCatalog, []);
  const slaPolicies = useMockSlaPolicySnapshot(slaPolicyCatalog);
  const slaCalendarProvider = React.useMemo(
    () => new MockSlaCalendarProvider(getMockBusinessCalendars()),
    [],
  );

  return {
    slaCalendarProvider,
    slaPolicies,
    slaPolicyCatalog,
  };
};

export type MockSlaRuntime = ReturnType<typeof useMockSlaRuntime>;
