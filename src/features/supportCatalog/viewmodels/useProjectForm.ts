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
  poIds: string[];
  slaDefinitionId: string;
  administrativeIsActive: boolean;
  etag: string;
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
  poIds: [],
  slaDefinitionId: "",
  administrativeIsActive: true,
  etag: "",
};

export interface IProjectCreationContext {
  readonly customerId: number;
  readonly customerCode: string;
  readonly customerName: string;
  readonly deviceId?: number;
}

const sameStringSet = (left: readonly string[] = [], right: readonly string[] = []): boolean => {
  const normalizedLeft = Array.from(new Set(left)).sort();
  const normalizedRight = Array.from(new Set(right)).sort();
  return normalizedLeft.length === normalizedRight.length
    && normalizedLeft.every((value, index) => value === normalizedRight[index]);
};

const hasProjectFieldsChanged = (draft: IProjectFormValues, original: IProjectFormValues): boolean => (
  draft.code !== original.code
  || draft.projectName !== original.projectName
  || draft.customerName !== original.customerName
  || draft.customerServiceStartAt !== original.customerServiceStartAt
  || draft.customerServiceEndAt !== original.customerServiceEndAt
  || draft.poId !== original.poId
  || !sameStringSet(draft.poIds || [], original.poIds || [])
  || draft.slaDefinitionId !== original.slaDefinitionId
  || draft.administrativeIsActive !== original.administrativeIsActive
);

