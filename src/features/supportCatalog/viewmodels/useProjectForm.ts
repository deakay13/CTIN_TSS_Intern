import * as React from "react";
import { type SupportRegion } from "@features/supportCore";
import { type ISupportCategory } from "../models/ISupportCategory";

export interface IProjectFormValues {
  code: string;
  projectName: string;
  customerName: string;
  owningRegion: "" | SupportRegion;
  customerServiceStartAt: string;
  customerServiceEndAt: string;
  slaPolicy: string;
  supportTeam: string;
  isActive: boolean;
  status: string;
}

export const EMPTY_DRAFT: IProjectFormValues = {
  code: "",
  projectName: "",
  customerName: "",
  owningRegion: "",
  customerServiceStartAt: "",
  customerServiceEndAt: "",
  slaPolicy: "",
  supportTeam: "",
  isActive: false,
  status: "Active",
};

export interface IProjectCreationContext {
  readonly customerId: number;
  readonly customerCode: string;
  readonly customerName: string;
}

export const useProjectForm = (
  onSave: (draft: any, id?: number) => Promise<any>,
  parseDateFilter: (val?: string) => Date | null,
  formatDateDisplay: (date: any) => string,
  dynamicSlaOptions: any[],
  dynamicSupportTeamOptions: any[],
  dynamicCategories: any[],
  canActivateProject: boolean,
  setDynamicSlaOptions: any,
  setDynamicSupportTeamOptions: any,
  catalog: any
) => {
  const [draft, setDraft] = React.useState<IProjectFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = React.useState<boolean>(false);
  const [creationContext, setCreationContext] =
    React.useState<IProjectCreationContext>();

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

  const openAddModalForCustomer = (customer: ISupportCategory) => {
    setDraft({ ...EMPTY_DRAFT, customerName: String(customer.id) });
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext({
      customerId: customer.id,
      customerCode: customer.code,
      customerName: customer.name,
    });
    setIsModalOpen(true);
  };

  const openEditModal = async (project: any) => {
    let currentSlas = dynamicSlaOptions;
    if (currentSlas.length === 0 && typeof catalog?.getSlaOptions === "function") {
      try { currentSlas = await catalog.getSlaOptions(); setDynamicSlaOptions(currentSlas); } catch {}
    }

    let currentTeams = dynamicSupportTeamOptions;
    if (currentTeams.length === 0 && typeof catalog?.getSupportTeamOptions === "function") {
      try { currentTeams = await catalog.getSupportTeamOptions(); setDynamicSupportTeamOptions(currentTeams); } catch {}
    }

    let matchedCustomerId = project.customerName || "";
    if (project.customerId && dynamicCategories.length > 0) {
      const foundCat = dynamicCategories.find((c: any) => String(c.id) === String(project.customerId) || c.code === project.customerCode || c.name === project.customerName);
      if (foundCat) matchedCustomerId = String(foundCat.id);
    }

    let matchedSlaVal = project.slaPolicy || "";
    if (matchedSlaVal && currentSlas.length > 0) {
      const foundSla = currentSlas.find((s: any) => s.value?.toLowerCase() === matchedSlaVal.toLowerCase() || s.label?.toLowerCase() === matchedSlaVal.toLowerCase());
      if (foundSla) matchedSlaVal = foundSla.value;
    }

    let matchedTeamVal = project.supportTeam || "";
    if (matchedTeamVal && currentTeams.length > 0) {
      const foundTeam = currentTeams.find((t: any) => t.value?.toLowerCase() === matchedTeamVal.toLowerCase() || t.label?.toLowerCase() === matchedTeamVal.toLowerCase());
      if (foundTeam) matchedTeamVal = foundTeam.value;
    }

    setDraft({
      code: project.code,
      projectName: project.projectName || project.code,
      customerName: matchedCustomerId,
      owningRegion: project.owningRegion,
      customerServiceStartAt: formatDateDisplay(project.customerServiceStartAt),
      customerServiceEndAt: formatDateDisplay(project.customerServiceEndAt),
      slaPolicy: matchedSlaVal,
      supportTeam: matchedTeamVal,
      isActive: project.isActive,
      status: project.status || (project.isActive ? "Active" : "Inactive"),
    });
    setEditingId(project.id);
    setFormError(undefined);
    setCreationContext(undefined);
    setIsModalOpen(true);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const isEditMode = !!editingId;
    
    if (!draft.code.trim()) { setFormError("Vui lòng nhập Mã dự án."); return; }
    if (!draft.projectName.trim()) { setFormError("Vui lòng nhập Tên dự án."); return; }
    if (!draft.customerName.trim()) { setFormError("Vui lòng chọn Khách hàng."); return; }
    if (!draft.owningRegion) { setFormError("Vui lòng chọn Khu vực."); return; }
    if (!draft.customerServiceStartAt) { setFormError("Vui lòng chọn Thời hạn Service (Bắt đầu)."); return; }
    if (!draft.customerServiceEndAt) { setFormError("Vui lòng chọn Thời hạn Service (Kết thúc)."); return; }

    if (draft.isActive) {
      if (!draft.customerName.trim()) {
        setFormError("Để kích hoạt Dự án, vui lòng chọn Khách hàng (đang ở trạng thái Hoạt động).");
        return;
      }
      if (!draft.slaPolicy.trim()) {
        setFormError("Để kích hoạt Dự án, vui lòng chọn Quy định SLA (đã ở trạng thái Ban hành).");
        return;
      }
      if (!draft.supportTeam.trim()) {
        setFormError("Để kích hoạt Dự án, vui lòng chọn Nhóm hỗ trợ (đang ở trạng thái Hoạt động).");
        return;
      }
    }
    
    const startObj = parseDateFilter(draft.customerServiceStartAt);
    const endObj = parseDateFilter(draft.customerServiceEndAt);
    const todayObj = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

    if (startObj && startObj < todayObj && !isEditMode) {
      setFormError("Ngày bắt đầu thời hạn Service phải từ ngày hiện tại trở đi.");
      return;
    }
    if (startObj && endObj && startObj >= endObj) {
      setFormError("Thời hạn Service: Ngày bắt đầu không được lớn hơn hoặc bằng ngày kết thúc.");
      return;
    }
    
    setFormError(undefined);
    try {
      await onSave({
        ...draft,
        customerName: creationContext
          ? String(creationContext.customerId)
          : draft.customerName,
        customerServiceStartAt: startObj || new Date(),
        customerServiceEndAt: endObj || new Date(),
        isActive: canActivateProject ? draft.isActive : false,
        status: !(canActivateProject ? draft.isActive : false) ? "Inactive" : "Active",
      }, editingId);
      closeModal();
    } catch (err: any) {
      setFormError(err.message || String(err));
    }
  };

  return { draft, setDraft, editingId, formError, setFormError, isModalOpen, setIsModalOpen, isImportModalOpen, setIsImportModalOpen, creationContext, closeModal, openAddModal, openAddModalForCustomer, openEditModal, handleSave };
};
