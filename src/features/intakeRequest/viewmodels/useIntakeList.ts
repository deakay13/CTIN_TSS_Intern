import * as React from "react";
import { useDebounce } from "@core/hooks/useDebounce";
import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type { IIntakeFilter, IIntakeIntegrationLog, IIntakeRequest, IntakeRequestFilterStatus } from "../models/IIntakeRequest";
import type IntakeService from "../services/IntakeService";
import type { IIntakeNotificationSummary } from "../services/IntakeService";
import { IntakeFilterHelper } from "../helpers/IntakeFilterHelper";
import { hasCreatedTicket, isActionableIntake, isNeedsReviewIntake } from "../helpers/intakeStatus";
import { intakeDiagnosticError, intakeDiagnosticFilter, logIntakeDiagnostic, nextIntakeDiagnosticId } from "../helpers/intakeDiagnostics";


export function useIntakeList(service: IntakeService) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const [requests, setRequests] = React.useState<readonly IIntakeRequest[]>([]);
  const [allRawRequests, setAllRawRequests] = React.useState<readonly IIntakeRequest[]>([]);
  const [integrationLogs, setIntegrationLogs] = React.useState<readonly IIntakeIntegrationLog[]>([]);
  const [summary, setSummary] = React.useState<IIntakeNotificationSummary>({
    totalPending: 0,
    criticalCount: 0,
    activeAlerts: [],
    activeNotifications: [],
    unrepliedNotifications: [],
  });

  const [selectedStatus, setSelectedStatus] = React.useState<IntakeRequestFilterStatus>("All");
  const [selectedSource, setSelectedSource] = React.useState<TicketSource | "All">("All");
  const [selectedLevel, setSelectedLevel] = React.useState<string | "All">("All");
  const [dateRange, setDateRange] = React.useState<[Date | null, Date | null]>([null, null]);
  const [searchKeyword, setSearchKeyword] = React.useState("");
  const debouncedKeyword = useDebounce(searchKeyword, 300);

  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(6);

  const activeFilter = React.useMemo<IIntakeFilter>(() => ({
    status: selectedStatus,
    source: selectedSource,
    level: selectedLevel,
    keyword: debouncedKeyword,
    fromDate: dateRange[0]?.toISOString(),
    toDate: dateRange[1]?.toISOString(),
  }), [selectedStatus, selectedSource, selectedLevel, debouncedKeyword, dateRange]);

  React.useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      if (width >= 1700) setPageSize(12); // 4 columns x 3 rows
      else if (width > 1440) setPageSize(9); // 3 columns x 3 rows
      else if (width > 768) setPageSize(8); // 2 columns x 4 rows
      else setPageSize(5); // 1 column x 5 rows
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const totalPages = React.useMemo(() => {
    return Math.max(1, Math.ceil(requests.length / pageSize));
  }, [requests.length, pageSize]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [selectedStatus, selectedSource, selectedLevel, debouncedKeyword, dateRange]);

  const paginatedRequests = React.useMemo(() => {
    const activePage = Math.min(currentPage, totalPages);
    const start = (activePage - 1) * pageSize;
    return requests.slice(start, start + pageSize);
  }, [requests, currentPage, totalPages, pageSize]);

  const loadData = React.useCallback(async () => {
    const viewLoadId = nextIntakeDiagnosticId();
    const startedAt = Date.now();
    logIntakeDiagnostic("view_load_start", { viewLoadId, filters: intakeDiagnosticFilter(activeFilter) });
    setIsLoading(true);
    setError(undefined);
    try {
      // Fetch the full unfiltered list once and derive the filtered view plus
      // the notification summary from it locally, instead of asking the
      // repository (SharePoint + bridge) for the same data three times.
      const [rawData, logs] = await Promise.all([
        service.fetchIntakeRequests({ status: "All" }),
        service.fetchIntegrationLogs(),
      ]);
      const data = IntakeFilterHelper.filterList(rawData, activeFilter);
      const notifSummary = await service.getNotificationSummary(rawData);

      setRequests(data);
      setAllRawRequests(rawData);
      setSummary(notifSummary);
      setIntegrationLogs(logs);
      logIntakeDiagnostic("view_load_complete", { viewLoadId, rawCount: rawData.length, visibleCount: data.length,
        integrationLogCount: logs.length, durationMs: Date.now() - startedAt });
    } catch (err) {
      logIntakeDiagnostic("view_load_failure", { viewLoadId, error: intakeDiagnosticError(err), durationMs: Date.now() - startedAt });
      setError(err instanceof Error ? err.message : "Không thể tải danh sách tiếp nhận.");
    } finally {
      setIsLoading(false);
    }
  }, [service, activeFilter]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const statusCounts = React.useMemo(() => {
    const all = allRawRequests.length;
    const confirmedPendingCount = allRawRequests.filter((r) => isActionableIntake(r)).length;
    const ticketCreatedCount = allRawRequests.filter((r) => hasCreatedTicket(r)).length;
    const rejectedCount = allRawRequests.filter((r) => r.status === "Rejected").length;
    const duplicateCount = allRawRequests.filter((r) => r.status === "Duplicate").length;

    // Cần bổ sung thông tin (Thiếu khách hàng, dự án, thiết bị, serial)
    const needsInfoCount = allRawRequests.filter((r) => {
      if (!isActionableIntake(r)) return false;
      return !r.suggestedCustomerId || !r.suggestedProjectId || !r.suggestedDeviceId || !r.suggestedSerial;
    }).length;

    // Chưa phản hồi Email (Đã tạo ticket nhưng chưa gửi mail)
    const unrepliedCount = allRawRequests.filter((r) =>
      hasCreatedTicket(r) && !r.isReplied
    ).length;

    // INT-EMAIL-02: items waiting for manual review in the "Chờ xem xét" tab
    const needsReviewCount = allRawRequests.filter((r) =>
      isNeedsReviewIntake(r)
    ).length;

    return {
      all,
      confirmedPending: confirmedPendingCount,
      ticketCreated: ticketCreatedCount,
      rejected: rejectedCount,
      duplicate: duplicateCount,
      needsInfo: needsInfoCount,
      unreplied: unrepliedCount,
      needsReview: needsReviewCount,
    };
  }, [allRawRequests]);


  const resetFilters = () => {
    setSelectedStatus("All");
    setSelectedSource("All");
    setSelectedLevel("All");
    setDateRange([null, null]);
    setSearchKeyword("");
    setCurrentPage(1);
  };

  const updateRequestItemLocally = React.useCallback(async (updated: IIntakeRequest): Promise<void> => {
    const updatedRawRequests = allRawRequests.map((item) => (
      item.id === updated.id ? updated : item
    ));
    const updatedSummary = await service.getNotificationSummary(updatedRawRequests);

    setAllRawRequests(updatedRawRequests);
    setRequests(IntakeFilterHelper.filterList(updatedRawRequests, activeFilter));
    setSummary(updatedSummary);
  }, [allRawRequests, activeFilter, service]);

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
    selectedLevel,
    setSelectedLevel,
    dateRange,
    setDateRange,
    searchKeyword,
    setSearchKeyword,
    resetFilters,
    loadData,
    updateRequestItemLocally
  };
}
