import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { useIsMobile } from "@core/hooks/useIsMobile";
import type {
  IIntakeBulkRejectInput,
  IIntakeBulkRejectResult,
  IIntakeRejectPayload,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";
import { IntakeRequestRepository } from "../repositories/IntakeRequestRepository";
import { IntakeCommandRepository } from "../repositories/IntakeCommandRepository";
import IntakeAttachmentRepository from "../repositories/IntakeAttachmentRepository";
import IntakeLogRepository from "../repositories/IntakeLogRepository";
import SharePointIntakeMessageRepository from "../repositories/SharePointIntakeMessageRepository";
import IntakeService from "../services/IntakeService";
import type { IIntakeEmailExclusionGateway } from "../contracts/IIntakeEmailExclusionGateway";

import { useIntakeList } from "./useIntakeList";
import { useIntakeModals } from "./useIntakeModals";


import { useAutoMapIntakes } from "./useAutoMapIntakes";

export interface IUseIntakeVMOptions {
  context?: WebPartContext;
  service?: IntakeService;
  emailExclusionGateway?: IIntakeEmailExclusionGateway;
}

export function useIntakeVM(options?: IUseIntakeVMOptions) {
  const service = React.useMemo(() => {
    if (options?.service) return options.service;
    const queryRepo = new IntakeRequestRepository(options?.context);
    const commandRepo = new IntakeCommandRepository(queryRepo);
    const attachmentRepo = new IntakeAttachmentRepository(options?.context);
    const logRepo = new IntakeLogRepository(options?.context);
    const messageRepo = new SharePointIntakeMessageRepository(options?.context);
    return new IntakeService(queryRepo, commandRepo, attachmentRepo, logRepo, messageRepo);
  }, [options?.service, options?.context]);

  const isMobile = useIsMobile();

  // 1. List States & Pagination & Filters
  const list = useIntakeList(service, options?.emailExclusionGateway);
  const [selectedIntakeIds, setSelectedIntakeIds] = React.useState<ReadonlySet<number>>(new Set());
  const [isBulkRejecting, setIsBulkRejecting] = React.useState(false);

  const selectablePageIds = React.useMemo(() => new Set(
    list.selectedStatus === "ExcludedSender"
      ? list.paginatedRequests
        .filter((item) => item.emailExclusionMatch)
        .map((item) => item.id)
      : [],
  ), [list.paginatedRequests, list.selectedStatus]);

  React.useEffect(() => {
    setSelectedIntakeIds((current) => {
      if (list.selectedStatus !== "ExcludedSender") return new Set();
      return new Set(Array.from(current).filter((id) => selectablePageIds.has(id)));
    });
  }, [list.selectedStatus, selectablePageIds]);

  // Auto map incoming unmapped intakes
  useAutoMapIntakes(list.requests, options?.context, service, list.loadData);

  // 2. Modals States
  const modals = useIntakeModals(service);

  // 3. Actions / Commands
  const updateIntake = async (payload: import("../models/IIntakeRequest").IIntakeUpdatePayload) => {
    try {
      await service.updateIntakeRequest(payload.intakeId, payload);
      const updated = await service.getIntakeById(payload.intakeId);
      if (updated) {
        await list.updateRequestItemLocally(updated);
        if (modals.selectedItem?.id === updated.id) {
          modals.setSelectedItem(updated);
        }
      } else {
        await list.loadData();
      }
      modals.closeEditModal();
    } catch (err) {
      throw err;
    }
  };

  const submitQuickIntake = async (payload: IQuickIntakePayload) => {
    await service.submitQuickIntake(payload);
    void list.loadData();
  };

  const rejectIntake = async (payload: IIntakeRejectPayload) => {
    await service.rejectIntakeRequest(payload);
    void list.loadData();
  };

  const retrySync = async (channelId: number) => {
    await service.retryIntegrationSync(channelId);
    void list.loadData();
  };

  const markAsReplied = async (id: number) => {
    try {
      await service.markIntakeAsReplied(id);
      void list.loadData();
    } catch (err) {
      list.setError(err instanceof Error ? err.message : "Lỗi đánh dấu phản hồi.");
    }
  };

  const setIntakeSelected = (id: number, selected: boolean): void => {
    if (!selectablePageIds.has(id)) return;
    setSelectedIntakeIds((current) => {
      const next = new Set(current);
      if (selected) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleSelectPage = (): void => {
    setSelectedIntakeIds((current) => {
      const allSelected = selectablePageIds.size > 0
        && Array.from(selectablePageIds).every((id) => current.has(id));
      return allSelected ? new Set() : new Set(selectablePageIds);
    });
  };

  const clearIntakeSelection = (): void => setSelectedIntakeIds(new Set());

  const bulkRejectIntakes = async (
    input: IIntakeBulkRejectInput,
  ): Promise<IIntakeBulkRejectResult> => {
    if (isBulkRejecting) throw new Error("Thao tác từ chối đang được xử lý.");
    if (!options?.emailExclusionGateway) {
      throw new Error("Danh sách email không tiếp nhận chưa sẵn sàng.");
    }
    const safeIds = input.intakeIds.filter((id) => selectablePageIds.has(id));
    setIsBulkRejecting(true);
    try {
      const result = await service.rejectIntakeRequests(
        { ...input, intakeIds: safeIds },
        options.emailExclusionGateway,
      );
      setSelectedIntakeIds((current) => {
        const next = new Set(current);
        result.succeededIds.forEach((id) => next.delete(id));
        return next;
      });
      await list.loadData();
      return result;
    } finally {
      setIsBulkRejecting(false);
    }
  };

  // 4. Compose Facade Return
  return {
    isMobile,
    
    // List
    isLoading: list.isLoading,
    error: list.error,
    emailExclusionError: list.emailExclusionError,
    requests: list.requests,
    allRawRequests: list.allRawRequests,
    paginatedRequests: list.paginatedRequests,
    totalItems: list.totalItems,
    currentPage: list.currentPage,
    totalPages: list.totalPages,
    pageSize: list.pageSize,
    setCurrentPage: list.setCurrentPage,
    setPageSize: list.setPageSize,
    summary: list.summary,
    integrationLogs: list.integrationLogs,
    selectedStatus: list.selectedStatus,
    setSelectedStatus: list.setSelectedStatus,
    statusCounts: list.statusCounts,
    selectedSource: list.selectedSource,
    setSelectedSource: list.setSelectedSource,
    selectedLevel: list.selectedLevel,
    setSelectedLevel: list.setSelectedLevel,
    dateRange: list.dateRange,
    setDateRange: list.setDateRange,
    searchKeyword: list.searchKeyword,
    setSearchKeyword: list.setSearchKeyword,
    resetFilters: list.resetFilters,
    selectedIntakeIds,
    selectablePageCount: selectablePageIds.size,
    isPageFullySelected: selectablePageIds.size > 0
      && Array.from(selectablePageIds).every((id) => selectedIntakeIds.has(id)),
    setIntakeSelected,
    toggleSelectPage,
    clearIntakeSelection,
    isBulkRejecting,
    
    // Modals
    selectedItem: modals.selectedItem,
    isDetailOpen: modals.isDetailOpen,
    isDetailLoading: modals.isDetailLoading,
    openDetail: modals.openDetail,
    closeDetail: modals.closeDetail,
    
    isSubmissionOpen: modals.isSubmissionOpen,
    setIsSubmissionOpen: modals.setIsSubmissionOpen,
    
    isEditOpen: modals.isEditOpen,
    targetEditItem: modals.targetEditItem,
    openEditModal: modals.openEditModal,
    closeEditModal: modals.closeEditModal,
    
    isRejectOpen: modals.isRejectOpen,
    targetRejectItem: modals.targetRejectItem,
    openRejectModal: modals.openRejectModal,
    closeRejectModal: modals.closeRejectModal,

    isReplyOpen: modals.isReplyOpen,
    targetReplyItem: modals.targetReplyItem,
    openReplyModal: modals.openReplyModal,
    closeReplyModal: modals.closeReplyModal,
    
    isIntegrationOpen: modals.isIntegrationOpen,
    setIsIntegrationOpen: modals.setIsIntegrationOpen,
    
    // Actions
    updateIntake,
    checkDuplicateQuickIntake: async (payload: Partial<IQuickIntakePayload>) => {
      return service.checkDuplicateQuickIntake(payload);
    },
    submitQuickIntake,
    rejectIntake,
    retrySync,
    markAsReplied,
    bulkRejectIntakes,
    refresh: list.loadData,
    retryEmailExclusions: list.retryEmailExclusions,
  };
}
