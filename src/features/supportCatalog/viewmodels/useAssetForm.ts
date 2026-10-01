import * as React from "react";
import { type AssetStatus } from "../models/IAsset";

export interface IAssetFormValues {
  assetCode: string;
  assetName: string;
  serialNumber: string;
  vendorName: string;
  vendorId?: number;
  partNumber: string;
  installationLocation: string;
  supportProjectId?: number;
  status: AssetStatus;
}

export const EMPTY_DRAFT: IAssetFormValues = {
  assetCode: "",
  assetName: "",
  serialNumber: "",
  vendorName: "",
  partNumber: "",
  installationLocation: "",

  status: "Operating",
};

export interface IAssetCreationContext {
  readonly customerCode: string;
}

export const useAssetForm = (
  onSave: (draft: any, id?: number) => Promise<any>,
  onCreated?: (asset: any, context: IAssetCreationContext) => void,
  requiresSupportConfirmation?: () => boolean,
) => {
  const [draft, setDraft] = React.useState<IAssetFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [creationContext, setCreationContext] =
    React.useState<IAssetCreationContext>();
  const [originalStatus, setOriginalStatus] = React.useState<AssetStatus>();
  const [isConfirmationOpen, setIsConfirmationOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const submissionInProgress = React.useRef(false);

  const closeModal = () => {
    setIsModalOpen(false);
    setCreationContext(undefined);
    setOriginalStatus(undefined);
    setIsConfirmationOpen(false);
    setDraft(EMPTY_DRAFT);
    setFormError(undefined);
  };

  const openAddModal = React.useCallback(() => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext(undefined);
    setOriginalStatus(undefined);
    setIsConfirmationOpen(false);
    setIsModalOpen(true);
  }, []);

  const openAddModalForCustomer = (customerCode: string) => {
    setDraft({ ...EMPTY_DRAFT });
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext({
      customerCode,
    });
    setOriginalStatus(undefined);
    setIsConfirmationOpen(false);
    setIsModalOpen(true);
  };

  const openEditModal = (item: any) => {
    setDraft({
      assetCode: item.assetCode || "",
      assetName: item.assetName || "",
      serialNumber: item.serialNumber || "",
      vendorName: item.vendorName || "",
      vendorId: item.vendorId,
      partNumber: item.partNumber || "",
      installationLocation: item.installationLocation || "",
      status: item.status || "Operating",
    });
    setEditingId(item.id);
    setFormError(undefined);
    setCreationContext(undefined);
    setOriginalStatus(item.status || "Operating");
    setIsConfirmationOpen(false);
    setIsModalOpen(true);
  };

  const saveDraft = async () => {
    if (submissionInProgress.current) return;
    submissionInProgress.current = true;
    setIsSubmitting(true);
    try {
      const saved = await onSave(
        {
          ...draft,
          assetCode: editingId ? draft.assetCode : draft.serialNumber.trim().toUpperCase(),
          supportProjectId: undefined,
        },
        editingId,
      );
      if (!saved) throw new Error("Không thể lưu thiết bị. Vui lòng thử lại.");
      if (!editingId && saved && creationContext) onCreated?.(saved, creationContext);
      closeModal();
    } catch (err: any) {
      setFormError(err.message || "Lỗi khi lưu thông tin thiết bị.");
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  };

  const confirmSave = async () => {
    setIsConfirmationOpen(false);
    await saveDraft();
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(undefined);

    if (!draft.assetName.trim()) { setFormError("Vui lòng nhập Tên thiết bị."); return; }
    if (!draft.vendorId) { setFormError("Vui lòng chọn Nhà cung cấp."); return; }
    if (!draft.partNumber.trim()) { setFormError("Vui lòng nhập Part Number."); return; }
    if (!draft.serialNumber.trim()) { setFormError("Vui lòng nhập Số Serial."); return; }

    if ((originalStatus === "Operating" && draft.status !== "Operating") || requiresSupportConfirmation?.()) {
      setIsConfirmationOpen(true);
      return;
    }

    await saveDraft();
  };

  return {
    draft,
    setDraft,
    editingId,
    setEditingId,
    formError,
    setFormError,
    isModalOpen,
    isSubmitting,
    setIsModalOpen,
    creationContext,
    isConfirmationOpen,
    confirmSave,
    cancelConfirmation: () => setIsConfirmationOpen(false),
    closeModal,
    openAddModal,
    openAddModalForCustomer,
    openEditModal,
    handleSave,
  };
};
