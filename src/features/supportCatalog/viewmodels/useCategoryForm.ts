import * as React from "react";

export interface ICategoryFormValues {
  code: string;
  name: string;
  phone: string;
  email: string;
  region: string;
  serviceGroup: string;
  isActive: boolean;
}

export const EMPTY_DRAFT: ICategoryFormValues = {
  code: "",
  name: "",
  phone: "",
  email: "",
  region: "Toàn quốc",
  serviceGroup: "Bảo hành",
  isActive: true,
};

export const useCategoryForm = (
  onSave: (draft: any, id?: number) => Promise<any>,
  existingCustomerCodes: Set<string>
) => {
  const [draft, setDraft] = React.useState<ICategoryFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [originalIsActive, setOriginalIsActive] = React.useState<boolean>();
  const [isConfirmationOpen, setIsConfirmationOpen] = React.useState(false);

  const openAddModal = React.useCallback(() => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setOriginalIsActive(undefined);
    setIsConfirmationOpen(false);
    setIsModalOpen(true);
  }, []);

  const openEditModal = (category: any) => {
    setDraft({
      code: category.code,
      name: category.name,
      phone: category.phone || "",
      email: category.email || "",
      region: category.region || "Toàn quốc",
      serviceGroup: category.serviceGroup || "Bảo hành",
      isActive: category.isActive,
    });
    setEditingId(category.id);
    setFormError(undefined);
    setOriginalIsActive(category.isActive !== false);
    setIsConfirmationOpen(false);
    setIsModalOpen(true);
  };

  const closeModal = React.useCallback(() => {
    setIsModalOpen(false);
    setIsConfirmationOpen(false);
  }, []);

  const saveDraft = async () => {
    setFormError(undefined);
    try {
      await onSave({
        code: draft.code.trim().toUpperCase(),
        name: draft.name.trim(),
        phone: draft.phone.trim() || undefined,
        email: draft.email.trim() || undefined,
        region: draft.region,
        serviceGroup: draft.serviceGroup.trim() || undefined,
        isActive: draft.isActive,
      }, editingId);
      closeModal();
    } catch (err: any) {
      setFormError(err.message || String(err));
    }
  };

  const confirmSave = async () => {
    setIsConfirmationOpen(false);
    await saveDraft();
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const isEditMode = !!editingId;
    
    if (!draft.code.trim()) { setFormError("Vui lòng nhập Mã khách hàng."); return; }
    if (!draft.name.trim()) { setFormError("Vui lòng nhập Tên khách hàng."); return; }
    if (!draft.region) { setFormError("Vui lòng chọn Khu vực."); return; }
    if (!draft.serviceGroup.trim()) { setFormError("Vui lòng chọn Nhóm dịch vụ."); return; }
    if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) { setFormError("Email không đúng định dạng."); return; }
    
    const cleanCode = draft.code.trim().toUpperCase();
    if (cleanCode.length < 3 || cleanCode.length > 30) {
      setFormError("Mã khách hàng phải từ 3 đến 30 ký tự.");
      return;
    }
    if (!isEditMode && existingCustomerCodes.has(cleanCode.toLowerCase())) {
      setFormError(`Mã khách hàng "${cleanCode}" đã tồn tại trên hệ thống!`);
      return;
    }
    if (originalIsActive === true && draft.isActive === false) {
      setIsConfirmationOpen(true);
      return;
    }

    await saveDraft();
  };

  return {
    draft, setDraft, editingId, formError, setFormError, isModalOpen, setIsModalOpen,
    isConfirmationOpen,
    confirmSave,
    cancelConfirmation: () => setIsConfirmationOpen(false),
    closeModal,
    openAddModal, openEditModal, handleSave,
  };
};
