import * as React from "react";
import ActionButton from "@core/ui/buttons/ActionButton";

export interface IAssetActionButtonsProps {
  isMobile: boolean;
  hasManageRole: boolean;
  canImport: boolean;
  onImportClick: () => void;
  onAddClick: () => void;
}

export const AssetActionButtons: React.FC<IAssetActionButtonsProps> = ({
  isMobile,
  hasManageRole,
  canImport,
  onImportClick,
  onAddClick,
}) => {
  if (isMobile) return null;
  if (!hasManageRole && !canImport) return null;

  return (
    <>
      <style>{`
        .excel-import-btn {
          background-color: #f0fdf4 !important;
          color: #107c41 !important;
          border: 1px solid #107c41 !important;
          font-weight: 600 !important;
        }
        .excel-import-btn:hover {
          background-color: #dcfce7 !important;
          color: #15803d !important;
          border-color: #15803d !important;
        }
      `}</style>
      {canImport && (
        <ActionButton
          variant="ghost"
          iconName="ExcelDocument"
          label="Import Excel"
          className="excel-import-btn"
          onClick={onImportClick}
        />
      )}
      {hasManageRole && (
        <ActionButton
          variant="full"
          iconName="Add"
          label="Thêm thiết bị mới"
          onClick={onAddClick}
        />
      )}
    </>
  );
};
