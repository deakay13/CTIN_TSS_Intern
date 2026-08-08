import * as React from "react";
import { useDebounce } from "@core/hooks/useDebounce";
import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type { IIntakeFilter, IIntakeIntegrationLog, IIntakeRequest, IntakeRequestStatus } from "../models/IIntakeRequest";
import type IntakeService from "../services/IntakeService";
import type { IIntakeNotificationSummary } from "../services/IntakeService";

export function useIntakeList(service: IntakeService) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const [requests, setRequests] = React.useState<readonly IIntakeRequest[]>([]);
  const [allRawRequests, setAllRawRequests] = React.useState<readonly IIntakeRequest[]>([]);
  const [integrationLogs, setIntegrationLogs] = React.useState<readonly IIntakeIntegrationLog[]>([]);
  const [summary, setSummary] = React.useState<IIntakeNotificationSummary>({
    totalNew: 0,
    criticalCount: 0,
    activeAlerts: [],
    activeNotifications: [],
  });

  const [selectedStatus, setSelectedStatus] = React.useState<IntakeRequestStatus | "All">("All");
  const [selectedSource, setSelectedSource] = React.useState<TicketSource | "All">("All");
  const [selectedSeverity, setSelectedSeverity] = React.useState<TicketSeverity | "All">("All");
  const [fromDate, setFromDate] = React.useState<string | undefined>(undefined);
  const [toDate, setToDate] = React.useState<string | undefined>(undefined);
  const [searchKeyword, setSearchKeyword] = React.useState("");
  const debouncedKeyword = useDebounce(searchKeyword, 300);

  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(100);

  const totalPages = React.useMemo(() => {
    return Math.max(1, Math.ceil(requests.length / pageSize));
  }, [requests.length, pageSize]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [selectedStatus, selectedSource, selectedSeverity, debouncedKeyword, fromDate, toDate]);

  const paginatedRequests = React.useMemo(() => {
    const activePage = Math.min(currentPage, totalPages);
    const start = (activePage - 1) * pageSize;
    return requests.slice(start, start + pageSize);
  }, [requests, currentPage, totalPages, pageSize]);

  const loadData = React.useCallback(async () => {
    setIsLoading(true);
    setError(undefined);
    try {
      const filter: IIntakeFilter = {
        status: selectedStatus,
        source: selectedSource,
        severity: selectedSeverity,
        keyword: debouncedKeyword,
        fromDate,
        toDate,
      };
      const [data, rawData, notifSummary, logs] = await Promise.all([
        service.fetchIntakeRequests(filter),
        service.fetchIntakeRequests({ status: "All" }),
        service.getNotificationSummary(),
        service.fetchIntegrationLogs(),
      ]);

      const sortIntake = (arr: readonly IIntakeRequest[]) => {
        return [...arr].sort((a, b) => {
          const isNewA = /new|mới/i.test(a.status) ? 1 : 0;
          const isNewB = /new|mới/i.test(b.status) ? 1 : 0;
          if (isNewA !== isNewB) return isNewB - isNewA;
          
          const timeA = new Date(a.receivedAt).getTime();
          const timeB = new Date(b.receivedAt).getTime();
          if (!isNaN(timeA) && !isNaN(timeB) && timeA !== timeB) return timeB - timeA;
          
          return b.id - a.id;
        });
      };

      setRequests(sortIntake(data));
      setAllRawRequests(rawData);
      setSummary(notifSummary);
      setIntegrationLogs(logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải danh sách tiếp nhận.");
    } finally {
      setIsLoading(false);
    }
  }, [service, selectedStatus, selectedSource, selectedSeverity, debouncedKeyword, fromDate, toDate]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const statusCounts = React.useMemo(() => {
    const all = allRawRequests.length;
    const newCount = allRawRequests.filter((r) => /new|mới/i.test(r.status)).length;
    const inReviewCount = allRawRequests.filter((r) => /inreview|in_review|processing|acknowledged|đang xem xét|đang xử lý/i.test(r.status)).length;
    const confirmedCount = allRawRequests.filter((r) => /confirmed|confirm|converted|ticket/i.test(r.status)).length;
    const rejectedCount = allRawRequests.filter((r) => /reject|từ chối/i.test(r.status)).length;
    const duplicateCount = allRawRequests.filter((r) => /duplicate|trùng lặp/i.test(r.status)).length;
    return {
      all,
      new: newCount,
      inReview: inReviewCount,
      confirmed: confirmedCount,
      rejected: rejectedCount,
      duplicate: duplicateCount,
    };
  }, [allRawRequests]);

  const resetFilters = () => {
    setSelectedStatus("All");
    setSelectedSource("All");
    setSelectedSeverity("All");
    setFromDate(undefined);
    setToDate(undefined);
    setSearchKeyword("");
    setCurrentPage(1);
  };

  const updateRequestItemLocally = (updated: IIntakeRequest) => {
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  return {
    isLoading,
    error,
    setError,
    requests,
    allRawRequests,
    paginatedRequests,
    totalItems: requests.length,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
    summary,
    integrationLogs,
    selectedStatus,
    setSelectedStatus,
    statusCounts,
    selectedSource,
    setSelectedSource,
    selectedSeverity,
    setSelectedSeverity,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    searchKeyword,
    setSearchKeyword,
    resetFilters,
    loadData,
    updateRequestItemLocally
  };
}
