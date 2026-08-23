import * as React from "react";
import type { IAsset } from "../../models/IAsset";
import { AssetFormModal } from "./AssetFormModal";
import { ExcelImportModal } from "../ExcelImportModal";
import { RmaReplacementModal, RmaSidePanel, type IAssetRmaCase } from "../../../assets";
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
  isRmaFormOpen: boolean;
  setIsRmaFormOpen: (open: boolean) => void;
  isRmaHistoryOpen: boolean;
  setIsRmaHistoryOpen: (open: boolean) => void;
  rmaTargetAsset: IAsset | null;
  catalog: ISupportCatalogManagement;
  ticketOptions: any[];
  employeeOptions: any[];
  handleRmaSubmit: (draft: any) => Promise<void>;
  rmaCases: readonly IAssetRmaCase[];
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
  isRmaFormOpen,
  setIsRmaFormOpen,
  isRmaHistoryOpen,
  setIsRmaHistoryOpen,
  rmaTargetAsset,
  catalog,
  ticketOptions,
  employeeOptions,
  handleRmaSubmit,
  rmaCases,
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

      <RmaReplacementModal
        isOpen={isRmaFormOpen}
        onClose={() => setIsRmaFormOpen(false)}
        asset={rmaTargetAsset}
        checkSerialExists={async (serial) => {
          if (catalog.checkSerialExists) return await catalog.checkSerialExists(serial);
          return false;
        }}
        ticketOptions={ticketOptions}
        employeeOptions={employeeOptions}
        onSubmit={handleRmaSubmit}
        isMobile={isMobile}
      />

      <RmaSidePanel
        isOpen={isRmaHistoryOpen}
        onClose={() => setIsRmaHistoryOpen(false)}
        assetId={rmaTargetAsset?.id || 0}
        assetCode={rmaTargetAsset?.assetCode || ""}
        history={rmaTargetAsset ? rmaCases.filter((c: any) => c.assetId === rmaTargetAsset.id) : []}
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
