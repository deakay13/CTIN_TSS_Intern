import * as React from "react";
import { AssetFormModal } from "./AssetFormModal";
import { ExcelImportModal } from "../ExcelImportModal";
import type { VendorOption } from "../AssetCatalogManager";
import type { ISupportCatalogManagement } from "../../models/ISupportCatalogManagement";

export interface IAssetModalsProps {
  formVM: any;
  vm: any;
  isMobile: boolean;
  isTablet: boolean;
  projectFormOptions: any[];
  vendorFormOpts: VendorOption[];
  statusFormOptions: any[];
  catalog: ISupportCatalogManagement;
  handleImportAssets: (validRows: any[]) => Promise<void>;
}

export const AssetModals: React.FC<IAssetModalsProps> = ({
  formVM,
  vm,
  isMobile,
  isTablet,
  projectFormOptions,
  vendorFormOpts,
  statusFormOptions,
  catalog,
  handleImportAssets,
}) => {
  return (
    <>
      <AssetFormModal
        isOpen={formVM.isModalOpen} onClose={formVM.closeModal} editingId={formVM.editingId}
        draft={formVM.draft} setDraft={formVM.setDraft} formError={formVM.formError} vmError={vm.error}
        isSaving={vm.isSaving} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet}
        projectFormOptions={projectFormOptions}
        vendorFormOptions={vendorFormOpts} statusFormOptions={statusFormOptions} creationContext={formVM.creationContext}
      />

      <ExcelImportModal
        isOpen={formVM.isImportModalOpen}
        onClose={() => formVM.setIsImportModalOpen(false)}
        entityType="assets"
        validateKeysAsync={async (keys) => {
          if (catalog.findDuplicateSerials) return await catalog.findDuplicateSerials(keys);
          return new Set<string>();
        }}
        onImportConfirm={handleImportAssets}
      />
    </>
  );
};
