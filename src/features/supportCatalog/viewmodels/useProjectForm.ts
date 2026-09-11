import * as React from "react";
import { type ISupportCategory } from "../models/ISupportCategory";
import { CustomerServiceWarningPolicy } from "../policies/CustomerServiceWarningPolicy";

export interface IProjectFormValues {
  code: string;
  projectName: string;
  customerName: string;
  customerServiceStartAt: string;
  customerServiceEndAt: string;
  deviceId: string;
  deviceIds: string[];
  poId: string;
  slaDefinitionId: string;
}

export const EMPTY_DRAFT: IProjectFormValues = {
  code: "",
  projectName: "",
  customerName: "",
  customerServiceStartAt: "",
  customerServiceEndAt: "",
  deviceId: "",
  deviceIds: [],
  poId: "",
  slaDefinitionId: "",
};

export interface IProjectCreationContext {
  readonly customerId: number;
  readonly customerCode: string;
  readonly customerName: string;
  readonly deviceId?: number;
}

export const useProjectForm = (
  onSave: (draft: any, id?: number) => Promise<any>,
  parseDateFilter: (val?: string) => Date | null,
  formatDateDisplay: (date: any) => string,
  dynamicDeviceOptions: any[],
  dynamicPoOptions: any[],
  dynamicCategories: any[],
  setDynamicDeviceOptions: any,
  setDynamicPoOptions: any,
  catalog: any
) => {
  const [draft, setDraft] = React.useState<IProjectFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [creationContext, setCreationContext] = React.useState<IProjectCreationContext>();
  const [requiredDeviceId, setRequiredDeviceId] = React.useState<number>();

  const closeModal = () => {
    setIsModalOpen(false);
    setCreationContext(undefined);
    setRequiredDeviceId(undefined);
    setDraft(EMPTY_DRAFT);
    setFormError(undefined);
  };

  const openAddModal = React.useCallback(() => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext(undefined);
    setRequiredDeviceId(undefined);
    setIsModalOpen(true);
  }, []);

  const openAddModalForCustomer = (customer: ISupportCategory) => {
    setDraft({
      ...EMPTY_DRAFT,
      customerName: String(customer.id),
    });
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext({
      customerId: customer.id,
      customerCode: customer.code,
      customerName: customer.name,
    });
    setRequiredDeviceId(undefined);
    setIsModalOpen(true);
  };

  const openAddModalForCustomerAndDevice = (
    customer: ISupportCategory,
    deviceId: number,
  ) => {
    const selectedDeviceId = String(deviceId);
    setDraft({
      ...EMPTY_DRAFT,
      customerName: String(customer.id),
      deviceId: selectedDeviceId,
      deviceIds: [selectedDeviceId],
    });
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext({
      customerId: customer.id,
      customerCode: customer.code,
      customerName: customer.name,
      deviceId,
    });
    setRequiredDeviceId(deviceId);
    setIsModalOpen(true);
  };

  const openAddModalForDevice = (deviceId: number) => {
    if (!Number.isInteger(deviceId) || deviceId <= 0) return;
    const selectedDeviceId = String(deviceId);
    setDraft({
      ...EMPTY_DRAFT,
      deviceId: selectedDeviceId,
      deviceIds: [selectedDeviceId],
    });
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext(undefined);
    setRequiredDeviceId(deviceId);
    setIsModalOpen(true);
  };

  const openEditModal = async (project: any) => {
    let currentPos = dynamicPoOptions;
    if (currentPos.length === 0 && typeof catalog?.getPoOptions === "function") {
      try { currentPos = await catalog.getPoOptions(); setDynamicPoOptions(currentPos); } catch {}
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
      deviceId: project.deviceId ? String(project.deviceId) : "",
      deviceIds: (project.deviceIds && project.deviceIds.length > 0
        ? project.deviceIds
        : project.deviceId ? [project.deviceId] : [])
        .map((deviceId: number) => String(deviceId)),
      poId: project.poId ? String(project.poId) : "",
      slaDefinitionId: project.slaDefinitionId ? String(project.slaDefinitionId) : "",
    });
    setEditingId(project.id);
    setFormError(undefined);
    setCreationContext(undefined);
    setRequiredDeviceId(undefined);
    setIsModalOpen(true);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    
    if (!draft.code.trim()) { setFormError("Vui lòng nhập Mã dự án."); return; }
    if (!draft.projectName.trim()) { setFormError("Vui lòng nhập Tên dự án."); return; }
    if (!draft.customerName.trim()) { setFormError("Vui lòng chọn Khách hàng."); return; }
    const selectedDeviceIds = Array.from(new Set([
      ...(Array.isArray(draft.deviceIds) ? draft.deviceIds : []),
      ...(requiredDeviceId ? [String(requiredDeviceId)] : []),
    ].map((deviceId) => Number(deviceId)).filter(
      (deviceId) => Number.isInteger(deviceId) && deviceId > 0,
    )));
    const cStart = parseDateFilter(draft.customerServiceStartAt);
    const cEnd = parseDateFilter(draft.customerServiceEndAt);
    
    if (cStart && cEnd && cStart >= cEnd) {
      setFormError("Thời hạn Service: Ngày bắt đầu không được lớn hơn hoặc bằng ngày kết thúc.");
      return;
    }
    
    setFormError(undefined);
    try {
      await onSave({
        ...draft,
        customerName: creationContext ? String(creationContext.customerId) : draft.customerName,
        customerServiceStartAt: cStart,
        customerServiceEndAt: cEnd,
        deviceId: selectedDeviceIds[0],
        deviceIds: selectedDeviceIds,
        poId: draft.poId ? Number(draft.poId) : undefined,
        slaDefinitionId: draft.slaDefinitionId ? Number(draft.slaDefinitionId) : undefined,
      }, editingId);
      closeModal();
    } catch (err: any) {
      setFormError(err.message || String(err));
    }
  };

  const customerWarning = CustomerServiceWarningPolicy.calculate(
    parseDateFilter(draft.customerServiceEndAt) || undefined,
  );

  return { draft, setDraft, customerWarning, editingId, formError, setFormError, isModalOpen, setIsModalOpen, creationContext, requiredDeviceId, closeModal, openAddModal, openAddModalForCustomer, openAddModalForCustomerAndDevice, openAddModalForDevice, openEditModal, handleSave };
};
