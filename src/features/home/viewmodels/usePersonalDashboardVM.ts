import * as React from "react";
import type { IWorklog } from "@features/reports";
import WorklogService from "@features/reports/services/WorklogService";
import type { IWorklogScopeInfo } from "@features/reports/services/WorklogService";
import type { IHomeWeekRange, IHomeEffortBreakdown } from "../models/IHomeDashboard";
import { EMPTY_EFFORT_BREAKDOWN } from "../constants/homeDashboard.constants";
import { safeAction } from "@core/helper";

export const usePersonalDashboardVM = (
  worklogService: WorklogService,
  email: string,
  selectedPeriod: IHomeWeekRange
) => {
  const [personalEffort, setPersonalEffort] = React.useState(0);
  const [effortBreakdown, setEffortBreakdown] = React.useState<IHomeEffortBreakdown>(
    EMPTY_EFFORT_BREAKDOWN
  );
  const [effortError, setEffortError] = React.useState<string | null>(null);

  const loadPersonalData = React.useCallback(
    async (
      requestId: number,
      currentRequestIdRef: React.RefObject<number>,
      scopeInfo: IWorklogScopeInfo
    ): Promise<IWorklog[]> => {
      if (!email || !scopeInfo) return [];

      setEffortError(null);
      const { startWeek, endWeek, year } = selectedPeriod;

      const res = await safeAction<IWorklog[]>(
        () =>
          worklogService.getWorklogsByWeekRange(startWeek, endWeek, year, email, {
            ...scopeInfo,
            scope: "own",
          }),
        "Tải dữ liệu personal worklog"
      );

      if (currentRequestIdRef.current !== requestId) return [];

      if (res.success) {
        const logs = res.data as IWorklog[];
        let total = 0;
        const breakdown: IHomeEffortBreakdown = {
          Project: 0,
          Learning: 0,
          Seminar: 0,
          Other: 0,
          Total: 0,
        };

        logs.forEach((worklog: any) => {
          total += worklog.effort;
          if (
            worklog.activityType &&
            breakdown[worklog.activityType as keyof IHomeEffortBreakdown] !== undefined
          ) {
            breakdown[worklog.activityType as keyof IHomeEffortBreakdown] += worklog.effort;
          } else {
            breakdown.Other += worklog.effort;
          }
        });

        breakdown.Total = total;
        setPersonalEffort(total);
        setEffortBreakdown(breakdown);
        return logs;
      } else {
        setEffortError(res.error);
        return [];
      }
    },
    [email, selectedPeriod, worklogService]
  );

  return {
    personalEffort,
    effortBreakdown,
    effortError,
    setPersonalEffort,
    setEffortBreakdown,
    setEffortError,
    loadPersonalData,
  };
};

export default usePersonalDashboardVM;
