import * as React from "react";
import { type AssetStatus } from "../models/IAsset";
import { type ISupportProject } from "../models/ISupportProject";

export interface IAssetFormValues {
  assetCode: string;
  assetName: string;
  assetType: string;
  techGroup: string;
  serialNumber: string;
  vendorName: string;
  partNumber: string;
  installationLocation: string;
  warrantyStartAt: string;
  warrantyEndAt: string;
  supportProjectId: "" | number;
  status: AssetStatus;
}

export const EMPTY_DRAFT: IAssetFormValues = {
  assetCode: "",
  assetName: "",
  assetType: "",
  techGroup: "",
  serialNumber: "",
  vendorName: "",
  partNumber: "",
  installationLocation: "",
  warrantyStartAt: "",
  warrantyEndAt: "",
  supportProjectId: "",
  status: "Operating",
};

export interface IAssetCreationContext {
  readonly projectId: number;
  readonly projectCode: string;
  readonly projectName?: string;
}

export const useAssetForm = (onSave: (draft: any, id?: number) => Promise<any>) => {
  const [draft, setDraft] = React.useState<IAssetFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = React.useState<boolean>(false);
  const [creationContext, setCreationContext] =
    React.useState<IAssetCreationContext>();

  const closeModal = () => {
    setIsModalOpen(false);
    setCreationContext(undefined);
  };

  const openAddModal = () => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext(undefined);
    setIsModalOpen(true);
  };

  const openAddModalForProject = (project: ISupportProject) => {
    setDraft({ ...EMPTY_DRAFT, supportProjectId: project.id });
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext({
      projectId: project.id,
      projectCode: project.code,
      projectName: project.projectName,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item: any) => {
    setDraft({
      assetCode: item.assetCode || "",
      assetName: item.assetName || "",
      assetType: item.assetType || "",
      techGroup: item.techGroup || "",
      serialNumber: item.serialNumber || "",
      vendorName: item.vendorName || "",
      partNumber: item.partNumber || "",
      installationLocation: item.installationLocation || "",
      warrantyStartAt: item.warrantyStartAt ? new Date(item.warrantyStartAt).toISOString().slice(0, 10) : "",
      warrantyEndAt: item.warrantyEndAt ? new Date(item.warrantyEndAt).toISOString().slice(0, 10) : "",
      supportProjectId: item.supportProjectId || "",
      status: item.status || "Operating",
    });
    setEditingId(item.id);
    setFormError(undefined);
    setCreationContext(undefined);
    setIsModalOpen(true);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(undefined);

    if (!draft.assetCode.trim()) { setFormError("Vui lòng nhập Mã thiết bị."); return; }
    if (!draft.assetName.trim()) { setFormError("Vui lòng nhập Tên thiết bị."); return; }
    if (draft.supportProjectId === "" || !draft.supportProjectId) { setFormError("Vui lòng chọn Dự án thuộc về."); return; }
    if (!draft.assetType) { setFormError("Vui lòng chọn Loại thiết bị."); return; }
    if (!draft.vendorName) { setFormError("Vui lòng chọn Hãng sản xuất."); return; }
    if (!draft.partNumber.trim()) { setFormError("Vui lòng nhập Part Number."); return; }
    if (!draft.serialNumber.trim()) { setFormError("Vui lòng nhập Số Serial."); return; }

    if (draft.warrantyStartAt && draft.warrantyEndAt) {
      const start = new Date(draft.warrantyStartAt);
      const end = new Date(draft.warrantyEndAt);
      if (start > end) {
        setFormError("Thời hạn Bảo hành: Ngày bắt đầu không được lớn hơn ngày kết thúc.");
        return;
      }
    }

    try {
      await onSave(
        {
          ...draft,
          supportProjectId: creationContext
            ? creationContext.projectId
            : Number(draft.supportProjectId),
          warrantyStartAt: draft.warrantyStartAt ? new Date(draft.warrantyStartAt).toISOString() : undefined,
          warrantyEndAt: draft.warrantyEndAt ? new Date(draft.warrantyEndAt).toISOString() : undefined,
        },
        editingId
      );
      closeModal();
    } catch (err: any) {
      setFormError(err.message || "Lỗi khi lưu thông tin thiết bị.");
    }
  };

  return {
    draft,
    setDraft,
    editingId,
    formError,
    setFormError,
    isModalOpen,
    setIsModalOpen,
    isImportModalOpen,
    setIsImportModalOpen,
    creationContext,
    closeModal,
    openAddModal,
    openAddModalForProject,
    openEditModal,
    handleSave,
  };
};
