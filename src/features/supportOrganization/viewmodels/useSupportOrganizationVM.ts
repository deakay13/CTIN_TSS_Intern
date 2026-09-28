import * as React from "react";

import type { ISupportAccess } from "@features/supportAccess";
import { toSupportDataAccessMessage } from "@features/supportCore";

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
        error: toSupportDataAccessMessage(error, "Không thể tải tổ chức HTKT.", "Nhóm và năng lực"),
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
      setState((current) => ({ ...current, error: toSupportDataAccessMessage(error, "Không thể đồng bộ HRM.", "Nhân sự TSS") }));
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
      setState((current) => ({ ...current, error: toSupportDataAccessMessage(error, "Không thể lưu phân bổ HTKT.", "Nhóm và năng lực") }));
      return false;
    } finally {
      setState((current) => ({ ...current, isSaving: false }));
    }
  }, [actor, reload, service]);

  return { ...state, reload, synchronize, saveStaff };
};
