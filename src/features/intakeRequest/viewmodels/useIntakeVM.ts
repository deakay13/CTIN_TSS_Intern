import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { useIsMobile } from "@core/hooks/useIsMobile";
import type {
  IIntakeConvertPayload,
  IIntakeRejectPayload,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";
import { IntakeRequestRepository } from "../repositories/IntakeRequestRepository";
import { IntakeCommandRepository } from "../repositories/IntakeCommandRepository";
import IntakeAttachmentRepository from "../repositories/IntakeAttachmentRepository";
import IntakeLogRepository from "../repositories/IntakeLogRepository";
import IntakeService from "../services/IntakeService";

import { useIntakeList } from "./useIntakeList";
import { useIntakeModals } from "./useIntakeModals";


import { useAutoMapIntakes } from "./useAutoMapIntakes";

export interface IUseIntakeVMOptions {
  context?: WebPartContext;
  service?: IntakeService;
}

export function useIntakeVM(options?: IUseIntakeVMOptions) {
  const service = React.useMemo(() => {
    if (options?.service) return options.service;
    const queryRepo = new IntakeRequestRepository(options?.context);
    const commandRepo = new IntakeCommandRepository(queryRepo);
    const attachmentRepo = new IntakeAttachmentRepository(options?.context);
    const logRepo = new IntakeLogRepository(options?.context);
    return new IntakeService(queryRepo, commandRepo, attachmentRepo, logRepo);
  }, [options?.service, options?.context]);

  const isMobile = useIsMobile();

  // 1. List States & Pagination & Filters
  const list = useIntakeList(service);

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

  const convertIntake = async (payload: IIntakeConvertPayload) => {
    await service.convertIntakeToTicket(payload);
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

  const acknowledge = async (id: number) => {
    try {
      await service.acknowledgeRequest(id);
      void list.loadData();
    } catch (err) {
      list.setError(err instanceof Error ? err.message : "Lỗi xác nhận.");
    }
  };

  const markAsReplied = async (id: number) => {
    try {
      await service.markIntakeAsReplied(id);
      void list.loadData();
    } catch (err) {
      list.setError(err instanceof Error ? err.message : "Lỗi đánh dấu phản hồi.");
    }
  };

  // 4. Compose Facade Return
  return {
    isMobile,
    
    // List
    isLoading: list.isLoading,
    error: list.error,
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
    
    // Modals
    selectedItem: modals.selectedItem,
    isDetailOpen: modals.isDetailOpen,
    isDetailLoading: modals.isDetailLoading,
    openDetail: modals.openDetail,
    closeDetail: modals.closeDetail,
    
    isSubmissionOpen: modals.isSubmissionOpen,
    setIsSubmissionOpen: modals.setIsSubmissionOpen,
    
    isConvertOpen: modals.isConvertOpen,
    targetConvertItem: modals.targetConvertItem,
    openConvertModal: modals.openConvertModal,
    closeConvertModal: modals.closeConvertModal,
    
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
    convertIntake,
    rejectIntake,
    retrySync,
    acknowledge,
    markAsReplied,
    refresh: list.loadData,
  };
}
