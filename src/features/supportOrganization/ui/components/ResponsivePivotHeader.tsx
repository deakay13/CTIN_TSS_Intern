import * as React from "react";
import { Pivot, PivotItem, Icon } from "@fluentui/react";
import { useIsMobile } from "@core/hooks";

export interface IPivotTabItem {
  key: string;
  headerText: string;
  itemIcon: string;
}

export interface IResponsivePivotHeaderProps {
  selectedKey: string;
  onSelectTab: (key: string) => void;
  items: IPivotTabItem[];
}

export const ResponsivePivotHeader: React.FC<IResponsivePivotHeaderProps> = ({
  selectedKey,
  onSelectTab,
  items,
}) => {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <div
        style={{
          display: "flex",
          gap: "8px",
          overflowX: "auto",
          padding: "8px 12px",
          background: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {items.map((item) => {
          const isSelected = item.key === selectedKey;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 14px",
                borderRadius: "20px",
                border: isSelected ? "1px solid #0078d4" : "1px solid #cbd5e1",
                background: isSelected ? "#eff6ff" : "#ffffff",
                color: isSelected ? "#0078d4" : "#334155",
                fontWeight: isSelected ? 600 : 400,
                fontSize: "13px",
                whiteSpace: "nowrap",
                minHeight: "44px",
                cursor: "pointer",
                transition: "all 0.15s ease-in-out",
              }}
            >
              <Icon iconName={item.itemIcon} style={{ fontSize: "14px" }} />
              <span>{item.headerText}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="adm-pivot-header">
      <Pivot
        selectedKey={selectedKey}
        onLinkClick={(item) => item && onSelectTab(item.props.itemKey || "employees")}
        headersOnly
      >
        {items.map((item) => (
          <PivotItem
            key={item.key}
            headerText={item.headerText}
            itemKey={item.key}
            itemIcon={item.itemIcon}
          />
        ))}
      </Pivot>
    </div>
  );
};
