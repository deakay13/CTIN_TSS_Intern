import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";

import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import type { ITicketChannel, ITicketChannelDraft } from "../models/ITicketChannel";
import type { ITicketChannelRepository } from "../repositories/interfaces/ITicketChannelRepository";
import TicketChannelManagementService from "../services/TicketChannelManagementService";
import { getTicketChannelDraftErrors } from "../services/TicketChannelPolicy";
import { useMdmAccess } from "../ui/MdmAccessContext";

export type TicketChannelStatusFilter = "all" | "active" | "inactive";

export const EMPTY_TICKET_CHANNEL_DRAFT: ITicketChannelDraft = {
  code: "",
  label: "",
  isActive: true,
  sortOrder: 0,
  isSystem: false,
};

export const useTicketChannelManagerVM = (repository: ITicketChannelRepository) => {
  const { access } = useMdmAccess();
  const authorizerRef = React.useRef(access);
  authorizerRef.current = access;
  const authorizer = React.useMemo(() => ({
    require: (action: Parameters<typeof access.require>[0]) => authorizerRef.current.require(action),
  }), []);
  const service = React.useMemo(
    () => new TicketChannelManagementService(repository, authorizer),
    [authorizer, repository],
  );

  const [records, setRecords] = React.useState<readonly ITicketChannel[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [formError, setFormError] = React.useState<string>();
  const [operationError, setOperationError] = React.useState<string>();
  const [saveSuccessVersion, setSaveSuccessVersion] = React.useState(0);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<TicketChannelStatusFilter>("all");
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ITicketChannel>();
  const [draft, setDraft] = React.useState<ITicketChannelDraft>(EMPTY_TICKET_CHANNEL_DRAFT);
  const [confirmation, setConfirmation] = React.useState<"deactivate">();
  const [showValidation, setShowValidation] = React.useState(false);

  const reload = React.useCallback(async () => {
    setIsLoading(true);
    setError(undefined);
    try {
      setRecords(await service.list());
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể tải danh mục kênh tiếp nhận.", "Kênh tiếp nhận"));
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  React.useEffect(() => { void reload(); }, [reload]);

  const filteredRecords = React.useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase();
    return records.filter((record) => {
      const matchesText = !keyword || `${record.code} ${record.label}`.toLocaleLowerCase().includes(keyword);
      const matchesStatus = status === "all" || (status === "active" ? record.isActive : !record.isActive);
      return matchesText && matchesStatus;
    });
  }, [records, search, status]);

  const openCreate = React.useCallback(() => {
    setEditing(undefined);
    setDraft({ ...EMPTY_TICKET_CHANNEL_DRAFT, sortOrder: records.length ? Math.max(...records.map((item) => item.sortOrder)) + 10 : 10 });
    setFormError(undefined);
    setOperationError(undefined);
    setShowValidation(false);
    setIsFormOpen(true);
  }, [records]);

  const openEdit = React.useCallback((record: ITicketChannel) => {
    setEditing(record);
    setDraft({
      code: record.code,
      label: record.label,
      isActive: record.isActive,
      sortOrder: record.sortOrder,
      isSystem: record.isSystem,
    });
    setFormError(undefined);
    setOperationError(undefined);
    setShowValidation(false);
    setIsFormOpen(true);
  }, []);

  const closeForm = React.useCallback(() => {
    if (isSaving) return;
    setIsFormOpen(false);
    setEditing(undefined);
    setFormError(undefined);
    setConfirmation(undefined);
    setShowValidation(false);
  }, [isSaving]);

  const persist = React.useCallback(async (confirmed = false) => {
    setIsSaving(true);
    setFormError(undefined);
    setOperationError(undefined);
    try {
      await service.save(draft, editing?.id, {
        expectedEtag: editing?.etag,
        confirmReferencedDeactivation: confirmed,
      });
      await reload();
      setIsFormOpen(false);
      setEditing(undefined);
      setConfirmation(undefined);
      setSaveSuccessVersion((current) => current + 1);
    } catch (caught) {
      const message = toSupportDataAccessMessage(caught, "Không thể lưu kênh tiếp nhận.", "Kênh tiếp nhận");
      setFormError(message);
      setOperationError(message);
    } finally {
      setIsSaving(false);
    }
  }, [draft, editing, reload, service]);

  const requestSave = React.useCallback(() => {
    const errors = Object.values(getTicketChannelDraftErrors(draft)).filter(Boolean);
    if (errors.length > 0) {
      setShowValidation(true);
      setFormError(`Vui lòng kiểm tra ${errors.length} nội dung chưa hợp lệ bên dưới.`);
      return;
    }
    if (editing?.isActive && !draft.isActive) {
      setConfirmation("deactivate");
      return;
    }
    void persist(false);
  }, [draft.isActive, editing, persist]);

  const confirmSave = React.useCallback(() => { void persist(true); }, [persist]);

  return {
    records,
    filteredRecords,
    isLoading,
    isSaving,
    error,
    formError,
    operationError,
    saveSuccessVersion,
    search,
    status,
    isFormOpen,
    editing,
    draft,
    validationErrors: showValidation ? getTicketChannelDraftErrors(draft) : {},
    confirmation,
    canManage: access.can(MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_MANAGE),
    setSearch,
    setStatus,
    setDraft,
    reload,
    openCreate,
    openEdit,
    closeForm,
    requestSave,
    confirmSave,
    cancelConfirmation: () => setConfirmation(undefined),
  };
};
