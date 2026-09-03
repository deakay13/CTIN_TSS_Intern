import * as React from "react";
import ActionButton from "@core/ui/buttons/ActionButton";

export interface IAssetActionButtonsProps {
  isMobile: boolean;
  hasManageRole: boolean;
  onAddClick: () => void;
}

export const AssetActionButtons: React.FC<IAssetActionButtonsProps> = ({
  isMobile,
  hasManageRole,
  onAddClick,
}) => {
  if (isMobile) return null;
  if (!hasManageRole) return null;

  return (
    <>
      <ActionButton
        variant="full"
        iconName="Add"
        label="Thêm thiết bị mới"
        onClick={onAddClick}
      />
    </>
  );
};