export const useProjectForm = (
  onSave: (draft: any, id?: number) => Promise<any>,
  parseDateFilter: (val?: string) => Date | null,
  formatDateDisplay: (date: any) => string,
  dynamicDeviceOptions: any[],
  dynamicPoOptions: any[],
  dynamicCategories: any[],
  setDynamicDeviceOptions: any,
  setDynamicPoOptions: any,
  catalog: any,
  onAddDeviceIds?: (projectId: number, deviceIds: readonly number[]) => Promise<any>,
) => {
  const [draft, setDraft] = React.useState<IProjectFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [creationContext, setCreationContext] = React.useState<IProjectCreationContext>();
  const [requiredDeviceId, setRequiredDeviceId] = React.useState<number>();
  const [originalDraft, setOriginalDraft] = React.useState<IProjectFormValues>();
  const [originalAdministrativeIsActive, setOriginalAdministrativeIsActive] = React.useState<boolean>();
  const [originalDeviceIds, setOriginalDeviceIds] = React.useState<string[]>([]);
  const [isConfirmationOpen, setIsConfirmationOpen] = React.useState(false);

  const closeModal = () => {
    setIsModalOpen(false);
    setCreationContext(undefined);
    setRequiredDeviceId(undefined);
    setOriginalDraft(undefined);
    setOriginalAdministrativeIsActive(undefined);
    setOriginalDeviceIds([]);
    setIsConfirmationOpen(false);
    setDraft(EMPTY_DRAFT);
    setFormError(undefined);
  };

  const openAddModal = React.useCallback(() => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext(undefined);
    setRequiredDeviceId(undefined);
    setOriginalDraft(undefined);
    setOriginalAdministrativeIsActive(undefined);
    setOriginalDeviceIds([]);
    setIsConfirmationOpen(false);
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
    setOriginalDraft(undefined);
    setOriginalAdministrativeIsActive(undefined);
    setOriginalDeviceIds([]);
    setIsConfirmationOpen(false);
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
    setOriginalDraft(undefined);
    setOriginalAdministrativeIsActive(undefined);
    setOriginalDeviceIds([]);
    setIsConfirmationOpen(false);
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
    setOriginalDraft(undefined);
    setOriginalAdministrativeIsActive(undefined);
    setOriginalDeviceIds([]);
    setIsConfirmationOpen(false);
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

    const selectedDeviceIds = (project.deviceIds && project.deviceIds.length > 0
      ? project.deviceIds
      : project.deviceId ? [project.deviceId] : [])
      .map((deviceId: number) => String(deviceId));
    const selectedPoIds = (project.poIds && project.poIds.length > 0
      ? project.poIds
      : project.poId ? [project.poId] : [])
      .map((poId: number) => String(poId));
    const initialDraft: IProjectFormValues = {
      code: project.code || "",
      projectName: project.projectName || project.code || "",
      customerName: matchedCustomerId,
      customerServiceStartAt: formatDateDisplay(project.customerServiceStartAt),
      customerServiceEndAt: formatDateDisplay(project.customerServiceEndAt),
      deviceId: project.deviceId ? String(project.deviceId) : "",
      deviceIds: selectedDeviceIds,
      poId: selectedPoIds[0] || "",
      poIds: selectedPoIds,
      slaDefinitionId: project.slaDefinitionId ? String(project.slaDefinitionId) : "",
      administrativeIsActive: project.administrativeIsActive !== false,
      etag: project.etag || "",
    };
    setDraft(initialDraft);
    setEditingId(project.id);
    setFormError(undefined);
    setCreationContext(undefined);
    setRequiredDeviceId(undefined);
    setOriginalDraft(initialDraft);
    setOriginalAdministrativeIsActive(project.administrativeIsActive !== false);
    setOriginalDeviceIds(selectedDeviceIds);
    setIsConfirmationOpen(false);
    setIsModalOpen(true);
  };

  const saveDraft = async () => {
    const selectedDeviceIds = Array.from(new Set([
      ...(Array.isArray(draft.deviceIds) ? draft.deviceIds : []),
      ...(requiredDeviceId ? [String(requiredDeviceId)] : []),
    ].map((deviceId) => Number(deviceId)).filter(
      (deviceId) => Number.isInteger(deviceId) && deviceId > 0,
    )));
    const selectedPoIds = Array.from(new Set([
      ...(Array.isArray(draft.poIds) ? draft.poIds : []),
      ...(draft.poId ? [draft.poId] : []),
    ].map((poId) => Number(poId)).filter(
      (poId) => Number.isInteger(poId) && poId > 0,
    )));
    const cStart = parseDateFilter(draft.customerServiceStartAt);
    const cEnd = parseDateFilter(draft.customerServiceEndAt);

    setFormError(undefined);
    try {
      const addedDeviceIds = selectedDeviceIds.filter(
        (deviceId) => !originalDeviceIds.includes(String(deviceId)),
      );
      const removedDevice = originalDeviceIds.some(
        (deviceId) => !selectedDeviceIds.includes(Number(deviceId)),
      );
      if (editingId !== undefined
        && originalDraft
        && onAddDeviceIds
        && addedDeviceIds.length > 0
        && !removedDevice
        && !hasProjectFieldsChanged(draft, originalDraft)) {
        await onAddDeviceIds(editingId, addedDeviceIds);
        closeModal();
        return;
      }
      await onSave({
        ...draft,
        customerName: creationContext ? String(creationContext.customerId) : draft.customerName,
        customerServiceStartAt: cStart,
        customerServiceEndAt: cEnd,
        deviceId: selectedDeviceIds[0],
        deviceIds: selectedDeviceIds,
        poId: selectedPoIds[0],
        poIds: selectedPoIds,
        slaDefinitionId: draft.slaDefinitionId ? Number(draft.slaDefinitionId) : undefined,
        administrativeIsActive: draft.administrativeIsActive,
        etag: draft.etag || undefined,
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

    if (!draft.code.trim()) { setFormError("Vui lòng nhập Mã dự án."); return; }
    if (!draft.projectName.trim()) { setFormError("Vui lòng nhập Tên dự án."); return; }
    if (!draft.customerName.trim()) { setFormError("Vui lòng chọn Khách hàng."); return; }
    const selectedDeviceIds = Array.from(new Set([
      ...(Array.isArray(draft.deviceIds) ? draft.deviceIds : []),
      ...(requiredDeviceId ? [String(requiredDeviceId)] : []),
    ].map((deviceId) => Number(deviceId)).filter(
      (deviceId) => Number.isInteger(deviceId) && deviceId > 0,
    )));
    const removedDevice = originalDeviceIds.some((deviceId) => !selectedDeviceIds.includes(Number(deviceId)));
    const deactivating = originalAdministrativeIsActive === true && draft.administrativeIsActive === false;
    if (deactivating || removedDevice) {
      setIsConfirmationOpen(true);
      return;
    }
    const cStart = parseDateFilter(draft.customerServiceStartAt);
    const cEnd = parseDateFilter(draft.customerServiceEndAt);

    if (cStart && cEnd && cStart >= cEnd) {
      setFormError("Thời hạn Service: Ngày bắt đầu không được lớn hơn hoặc bằng ngày kết thúc.");
      return;
    }

    await saveDraft();
  };

  const customerWarning = CustomerServiceWarningPolicy.calculate(
    parseDateFilter(draft.customerServiceEndAt) || undefined,
  );

  return {
    draft, setDraft, customerWarning, editingId, formError, setFormError, isModalOpen, setIsModalOpen,
    creationContext, requiredDeviceId, isConfirmationOpen,
    confirmSave,
    cancelConfirmation: () => setIsConfirmationOpen(false),
    closeModal, openAddModal, openAddModalForCustomer, openAddModalForCustomerAndDevice, openAddModalForDevice, openEditModal, handleSave,
  };
};
