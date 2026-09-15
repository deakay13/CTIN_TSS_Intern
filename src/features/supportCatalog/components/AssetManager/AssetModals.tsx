import * as React from "react";
import { AssetFormModal } from "./AssetFormModal";
import type { VendorOption } from "../AssetCatalogManager";

export interface IAssetModalsProps {
  formVM: any;
  vm: any;
  isMobile: boolean;
  isTablet: boolean;
  projectFormOptions: any[];
  vendorFormOpts: VendorOption[];
  statusFormOptions: any[];
  onSkipDevice?: () => void;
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
}) => {
  return (
    <>
      <AssetFormModal
        isOpen={formVM.isModalOpen} onClose={formVM.closeModal} editingId={formVM.editingId}
        draft={formVM.draft} setDraft={formVM.setDraft} formError={formVM.formError} vmError={vm.error}
        isSaving={vm.isSaving} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet}
        projectFormOptions={projectFormOptions}
        vendorFormOptions={vendorFormOpts} statusFormOptions={statusFormOptions} creationContext={formVM.creationContext}
        onSkipDevice={onSkipDevice}
        isConfirmationOpen={formVM.isConfirmationOpen} onConfirmSave={formVM.confirmSave} onCancelConfirmation={formVM.cancelConfirmation}
      />

    </>
  );
};
