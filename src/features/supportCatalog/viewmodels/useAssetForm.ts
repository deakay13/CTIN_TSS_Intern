import * as React from "react";
import { type AssetStatus } from "../models/IAsset";

export interface IAssetFormValues {
  assetCode: string;
  assetName: string;
  serialNumber: string;
  vendorName: string;
  partNumber: string;
  installationLocation: string;
  warrantyStartAt: string;
  warrantyEndAt: string;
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
  warrantyStartAt: "",
  warrantyEndAt: "",

  status: "Operating",
};

export interface IAssetCreationContext {
  readonly customerCode: string;
}

export const parseAssetFormDate = (value: string): Date | undefined => {
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  const displayMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (displayMatch) {
    const [, dayText, monthText, yearText] = displayMatch;
    const day = Number(dayText);
    const month = Number(monthText);
    const year = Number(yearText);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      return date;
    }
    return undefined;
  }

  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

export const useAssetForm = (
  onSave: (draft: any, id?: number) => Promise<any>,
  onCreated?: (asset: any, context: IAssetCreationContext) => void,
) => {
  const [draft, setDraft] = React.useState<IAssetFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [creationContext, setCreationContext] =
    React.useState<IAssetCreationContext>();
  const [originalStatus, setOriginalStatus] = React.useState<AssetStatus>();
  const [isConfirmationOpen, setIsConfirmationOpen] = React.useState(false);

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
      partNumber: item.partNumber || "",
      installationLocation: item.installationLocation || "",
      warrantyStartAt: item.warrantyStartAt ? new Date(item.warrantyStartAt).toISOString().slice(0, 10) : "",
      warrantyEndAt: item.warrantyEndAt ? new Date(item.warrantyEndAt).toISOString().slice(0, 10) : "",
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
    const warrantyStartAt = draft.warrantyStartAt ? parseAssetFormDate(draft.warrantyStartAt) : undefined;
    const warrantyEndAt = draft.warrantyEndAt ? parseAssetFormDate(draft.warrantyEndAt) : undefined;

    try {
      const saved = await onSave(
        {
          ...draft,
          supportProjectId: undefined,
          warrantyStartAt,
          warrantyEndAt,
        },
        editingId,
      );
      if (!editingId && saved && creationContext) onCreated?.(saved, creationContext);
      closeModal();
    } catch (err: any) {
      setFormError(err.message || "Lỗi khi lưu thông tin thiết bị.");
    }
  };

  const confirmSave = async () => {
    setIsConfirmationOpen(false);
    await saveDraft();
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(undefined);

    if (!draft.assetCode.trim()) { setFormError("Vui lòng nhập Mã thiết bị."); return; }
    if (!draft.assetName.trim()) { setFormError("Vui lòng nhập Tên thiết bị."); return; }
    if (!draft.vendorName) { setFormError("Vui lòng chọn Hãng sản xuất."); return; }
    if (!draft.partNumber.trim()) { setFormError("Vui lòng nhập Part Number."); return; }
    if (!draft.serialNumber.trim()) { setFormError("Vui lòng nhập Số Serial."); return; }

    const warrantyStartAt = draft.warrantyStartAt ? parseAssetFormDate(draft.warrantyStartAt) : undefined;
    const warrantyEndAt = draft.warrantyEndAt ? parseAssetFormDate(draft.warrantyEndAt) : undefined;
    if ((draft.warrantyStartAt && !warrantyStartAt) || (draft.warrantyEndAt && !warrantyEndAt)) {
      setFormError("Ngày hỗ trợ không hợp lệ. Vui lòng nhập theo định dạng ngày/tháng/năm.");
      return;
    }
    if (warrantyStartAt && warrantyEndAt && warrantyStartAt > warrantyEndAt) {
      setFormError("Thời hạn hỗ trợ: Ngày bắt đầu không được lớn hơn ngày kết thúc.");
      return;
    }
    if (originalStatus === "Operating" && draft.status !== "Operating") {
      setIsConfirmationOpen(true);
      return;
    }

    await saveDraft();
  };

  return {
    draft,
    setDraft,
    editingId,
    formError,
    setFormError,
    isModalOpen,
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
