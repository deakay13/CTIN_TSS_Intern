import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import styles from "../../../core/ui/styles/FormControls.module.scss";
import { cx } from "../../../core/helper/cx";

export interface IDropdownMenuSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onEscape?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
}

export const DropdownMenuSearchInput: React.FC<IDropdownMenuSearchInputProps> = ({
  value,
  onChange,
  onEscape,
  placeholder = "Tìm kiếm...",
  autoFocus = false,
}) => (
  <div
    data-testid="dropdown-menu-search"
    style={{
      position: "relative",
      padding: "8px",
      borderBottom: "1px solid rgba(var(--color-neutral-400-rgb), 0.25)",
      background: "var(--color-surface-base, #ffffff)",
    }}
  >
    <Icon
      iconName="Search"
      aria-hidden="true"
      style={{
        position: "absolute",
        left: "20px",
        top: "50%",
        transform: "translateY(-50%)",
        color: "#605e5c",
        pointerEvents: "none",
      }}
    />
    <input
      autoFocus={autoFocus}
      type="search"
      className={cx(styles, "inputControl")}
      value={value}
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onEscape?.();
        }
      }}
      style={{ width: "100%", paddingLeft: "36px", paddingRight: value ? "44px" : "12px" }}
    />
    {value && (
      <button
        type="button"
        aria-label="Xóa tìm kiếm"
        title="Xóa tìm kiếm"
        onClick={() => onChange("")}
        style={{
          position: "absolute",
          top: "50%",
          right: "10px",
          transform: "translateY(-50%)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: "32px",
          height: "32px",
          padding: 0,
          border: "none",
          borderRadius: "4px",
          background: "transparent",
          color: "#605e5c",
          cursor: "pointer",
        }}
      >
        <Icon iconName="Cancel" aria-hidden="true" />
      </button>
    )}
  </div>
);
