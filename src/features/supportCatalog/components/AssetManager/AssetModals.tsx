import * as React from "react";
import { AssetFormModal } from "./AssetFormModal";
import type { VendorOption } from "../AssetCatalogManager";
import type { useDeviceSupportPeriods } from "../../viewmodels/useDeviceSupportPeriods";
import type { IAsset } from "../../models/IAsset";
import Modal from "@core/ui/Modal/Modal";
import { DeviceSupportPeriodEditor } from "./DeviceSupportPeriodEditor";
import { getAssetPrimaryGridColumns } from "./AssetFormModal";

export interface IAssetModalsProps {
  formVM: any;
  vm: any;
  isMobile: boolean;
  isTablet: boolean;
  projectFormOptions: any[];
  vendorFormOpts: VendorOption[];
  statusFormOptions: any[];
  onSkipDevice?: () => void;
  supportPeriodsVM?: ReturnType<typeof useDeviceSupportPeriods>;
  projectsError?: string;
  onRetryProjects?: () => void;
  vendorsError?: string;
  isVendorsLoading?: boolean;
  onRetryVendors?: () => void;
  supportViewerAsset?: IAsset;
  onCloseSupportViewer?: () => void;
}

export const AssetModals: React.FC<IAssetModalsProps> = ({
  formVM,
  vm,
  isMobile,
  isTablet,
  projectFormOptions,
  vendorFormOpts,
  statusFormOptions,
  onSkipDevice,
  supportPeriodsVM, projectsError, onRetryProjects,
  vendorsError, isVendorsLoading, onRetryVendors,
  supportViewerAsset, onCloseSupportViewer,
}) => {
  return (
    <>
      {supportViewerAsset && supportPeriodsVM && <Modal isOpen={true} onClose={() => onCloseSupportViewer?.()}
        title={`Thời hạn hỗ trợ — ${supportViewerAsset.serialNumber}`} size={isMobile ? "fullscreen" : isTablet ? "medium" : "large"} headerIcon="Calendar">
        <DeviceSupportPeriodEditor vm={supportPeriodsVM} deviceId={supportViewerAsset.id} projectOptions={projectFormOptions}
          columns={getAssetPrimaryGridColumns(isMobile, isTablet)} disabled={false} />
      </Modal>}
      <AssetFormModal
        isOpen={formVM.isModalOpen} onClose={formVM.closeModal} editingId={formVM.editingId}
        draft={formVM.draft} setDraft={formVM.setDraft} formError={formVM.formError} vmError={vm.error}
        isSaving={vm.isSaving || formVM.isSubmitting} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet}
        projectFormOptions={projectFormOptions}
        vendorFormOptions={vendorFormOpts} statusFormOptions={statusFormOptions} creationContext={formVM.creationContext}
        onSkipDevice={onSkipDevice}
        isConfirmationOpen={formVM.isConfirmationOpen} onConfirmSave={formVM.confirmSave} onCancelConfirmation={formVM.cancelConfirmation}
        supportPeriodsVM={supportPeriodsVM} projectsError={projectsError} onRetryProjects={onRetryProjects}
        vendorsError={vendorsError} isVendorsLoading={isVendorsLoading} onRetryVendors={onRetryVendors}
      />

    </>
  );
};
