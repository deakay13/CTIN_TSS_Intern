import * as React from "react";
import type { IIntakeRequest } from "../models/IIntakeRequest";
import type IntakeService from "../services/IntakeService";

export function useIntakeModals(service: IntakeService) {
  const [selectedItem, setSelectedItem] = React.useState<IIntakeRequest | undefined>(undefined);
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);
  const [isDetailLoading, setIsDetailLoading] = React.useState(false);
  
  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [targetEditItem, setTargetEditItem] = React.useState<IIntakeRequest | undefined>();

  const [isSubmissionOpen, setIsSubmissionOpen] = React.useState(false);
  const [isConvertOpen, setIsConvertOpen] = React.useState(false);
  const [targetConvertItem, setTargetConvertItem] = React.useState<IIntakeRequest | undefined>(undefined);
  
  const [isRejectOpen, setIsRejectOpen] = React.useState(false);
  const [targetRejectItem, setTargetRejectItem] = React.useState<IIntakeRequest | undefined>(undefined);
  
  const [isReplyOpen, setIsReplyOpen] = React.useState(false);
  const [targetReplyItem, setTargetReplyItem] = React.useState<IIntakeRequest | undefined>(undefined);
  
  const [isIntegrationOpen, setIsIntegrationOpen] = React.useState(false);

  const openDetail = async (item: IIntakeRequest) => {
    setSelectedItem(item);
    setIsDetailOpen(true);
    setIsDetailLoading(true);
    
    const targetId = item.id;
    try {
      const fullItem = await service.getIntakeById(item.id);
      if (fullItem) {
        setSelectedItem(prev => (prev?.id === targetId ? fullItem : prev));
      }
    } catch (err) {
      console.error("Failed to load full intake detail:", err);
    } finally {
      setIsDetailLoading(false);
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

  const openRejectModal = (item: IIntakeRequest) => {
    setTargetRejectItem(item);
    setIsRejectOpen(true);
  };

  const closeRejectModal = () => {
    setIsRejectOpen(false);
    setTargetRejectItem(undefined);
  };

  const openReplyModal = (item: IIntakeRequest) => {
    setTargetReplyItem(item);
    setIsReplyOpen(true);
  };

  const closeReplyModal = () => {
    setIsReplyOpen(false);
    setTargetReplyItem(undefined);
  };

  return {
    selectedItem,
    setSelectedItem,
    isDetailOpen,
    isDetailLoading,
    openDetail,
    closeDetail,
    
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
    
    isRejectOpen,
    targetRejectItem,
    openRejectModal,
    closeRejectModal,
    
    isReplyOpen,
    targetReplyItem,
    openReplyModal,
    closeReplyModal,
    
    isIntegrationOpen,
    setIsIntegrationOpen,
  };
}
