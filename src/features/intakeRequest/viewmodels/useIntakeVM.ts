import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { useDebounce } from "@core/hooks/useDebounce";
import { useIsMobile } from "@core/hooks/useIsMobile";
import type { TicketSeverity, TicketSource } from "@features/supportCore";

import type {
  IIntakeConvertPayload,
  IIntakeFilter,
  IIntakeIntegrationLog,
  IIntakeRejectPayload,
  IIntakeRequest,
  IntakeRequestStatus,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";
import { IntakeRequestRepository } from "../repositories/IntakeRequestRepository";
import IntakeAttachmentRepository from "../repositories/IntakeAttachmentRepository";
import IntakeLogRepository from "../repositories/IntakeLogRepository";
import IntakeService, { type IIntakeNotificationSummary } from "../services/IntakeService";

export interface IUseIntakeVMOptions {
  context?: WebPartContext;
  service?: IntakeService;
}

export function useIntakeVM(options?: IUseIntakeVMOptions) {
  const service = React.useMemo(() => {
    if (options?.service) return options.service;
    const requestRepo = new IntakeRequestRepository(options?.context);
    const attachmentRepo = new IntakeAttachmentRepository(options?.context, requestRepo);
    const logRepo = new IntakeLogRepository(options?.context);
    return new IntakeService(requestRepo, attachmentRepo, logRepo);
  }, [options?.service, options?.context]);

  const isMobile = useIsMobile();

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

  // Detail Drawer state
  const [selectedItem, setSelectedItem] = React.useState<IIntakeRequest | undefined>(undefined);
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);
  const [isDetailLoading, setIsDetailLoading] = React.useState(false);
  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [targetEditItem, setTargetEditItem] = React.useState<IIntakeRequest | undefined>();

  // Modals state
  const [isSubmissionOpen, setIsSubmissionOpen] = React.useState(false);
  const [isConvertOpen, setIsConvertOpen] = React.useState(false);
  const [targetConvertItem, setTargetConvertItem] = React.useState<IIntakeRequest | undefined>(undefined);
  const [isRejectOpen, setIsRejectOpen] = React.useState(false);
  const [targetRejectItem, setTargetRejectItem] = React.useState<IIntakeRequest | undefined>(undefined);
  const [isIntegrationOpen, setIsIntegrationOpen] = React.useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(100);

  const totalPages = React.useMemo(() => {
    return Math.max(1, Math.ceil(requests.length / pageSize));
  }, [requests.length, pageSize]);

  // Reset page when filter changes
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

  // Calculate status counts for Tab labels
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

  const openDetail = async (item: IIntakeRequest) => {
    // Show modal immediately with basic list info
    setSelectedItem(item);
    setIsDetailOpen(true);
    setIsDetailLoading(true);
    
    const targetId = item.id;
    // Fetch full detail in background to get attachments
    try {
      const fullItem = await service.getIntakeById(item.id);
      if (fullItem) {
        setSelectedItem(prev => (prev?.id === targetId ? fullItem : prev));
      }
    } catch (err) {
      console.error("Failed to load full intake detail:", err);
    } finally {
      setIsDetailLoading(prev => {
        // Only set to false if we didn't switch to another item in the meantime
        return false; 
      });
    }
  };

  const closeDetail = () => {
    setIsDetailOpen(false);
    setSelectedItem(undefined);
    setIsDetailLoading(false);
  };

  const openConvertModal = (item: IIntakeRequest) => {
    setTargetConvertItem(item);
    setIsConvertOpen(true);
  };

  const closeConvertModal = () => {
    setIsConvertOpen(false);
    setTargetConvertItem(undefined);
  };

  const openEditModal = (item: IIntakeRequest) => {
    setTargetEditItem(item);
    setIsEditOpen(true);
  };

  const closeEditModal = () => {
    setIsEditOpen(false);
    setTargetEditItem(undefined);
  };

  const updateIntake = async (payload: import("../models/IIntakeRequest").IIntakeUpdatePayload) => {
    try {
      await service.updateIntakeRequest(payload.intakeId, payload);
      const updated = await service.getIntakeById(payload.intakeId);
      if (updated) {
        setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        if (selectedItem?.id === updated.id) {
          setSelectedItem(updated);
        }
      } else {
        await loadData();
      }
      closeEditModal();
    } catch (err) {
      throw err;
    }
  };

  const openRejectModal = (item: IIntakeRequest) => {
    setTargetRejectItem(item);
    setIsRejectOpen(true);
  };

  const closeRejectModal = () => {
    setIsRejectOpen(false);
    setTargetRejectItem(undefined);
  };

  const submitQuickIntake = async (payload: IQuickIntakePayload) => {
    await service.submitQuickIntake(payload);
    void loadData();
  };

  const convertIntake = async (payload: IIntakeConvertPayload) => {
    await service.convertIntakeToTicket(payload);
    void loadData();
  };

  const rejectIntake = async (payload: IIntakeRejectPayload) => {
    await service.rejectIntakeRequest(payload);
    void loadData();
  };

  const retrySync = async (channelId: number) => {
    await service.retryIntegrationSync(channelId);
    void loadData();
  };

  const resetFilters = () => {
    setSelectedStatus("All");
    setSelectedSource("All");
    setSelectedSeverity("All");
    setFromDate(undefined);
    setToDate(undefined);
    setSearchKeyword("");
    setCurrentPage(1);
  };

  const acknowledge = async (id: number) => {
    try {
      await service.acknowledgeRequest(id);
      void loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi xác nhận.");
    }
  };

  return {
    isMobile,
    isLoading,
    error,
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
    selectedItem,
    isDetailOpen,
    isDetailLoading,
    openDetail,
    closeDetail,
    // Modals & Actions
    isSubmissionOpen,
    setIsSubmissionOpen,
    isConvertOpen,
    targetConvertItem,
    openConvertModal,
    closeConvertModal,
    isEditOpen,
    targetEditItem,
    openEditModal,
    closeEditModal,
    updateIntake,
    isRejectOpen,
    targetRejectItem,
    openRejectModal,
    closeRejectModal,
    isIntegrationOpen,
    setIsIntegrationOpen,
    checkDuplicateQuickIntake: async (subject: string, content: string) => {
      return service.checkDuplicateQuickIntake(subject, content);
    },
    submitQuickIntake,
    convertIntake,
    rejectIntake,
    retrySync,
    acknowledge,
    refresh: loadData,
  };
}
