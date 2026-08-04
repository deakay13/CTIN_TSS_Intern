import * as React from "react";

import { IconButton, type IContextualMenuItem } from "@fluentui/react";

import styles from "../pages/SlaManagementPage.module.scss";

export interface ISlaOverflowAction {
  key: string;
  text: string;
  iconName: string;
  onClick: () => void;
  disabled?: boolean;
}

export const SlaOverflowActions: React.FC<{
  actions: ISlaOverflowAction[];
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
      className={styles.overflowActionButton}
      iconProps={{ iconName: "MoreVertical" }}
      menuIconProps={{
        hidden: true,
        styles: { root: { display: "none" } },
      }}
      menuProps={{ items }}
      title={ariaLabel}
    />
  );
};

export default SlaOverflowActions;
