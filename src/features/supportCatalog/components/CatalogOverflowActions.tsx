import * as React from "react";
import {
  IconButton,
  type IContextualMenuItem,
  type IButtonStyles,
  type IContextualMenuStyles,
  DirectionalHint,
} from "@fluentui/react";

export interface ICatalogOverflowAction {
  key: string;
  text: string;
  iconName: string;
  onClick: () => void;
  disabled?: boolean;
  isDestructive?: boolean;
}

const buttonStyles: IButtonStyles = {
  root: {
    width: 30,
    height: 30,
    borderRadius: 6,
    border: "1px solid transparent",
    color: "#64748b",
    backgroundColor: "transparent",
    transition: "all 0.15s ease-in-out",
    margin: "0 auto",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  rootHovered: {
    backgroundColor: "#f1f5f9",
    color: "#0f172a",
    borderColor: "#e2e8f0",
  },
  rootPressed: {
    backgroundColor: "#e2e8f0",
    color: "#0f172a",
  },
  rootExpanded: {
    backgroundColor: "#e2e8f0",
    color: "#0f172a",
    borderColor: "#cbd5e1",
  },
  menuIcon: { display: "none" },
};

const contextualMenuStyles: Partial<IContextualMenuStyles> = {
  container: {
    borderRadius: 8,
    border: "none",
    backgroundColor: "#ffffff",
  },
  list: {
    padding: 0,
  },
  subComponentStyles: {
    callout: {},
    menuItem: {
      root: {
        height: 36,
        lineHeight: "36px",
        borderRadius: 6,
        padding: "0 12px",
        color: "#334155",
        fontSize: 13,
        fontWeight: 500,
        selectors: {
          ":hover": {
            backgroundColor: "#eff6ff",
            color: "#0078d4",
          },
          ":hover .ms-ContextualMenu-icon": {
            color: "#0078d4",
          },
          "&.destructive-action-item:hover": {
            backgroundColor: "#fef2f2",
            color: "#dc2626",
          },
          "&.destructive-action-item:hover .ms-ContextualMenu-icon": {
            color: "#dc2626",
          },
        },
      },
    },
  },
};

const calloutStyles = {
  root: {
    borderRadius: 8,
    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.03)",
    border: "1px solid #e2e8f0",
    overflow: "hidden" as const,
  },
  calloutMain: {
    borderRadius: 8,
    padding: "4px",
    backgroundColor: "#ffffff",
  },
};

export const CatalogOverflowActions: React.FC<{
  actions: ICatalogOverflowAction[];
  ariaLabel?: string;
}> = ({ actions, ariaLabel = "Thao tác khác" }) => {
  const items = React.useMemo<IContextualMenuItem[]>(
    () =>
      actions.map((action) => ({
        key: action.key,
        text: action.text,
        iconProps: {
          iconName: action.iconName,
          styles: {
            root: {
              color: action.isDestructive ? "#dc2626" : "#64748b",
              fontSize: 15,
              marginRight: 8,
            },
          },
        },
        disabled: action.disabled,
        onClick: () => action.onClick(),
        className: action.isDestructive ? "destructive-action-item" : undefined,
      })),
    [actions]
  );

  const menuProps = React.useMemo(
    () => ({
      items,
      gapSpace: 4,
      directionalHint: DirectionalHint.bottomRightEdge,
      isBeakVisible: false,
      calloutProps: {
        calloutMaxHeight: 300,
        styles: calloutStyles,
      },
      styles: contextualMenuStyles,
    }),
    [items]
  );

  if (!items.length) return null;

  return (
    <IconButton
      ariaLabel={ariaLabel}
      title={ariaLabel}
      iconProps={{
        iconName: "MoreVertical",
        styles: { root: { fontSize: 16 } },
      }}
      menuProps={menuProps}
      styles={buttonStyles}
    />
  );
};

export default CatalogOverflowActions;
