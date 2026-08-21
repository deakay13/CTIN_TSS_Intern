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
  const [isImportModalOpen, setIsImportModalOpen] = React.useState<boolean>(false);

  const openAddModal = React.useCallback(() => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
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
    setIsModalOpen(true);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const isEditMode = !!editingId;
    
    if (!draft.code.trim()) { setFormError("Vui lòng nhập Mã khách hàng."); return; }
    if (!draft.name.trim()) { setFormError("Vui lòng nhập Tên khách hàng."); return; }
    if (!draft.region) { setFormError("Vui lòng chọn Khu vực."); return; }
    
    const cleanCode = draft.code.trim().toUpperCase();
    if (cleanCode.length < 3 || cleanCode.length > 30) {
      setFormError("Mã khách hàng phải từ 3 đến 30 ký tự.");
      return;
    }
    if (!isEditMode && existingCustomerCodes.has(cleanCode.toLowerCase())) {
      setFormError(`Mã khách hàng "${cleanCode}" đã tồn tại trên hệ thống!`);
      return;
    }
    
    setFormError(undefined);
    try {
      await onSave({
        code: cleanCode,
        name: draft.name.trim(),
        phone: draft.phone.trim() || undefined,
        email: draft.email.trim() || undefined,
        region: draft.region,
        serviceGroup: draft.serviceGroup.trim() || undefined,
        isActive: draft.isActive,
      }, editingId);
      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || String(err));
    }
  };

  return { draft, setDraft, editingId, formError, setFormError, isModalOpen, setIsModalOpen, isImportModalOpen, setIsImportModalOpen, openAddModal, openEditModal, handleSave };
};
