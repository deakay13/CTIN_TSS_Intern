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

const CUSTOM_SCROLLBAR_STYLE = `
.custom-scrollbar::-webkit-scrollbar,
.custom-scrollbar *::-webkit-scrollbar {
  width: 5px !important;
  height: 5px !important;
}
.custom-scrollbar::-webkit-scrollbar-track,
.custom-scrollbar *::-webkit-scrollbar-track {
  background: transparent !important;
  border-radius: 4px !important;
}
.custom-scrollbar::-webkit-scrollbar-thumb,
.custom-scrollbar *::-webkit-scrollbar-thumb {
  background: #cbd5e1 !important;
  border-radius: 4px !important;
  transition: background 0.2s ease !important;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover,
.custom-scrollbar *::-webkit-scrollbar-thumb:hover {
  background: #0078d4 !important;
}
.custom-scrollbar,
.custom-scrollbar * {
  scrollbar-width: thin !important;
  scrollbar-color: #cbd5e1 transparent !important;
}
`;

export const ResponsivePivotHeader: React.FC<IResponsivePivotHeaderProps> = ({
  selectedKey,
  onSelectTab,
  items,
}) => {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <React.Fragment>
        <style>{CUSTOM_SCROLLBAR_STYLE}</style>
        <div
          className="custom-scrollbar"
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
      </React.Fragment>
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
