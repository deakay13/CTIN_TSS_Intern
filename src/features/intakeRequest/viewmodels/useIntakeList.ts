import * as React from "react";
import { useDebounce } from "@core/hooks/useDebounce";
import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type { IIntakeFilter, IIntakeIntegrationLog, IIntakeRequest, IntakeRequestStatus } from "../models/IIntakeRequest";
import type IntakeService from "../services/IntakeService";
import type { IIntakeNotificationSummary } from "../services/IntakeService";
import { IntakeFilterHelper } from "../helpers/IntakeFilterHelper";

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
    unrepliedNotifications: [],
  });

  const [selectedStatus, setSelectedStatus] = React.useState<IntakeRequestStatus | "All">("All");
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
    } catch (err) {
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
    const newCount = allRawRequests.filter((r) => /new|mới/i.test(r.status)).length;
    const inReviewCount = allRawRequests.filter((r) => /inreview|in_review|processing|acknowledged|đang xem xét|đang xử lý/i.test(r.status)).length;
    const confirmedCount = allRawRequests.filter((r) => /confirmed|confirm|converted|ticket|completed/i.test(r.status)).length;
    const rejectedCount = allRawRequests.filter((r) => /reject|từ chối/i.test(r.status)).length;
    const duplicateCount = allRawRequests.filter((r) => /duplicate|trùng lặp/i.test(r.status)).length;

    // Cần bổ sung thông tin (Thiếu khách hàng, dự án, thiết bị, serial)
    const needsInfoCount = allRawRequests.filter((r) => {
      if (/confirmed|confirm|converted|ticket|completed|reject|từ chối|duplicate|trùng lặp|archived/i.test(r.status)) return false;
      return !r.suggestedCustomerId || !r.suggestedProjectId || !r.suggestedDeviceId || !r.suggestedSerial;
    }).length;

    // Chưa phản hồi Email (Đã tạo ticket nhưng chưa gửi mail)
    const unrepliedCount = allRawRequests.filter((r) =>
      /confirmed|confirm|converted|ticket|completed/i.test(r.status) && !r.isReplied
    ).length;

    return {
      all,
      new: newCount,
      inReview: inReviewCount,
      confirmed: confirmedCount,
      rejected: rejectedCount,
      duplicate: duplicateCount,
      needsInfo: needsInfoCount,
      unreplied: unrepliedCount,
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
