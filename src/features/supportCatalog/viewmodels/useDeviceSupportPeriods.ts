import * as React from "react";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import type { IProjectDeviceSupportPeriod, IProjectPo, IDeviceSupportPeriodDraft } from "../models/IProjectPo";
import type { DeviceSupportPeriodService } from "../services/DeviceSupportPeriodService";
import { normalizeSupportPeriodDate } from "@features/supportCore/helpers/supportPeriodPolicy";

export interface IDeviceSupportPeriodForm {
  id?: number;
  projectId: string;
  projectPoId: string;
  supportStartAt: string;
  supportEndAt: string;
  etag?: string;
}
const emptyPeriod = (): IDeviceSupportPeriodForm => ({ projectId: "", projectPoId: "", supportStartAt: "", supportEndAt: "" });

export function useDeviceSupportPeriods(catalog: ISupportCatalogManagement, service: DeviceSupportPeriodService,
  isOpen: boolean, deviceId: number | undefined, canManage: boolean, onChanged: () => Promise<void>) {
  const [periods, setPeriods] = React.useState<readonly IProjectDeviceSupportPeriod[]>([]);
  const [draft, setDraft] = React.useState<IDeviceSupportPeriodForm>();
  const [pos, setPos] = React.useState<readonly IProjectPo[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [poError, setPoError] = React.useState<string>();
  const [poLoading, setPoLoading] = React.useState(false);
  const [validationAttempted, setValidationAttempted] = React.useState(false);
  const [isConfirmationOpen, setIsConfirmationOpen] = React.useState(false);
  const readGeneration = React.useRef(0);
  const reload = React.useCallback(async () => {
    const generation = ++readGeneration.current;
    setError(undefined);
    if (!deviceId) { setPeriods([]); return; }
    setLoading(true);
    try {
      const rows = await service.list(deviceId);
      if (generation === readGeneration.current) setPeriods(rows);
    } catch (caught) {
      if (generation === readGeneration.current) setError(caught instanceof Error ? caught.message : String(caught));
    } finally { if (generation === readGeneration.current) setLoading(false); }
  }, [deviceId, service]);
  React.useEffect(() => {
    if (isOpen) { void reload(); }
    else { readGeneration.current++; setDraft(undefined); setPeriods([]); setError(undefined); setLoading(false); setValidationAttempted(false); setIsConfirmationOpen(false); }
    return () => { readGeneration.current++; };
  }, [isOpen, reload]);
  React.useEffect(() => {
    if (isOpen && canManage && !draft) setDraft(emptyPeriod());
  }, [isOpen, canManage, draft]);

  const hasPending = Boolean(draft && (draft.id !== undefined || draft.projectId || draft.projectPoId || draft.supportStartAt || draft.supportEndAt));

  const projectId = draft?.projectId;
  const [poRevision, setPoRevision] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    setPos([]); setPoError(undefined); setPoLoading(false);
    if (!projectId) return;
    setPoLoading(true);
    if (!catalog.listProjectPos) { setPoError("Không thể tải PO của dự án."); setPoLoading(false); return; }
    void catalog.listProjectPos(Number(projectId)).then(rows => {
      if (active) setPos(rows);
    }).catch(caught => { if (active) setPoError(caught instanceof Error ? caught.message : String(caught)); })
      .finally(() => { if (active) setPoLoading(false); });
    return () => { active = false; };
  }, [catalog, projectId, poRevision]);

  const toInput = (): IDeviceSupportPeriodDraft => {
    if (!draft?.projectId) throw new Error("Vui lòng chọn Dự án cho khoảng hỗ trợ.");
    return { projectId: Number(draft.projectId), projectPoId: draft.projectPoId ? Number(draft.projectPoId) : undefined,
      supportStartAt: normalizeSupportPeriodDate(draft.supportStartAt), supportEndAt: normalizeSupportPeriodDate(draft.supportEndAt), etag: draft.etag };
  };
  const validatePending = async () => {
    if (!hasPending) return;
    setValidationAttempted(true);
    if (!canManage) throw new Error("Bạn chưa có quyền quản lý thời hạn hỗ trợ của thiết bị và dự án.");
    await service.validate(deviceId || 1, toInput(), draft.id);
  };
  const savePending = async (savedDeviceId: number): Promise<void> => {
    if (!draft || !hasPending) return;
    await validatePending();
    if (!canManage) throw new Error("Bạn chưa có quyền quản lý thời hạn hỗ trợ.");
    setSaving(true); setError(undefined);
    try {
      await service.save(savedDeviceId, toInput(), draft.id);
      setDraft(undefined);
    } finally { setSaving(false); }
  };
  const save = async () => {
    if (!deviceId) return;
    try { await savePending(deviceId); await reload(); await onChanged(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : String(caught)); }
  };
  const fieldErrors: { projectId?: string; supportStartAt?: string; supportEndAt?: string } = {};
  if (validationAttempted && draft) {
    if (!draft.projectId) fieldErrors.projectId = "Vui lòng chọn Dự án.";
    for (const field of ["supportStartAt", "supportEndAt"] as const) {
      try { normalizeSupportPeriodDate(draft[field]); } catch { fieldErrors[field] = "Ngày không hợp lệ."; }
    }
    if (!fieldErrors.supportStartAt && !fieldErrors.supportEndAt && draft.supportStartAt && draft.supportEndAt && draft.supportStartAt > draft.supportEndAt) {
      fieldErrors.supportEndAt = "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.";
    }
  }
  return { periods, draft, hasPending, setDraft, pos, loading, saving, error, poError, poLoading, canManage,
    fieldErrors,
    reload, retryPos: () => setPoRevision(value => value + 1), validatePending, savePending, save,
    isConfirmationOpen,
    requestSave: () => { if (draft?.id) setIsConfirmationOpen(true); else void save(); },
    confirmSave: () => { setIsConfirmationOpen(false); void save(); },
    cancelConfirmation: () => setIsConfirmationOpen(false),
    add: () => { setError(undefined); setValidationAttempted(false); setDraft(emptyPeriod()); }, cancel: () => { setDraft(emptyPeriod()); setValidationAttempted(false); },
    edit: (period: IProjectDeviceSupportPeriod) => { setError(undefined); setValidationAttempted(false); setDraft({ id: period.id,
      projectId: String(period.projectId), projectPoId: period.projectPoId ? String(period.projectPoId) : "",
      supportStartAt: period.supportStartAt || "", supportEndAt: period.supportEndAt || "", etag: period.etag }); },
  };
}
