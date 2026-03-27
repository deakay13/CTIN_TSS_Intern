import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react";
import styles from "./DropdownMenu.module.scss";

export interface IDropdownMenuItem {
    key: string;
    text: string;
    iconName?: string;
    onClick?: () => void;
    disabled?: boolean;
    className?: string;
}

export interface IDropdownMenuProps {
    items: IDropdownMenuItem[];
    isOpen: boolean;
    onDismiss: () => void;
    target: React.RefObject<HTMLElement> | HTMLElement | MouseEvent | null;
    width?: number | string;
}

export const DropdownMenu: React.FC<IDropdownMenuProps> = ({
    items,
    isOpen,
    onDismiss,
    target,
    width = "auto",
}) => {
    if (!isOpen) return null;

    return (
        <Callout
            target={target}
            onDismiss={onDismiss}
            setInitialFocus={true}
            directionalHint={DirectionalHint.bottomLeftEdge}
            isBeakVisible={false}
            gapSpace={6}
            styles={{
                root: {
                    boxShadow: "none",
                    border: "none",
                    zIndex: 1000,
                },
                calloutMain: {
                    overflow: "visible",
                    background: "transparent",
                    borderRadius: 0,
                },
            }}
        >
            <div
                className={styles.menuContainer}
                style={{ width }}
            >
                {items.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        className={`${styles.menuItem} ${item.disabled ? styles.disabled : ""} ${item.className || ""}`}
                        onClick={() => {
                            if (!item.disabled && item.onClick) {
                                item.onClick();
                                onDismiss();
                            }
                        }}
                        disabled={item.disabled}
                    >
                        {item.iconName && (
                            <Icon iconName={item.iconName} className={styles.menuIcon} />
                        )}
                        <span className={styles.menuText}>{item.text}</span>
                    </button>
                ))}
            </div>
        </Callout>
    );
};
