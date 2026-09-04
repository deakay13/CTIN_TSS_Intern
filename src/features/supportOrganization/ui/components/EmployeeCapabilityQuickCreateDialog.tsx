import * as React from "react";
import { SidePanel } from "@core/ui";
import { PageState } from "@core/ui/page/PageState";

import type {
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityDraft,
} from "../../domain/models/EmployeeCapability";
import type { EmployeeCapabilityService } from "../../services/EmployeeCapabilityService";
import { EmployeeCapabilityViewModel } from "../viewModels/EmployeeCapabilityViewModel";
import {
  EmployeeCapabilityFormDialog,
  type IEmployeeCapabilityFormInitialValues,
} from "./EmployeeCapabilityFormDialog";

export interface IEmployeeCapabilityQuickCreateDialogProps {
  readonly isOpen: boolean;
  readonly service: EmployeeCapabilityService;
  readonly initialValues?: IEmployeeCapabilityFormInitialValues;
  onDismiss(): void;
  onCreated(): Promise<void> | void;
}

export const EmployeeCapabilityQuickCreateDialog: React.FC<
  IEmployeeCapabilityQuickCreateDialogProps
> = ({
  isOpen,
  service,
  initialValues,
  onDismiss,
  onCreated,
}) => {
  const viewModel = React.useMemo(() => new EmployeeCapabilityViewModel(service), [service]);
  const [, forceRender] = React.useReducer((value) => value + 1, 0);

  const loadSnapshot = React.useCallback(async (): Promise<void> => {
    const request = viewModel.load();
    forceRender();
    await request;
    forceRender();
  }, [viewModel]);

  React.useEffect(() => {
    if (!isOpen) return;
    void loadSnapshot();
  }, [isOpen, loadSnapshot]);

  const save = React.useCallback(async (
    draft: IEmployeeCapabilityDraft,
  ): Promise<boolean> => {
    const request = viewModel.save(draft);
    forceRender();
    const saved = await request;
    forceRender();
    if (!saved) return false;
    await onCreated();
    return true;
  }, [onCreated, viewModel]);

  const saveBatch = React.useCallback(async (
    draft: IEmployeeCapabilityBatchDraft,
  ): Promise<boolean> => {
    const request = viewModel.saveBatch(draft);
    forceRender();
    const saved = await request;
    forceRender();
    if (!saved) return false;
    await onCreated();
    return true;
  }, [onCreated, viewModel]);

  if (!isOpen) return null;

  const hasReferenceData = viewModel.snapshot.employees.length > 0
    && viewModel.snapshot.domains.length > 0
    && viewModel.snapshot.specializations.length > 0;

  if (viewModel.isLoading || (!hasReferenceData && !viewModel.errorMessage)) {
    return (
      <SidePanel
        isOpen
        onClose={onDismiss}
        title="Bổ sung năng lực"
        headerIcon="PeopleAdd"
        width="wide"
      >
        <PageState kind="loading" message="Đang tải dữ liệu năng lực..." />
      </SidePanel>
    );
  }

  if (viewModel.errorMessage && !hasReferenceData) {
    return (
      <SidePanel
        isOpen
        onClose={onDismiss}
        title="Bổ sung năng lực"
        headerIcon="PeopleAdd"
        width="wide"
      >
        <PageState
          kind="error"
          message={viewModel.errorMessage}
          action={{
            label: "Thử lại",
            onClick: () => void loadSnapshot(),
          }}
        />
      </SidePanel>
    );
  }

  return (
    <EmployeeCapabilityFormDialog
      isOpen
      snapshot={viewModel.snapshot}
      initialValues={initialValues}
      isSaving={viewModel.isSaving}
      errorMessage={viewModel.errorMessage}
      loadProjectOptions={(keyword, nextLink) =>
        viewModel.getProjectPage(keyword, nextLink)}
      onDismiss={onDismiss}
      onSave={save}
      onSaveBatch={saveBatch}
    />
  );
};
