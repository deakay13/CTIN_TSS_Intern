import * as React from "react";
import { type ISupportCategory } from "../models/ISupportCategory";

export interface IProjectFormValues {
  code: string;
  projectName: string;
  customerName: string;
  customerServiceStartAt: string;
  customerServiceEndAt: string;
  vendorServiceStartAt: string;
  vendorServiceEndAt: string;
  deviceId: string;
  deviceIds: string[];
  poId: string;
  vendorId: string;
  slaDefinitionId: string;
  customerWarning: string;
  vendorWarning: string;
}

export const EMPTY_DRAFT: IProjectFormValues = {
  code: "",
  projectName: "",
  customerName: "",
  customerServiceStartAt: "",
  customerServiceEndAt: "",
  vendorServiceStartAt: "",
  vendorServiceEndAt: "",
  deviceId: "",
  deviceIds: [],
  poId: "",
  vendorId: "",
  slaDefinitionId: "",
  customerWarning: "",
  vendorWarning: "",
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
  dynamicDeviceOptions: any[],
  dynamicPoOptions: any[],
  dynamicVendorOptions: any[],
  dynamicCategories: any[],
  setDynamicDeviceOptions: any,
  setDynamicPoOptions: any,
  setDynamicVendorOptions: any,
  catalog: any
) => {
  const [draft, setDraft] = React.useState<IProjectFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = React.useState<boolean>(false);
  const [creationContext, setCreationContext] = React.useState<IProjectCreationContext>();

  const closeModal = () => {
    setIsModalOpen(false);
    setCreationContext(undefined);
  };

  const openAddModal = React.useCallback(() => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext(undefined);
    setIsModalOpen(true);
  }, []);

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
    let currentPos = dynamicPoOptions;
    if (currentPos.length === 0 && typeof catalog?.getPoOptions === "function") {
      try { currentPos = await catalog.getPoOptions(); setDynamicPoOptions(currentPos); } catch {}
    }

    let currentVendors = dynamicVendorOptions;
    if (currentVendors.length === 0 && typeof catalog?.getVendorOptions === "function") {
      try { currentVendors = await catalog.getVendorOptions(); setDynamicVendorOptions(currentVendors); } catch {}
    }

    let matchedCustomerId = project.customerId
      ? String(project.customerId)
      : project.customerName || "";
    if (project.customerId && dynamicCategories.length > 0) {
      const foundCat = dynamicCategories.find((c: any) => String(c.id) === String(project.customerId) || c.code === project.customerCode || c.name === project.customerName);
      if (foundCat) matchedCustomerId = String(foundCat.id);
    }

    setDraft({
      code: project.code || "",
      projectName: project.projectName || project.code || "",
      customerName: matchedCustomerId,
      customerServiceStartAt: formatDateDisplay(project.customerServiceStartAt),
      customerServiceEndAt: formatDateDisplay(project.customerServiceEndAt),
      vendorServiceStartAt: formatDateDisplay(project.vendorServiceStartAt),
      vendorServiceEndAt: formatDateDisplay(project.vendorServiceEndAt),
      deviceId: project.deviceId ? String(project.deviceId) : "",
      deviceIds: (project.deviceIds && project.deviceIds.length > 0
        ? project.deviceIds
        : project.deviceId ? [project.deviceId] : [])
        .map((deviceId: number) => String(deviceId)),
      poId: project.poId ? String(project.poId) : "",
      vendorId: project.vendorId ? String(project.vendorId) : "",
      slaDefinitionId: project.slaDefinitionId ? String(project.slaDefinitionId) : "",
      customerWarning: project.customerWarning || "",
      vendorWarning: project.vendorWarning || "",
    });
    setEditingId(project.id);
    setFormError(undefined);
    setCreationContext(undefined);
    setIsModalOpen(true);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    
    if (!draft.code.trim()) { setFormError("Vui lòng nhập Mã dự án."); return; }
    if (!draft.projectName.trim()) { setFormError("Vui lòng nhập Tên dự án."); return; }
    if (!draft.customerName.trim()) { setFormError("Vui lòng chọn Khách hàng."); return; }
    
    const cStart = parseDateFilter(draft.customerServiceStartAt);
    const cEnd = parseDateFilter(draft.customerServiceEndAt);
    const vStart = parseDateFilter(draft.vendorServiceStartAt);
    const vEnd = parseDateFilter(draft.vendorServiceEndAt);
    
    if (cStart && cEnd && cStart >= cEnd) {
      setFormError("Thời hạn Service: Ngày bắt đầu không được lớn hơn hoặc bằng ngày kết thúc.");
      return;
    }
    
    if (vStart && vEnd && vStart >= vEnd) {
      setFormError("Thời hạn Sup: Ngày bắt đầu không được lớn hơn hoặc bằng ngày kết thúc.");
      return;
    }
    
    setFormError(undefined);
    try {
      await onSave({
        ...draft,
        customerName: creationContext ? String(creationContext.customerId) : draft.customerName,
        customerServiceStartAt: cStart,
        customerServiceEndAt: cEnd,
        vendorServiceStartAt: vStart,
        vendorServiceEndAt: vEnd,
        deviceId: draft.deviceIds.length > 0 ? Number(draft.deviceIds[0]) : undefined,
        deviceIds: draft.deviceIds.map((deviceId) => Number(deviceId)),
        poId: draft.poId ? Number(draft.poId) : undefined,
        vendorId: draft.vendorId ? Number(draft.vendorId) : undefined,
        slaDefinitionId: draft.slaDefinitionId ? Number(draft.slaDefinitionId) : undefined,
      }, editingId);
      closeModal();
    } catch (err: any) {
      setFormError(err.message || String(err));
    }
  };

  return { draft, setDraft, editingId, formError, setFormError, isModalOpen, setIsModalOpen, isImportModalOpen, setIsImportModalOpen, creationContext, closeModal, openAddModal, openAddModalForCustomer, openEditModal, handleSave };
};
