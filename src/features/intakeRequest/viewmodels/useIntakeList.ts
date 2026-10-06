import * as React from "react";
import { useDebounce } from "@core/hooks/useDebounce";
import { toSupportDataAccessMessage } from "@features/supportCore";
import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type { IIntakeFilter, IIntakeIntegrationLog, IIntakeRequest, IntakeRequestFilterStatus } from "../models/IIntakeRequest";
import type IntakeService from "../services/IntakeService";
import type { IIntakeNotificationSummary } from "../services/IntakeService";
import { IntakeFilterHelper } from "../helpers/IntakeFilterHelper";
import { hasCreatedTicket, isActionableIntake } from "../helpers/intakeStatus";
import { intakeDiagnosticError, intakeDiagnosticFilter, logIntakeDiagnostic, nextIntakeDiagnosticId } from "../helpers/intakeDiagnostics";
import type { IIntakeEmailExclusionGateway } from "../contracts/IIntakeEmailExclusionGateway";


export function useIntakeList(service: IntakeService, emailExclusionGateway?: IIntakeEmailExclusionGateway) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const [requests, setRequests] = React.useState<readonly IIntakeRequest[]>([]);
  const [allRawRequests, setAllRawRequests] = React.useState<readonly IIntakeRequest[]>([]);
  const [integrationLogs, setIntegrationLogs] = React.useState<readonly IIntakeIntegrationLog[]>([]);
  const [summary, setSummary] = React.useState<IIntakeNotificationSummary>({
    totalPending: 0,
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
  const [pageSize, setPageSize] = React.useState(12);
  const [emailExclusionError, setEmailExclusionError] = React.useState<string>();
  const loadSequence = React.useMemo(() => ({ current: 0 }), []);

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
      if (width > 1440) setPageSize(12); // 3 columns x 4 rows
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

  const projectEmailExclusions = React.useCallback(async (
    rawData: readonly IIntakeRequest[],
  ): Promise<readonly IIntakeRequest[]> => {
    const cleared = rawData.map(({ emailExclusionMatch: _, ...request }) => request as IIntakeRequest);
    if (!emailExclusionGateway) {
      setEmailExclusionError(undefined);
      return cleared;
    }
    try {
      const matches = await emailExclusionGateway.matchCandidates(
        cleared
          .filter((item) => Boolean(item.senderEmail))
          .map((item) => ({ id: item.id, senderEmail: item.senderEmail })),
      );
      const matchById = new Map(matches.map((match) => [match.intakeId, match]));
      setEmailExclusionError(undefined);
      return cleared.map((item) => ({
        ...item,
        emailExclusionMatch: matchById.get(item.id),
      }));
    } catch (error) {
      setEmailExclusionError(
        toSupportDataAccessMessage(error, "Không thể tải quy tắc email không tiếp nhận.", "Quy tắc loại trừ email"),
      );
      return cleared;
    }
  }, [emailExclusionGateway]);

  const loadData = React.useCallback(async () => {
    const sequence = ++loadSequence.current;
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
      const projectedData = await projectEmailExclusions(rawData);
      const data = IntakeFilterHelper.filterList(projectedData, activeFilter);
      const notifSummary = await service.getNotificationSummary(projectedData);

      if (sequence !== loadSequence.current) return;

      setRequests(data);
      setAllRawRequests(projectedData);
      setSummary(notifSummary);
      setIntegrationLogs(logs);
      logIntakeDiagnostic("view_load_complete", { viewLoadId, rawCount: rawData.length, visibleCount: data.length,
        integrationLogCount: logs.length, durationMs: Date.now() - startedAt });
    } catch (err) {
      logIntakeDiagnostic("view_load_failure", { viewLoadId, error: intakeDiagnosticError(err), durationMs: Date.now() - startedAt });
      setError(toSupportDataAccessMessage(err, "Không thể tải danh sách tiếp nhận.", "Yêu cầu tiếp nhận"));
    } finally {
      setIsLoading(false);
    }
  }, [service, activeFilter, projectEmailExclusions]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const statusCounts = React.useMemo(() => {
    const all = allRawRequests.length;
    const confirmedPendingCount = allRawRequests.filter((r) => isActionableIntake(r)).length;
    const ticketCreatedCount = allRawRequests.filter((r) => hasCreatedTicket(r)).length;
    const rejectedCount = allRawRequests.filter((r) => r.status === "Rejected").length;
    const duplicateCount = allRawRequests.filter((r) => r.status === "Duplicate").length;
    const excludedSenderCount = allRawRequests.filter((r) => isActionableIntake(r) && r.emailExclusionMatch).length;

    // Cần bổ sung thông tin (Thiếu khách hàng, dự án, thiết bị, serial)
    const needsInfoCount = allRawRequests.filter((r) => {
      if (!isActionableIntake(r)) return false;
      return !r.suggestedCustomerId || !r.suggestedProjectId || !r.suggestedDeviceId || !r.suggestedSerial;
    }).length;

    // Chưa phản hồi Email (Đã tạo ticket nhưng chưa gửi mail)
    const unrepliedCount = allRawRequests.filter((r) =>
      hasCreatedTicket(r) && !r.isReplied
    ).length;

    return {
      all,
      confirmedPending: confirmedPendingCount,
      ticketCreated: ticketCreatedCount,
      rejected: rejectedCount,
      duplicate: duplicateCount,
      excludedSender: excludedSenderCount,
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
    const projectedRequests = await projectEmailExclusions(updatedRawRequests);
    const updatedSummary = await service.getNotificationSummary(projectedRequests);

    setAllRawRequests(projectedRequests);
    setRequests(IntakeFilterHelper.filterList(projectedRequests, activeFilter));
    setSummary(updatedSummary);
  }, [allRawRequests, activeFilter, projectEmailExclusions, service]);

  const retryEmailExclusions = React.useCallback(async (): Promise<void> => {
    const projected = await projectEmailExclusions(allRawRequests);
    setAllRawRequests(projected);
    setRequests(IntakeFilterHelper.filterList(projected, activeFilter));
  }, [activeFilter, allRawRequests, projectEmailExclusions]);

  return {
    isLoading,
    error,
    emailExclusionError,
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
    retryEmailExclusions,
    updateRequestItemLocally
  };
}
