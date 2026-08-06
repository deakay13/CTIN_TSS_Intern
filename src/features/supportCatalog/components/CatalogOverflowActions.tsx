import * as React from "react";
import { IconButton, type IContextualMenuItem } from "@fluentui/react";

export interface ICatalogOverflowAction {
  key: string;
  text: string;
  iconName: string;
  onClick: () => void;
  disabled?: boolean;
}

export const CatalogOverflowActions: React.FC<{
  actions: ICatalogOverflowAction[];
  ariaLabel?: string;
}> = ({ actions, ariaLabel = "Thao tác khác" }) => {
  const items = React.useMemo<IContextualMenuItem[]>(() => actions.map((action) => ({
    key: action.key,
    text: action.text,
    iconProps: { iconName: action.iconName },
    disabled: action.disabled,
    onClick: () => action.onClick(),
  })), [actions]);

  if (!items.length) return null;

  return (
    <IconButton
      ariaLabel={ariaLabel}
      iconProps={{ iconName: "MoreVertical" }}
      menuProps={{ items }}
      title={ariaLabel}
      styles={{
        root: { width: 32, height: 32, margin: "0 auto" },
        menuIcon: { display: "none" },
      }}
    />
  );
};

export default CatalogOverflowActions;
