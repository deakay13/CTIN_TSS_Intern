import * as React from "react";

import type { ISupportAccess } from "@features/supportAccess";

import type {
  IHrmCenterEmployee,
  ISupportOrganizationRepository,
  ISupportStaff,
  ISupportStaffDraft,
} from "../models/ISupportOrganization";
import SupportOrganizationService from "../services/SupportOrganizationService";

export interface IUseSupportOrganizationVMOptions {
  actor: ISupportAccess;
  repository: ISupportOrganizationRepository;
}

interface ISupportOrganizationState {
  directory: readonly IHrmCenterEmployee[];
  staff: readonly ISupportStaff[];
  isLoading: boolean;
  isSynchronizing: boolean;
  isSaving: boolean;
  error?: string;
}

const INITIAL_STATE: ISupportOrganizationState = {
  directory: [],
  staff: [],
  isLoading: true,
  isSynchronizing: false,
  isSaving: false,
};

export const useSupportOrganizationVM = ({ actor, repository }: IUseSupportOrganizationVMOptions) => {
  const service = React.useMemo(() => new SupportOrganizationService(repository), [repository]);
  const [state, setState] = React.useState<ISupportOrganizationState>(INITIAL_STATE);

  const reload = React.useCallback(async (): Promise<void> => {
    setState((current) => ({ ...current, isLoading: true, error: undefined }));
    try {
      const [directory, staff] = await Promise.all([repository.getDirectory(), repository.getStaff()]);
      setState((current) => ({ ...current, directory, staff, isLoading: false }));
    } catch (error) {
      setState((current) => ({
        ...current,
        isLoading: false,
        error: error instanceof Error ? error.message : "Không thể tải tổ chức HTKT.",
      }));
    }
  }, [repository]);

  React.useEffect(() => { void reload(); }, [reload]);

  const synchronize = React.useCallback(async (): Promise<void> => {
    setState((current) => ({ ...current, isSynchronizing: true, error: undefined }));
    try {
      await service.synchronize(actor);
      await reload();
    } catch (error) {
      setState((current) => ({ ...current, error: error instanceof Error ? error.message : "Không thể đồng bộ HRM." }));
    } finally {
      setState((current) => ({ ...current, isSynchronizing: false }));
    }
  }, [actor, reload, service]);

  const saveStaff = React.useCallback(async (draft: ISupportStaffDraft, id?: number): Promise<boolean> => {
    setState((current) => ({ ...current, isSaving: true, error: undefined }));
    try {
      await service.saveStaff(actor, draft, id);
      await reload();
      return true;
    } catch (error) {
      setState((current) => ({ ...current, error: error instanceof Error ? error.message : "Không thể lưu phân bổ HTKT." }));
      return false;
    } finally {
      setState((current) => ({ ...current, isSaving: false }));
    }
  }, [actor, reload, service]);

  return { ...state, reload, synchronize, saveStaff };
};
