import * as React from "react";
import { Icon, IconButton } from "@fluentui/react";

export interface IPivotTabItem {
  key: string;
  headerText: string;
  itemIcon: string;
}

export interface IResponsivePivotHeaderProps {
  selectedKey: string;
  onSelectTab: (key: string) => void;
  items: IPivotTabItem[];
  style?: React.CSSProperties;
  className?: string;
}

export const ResponsivePivotHeader: React.FC<IResponsivePivotHeaderProps> = ({
  selectedKey,
  onSelectTab,
  items,
  style,
  className,
}) => {
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const [isMouseDown, setIsMouseDown] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [canScrollLeft, setCanScrollLeft] = React.useState(false);
  const [canScrollRight, setCanScrollRight] = React.useState(false);

  const startXRef = React.useRef(0);
  const scrollLeftRef = React.useRef(0);
  const hasMovedRef = React.useRef(false);

  const checkScrollability = React.useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 4);
  }, []);

  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    checkScrollability();

    const handleResize = () => checkScrollability();
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, [checkScrollability, items]);

  // Auto scroll active tab into view when key changes
  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const activeBtn = el.querySelector<HTMLButtonElement>(`[data-tab-key="${selectedKey}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [selectedKey]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Only handle main (left) mouse button
    if (e.button !== 0) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    setIsMouseDown(true);
    hasMovedRef.current = false;
    startXRef.current = e.pageX - el.offsetLeft;
    scrollLeftRef.current = el.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isMouseDown) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = (x - startXRef.current) * 1.5; // Drag scroll velocity

    if (Math.abs(walk) > 4) {
      hasMovedRef.current = true;
      if (!isDragging) setIsDragging(true);
    }

    el.scrollLeft = scrollLeftRef.current - walk;
    checkScrollability();
  };

  const handleMouseUpOrLeave = () => {
    setIsMouseDown(false);
    setTimeout(() => {
      setIsDragging(false);
      hasMovedRef.current = false;
    }, 50);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
      checkScrollability();
    }
  };

  const handleTabClick = (key: string) => {
    // If the mouse was dragged to slide, do not trigger tab selection
    if (hasMovedRef.current || isDragging) return;
    onSelectTab(key);
  };

  const scrollByOffset = (offset: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({ left: offset, behavior: "smooth" });
    setTimeout(checkScrollability, 300);
  };

  return (
    <div
      className={className}
      style={{
        position: "relative",
        backgroundColor: "#ffffff",
        borderBottom: "1px solid #e2e8f0",
        display: "flex",
        alignItems: "center",
        padding: "0 8px",
        userSelect: "none",
        width: "100%",
        boxSizing: "border-box",
        ...style,
      }}
    >
      <style>{`
        .adm-tab-scroll-container::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        .adm-tab-scroll-container {
          -ms-overflow-style: none !important;
          scrollbar-width: none !important;
        }
      `}</style>

      {/* Left Scroll Arrow */}
      {canScrollLeft && (
        <IconButton
          iconProps={{ iconName: "ChevronLeft" }}
          ariaLabel="Cuộn tab sang trái"
          title="Cuộn sang trái"
          onClick={() => scrollByOffset(-200)}
          styles={{
            root: {
              width: "28px",
              height: "28px",
              minWidth: "28px",
              borderRadius: "50%",
              backgroundColor: "#ffffff",
              border: "1px solid #cbd5e1",
              boxShadow: "0 2px 4px rgba(0, 0, 0, 0.08)",
              color: "#0078d4",
              marginRight: "4px",
              zIndex: 2,
              flexShrink: 0,
              selectors: {
                ":hover": {
                  backgroundColor: "#eff6ff",
                  borderColor: "#0078d4",
                  color: "#1d4ed8",
                },
              },
            },
            icon: { fontSize: "12px", fontWeight: 700 },
          }}
        />
      )}

      {/* Draggable Tab Scroll Container */}
      <div
        ref={scrollContainerRef}
        className="adm-tab-scroll-container"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        onWheel={handleWheel}
        onScroll={checkScrollability}
        style={{
          display: "flex",
          alignItems: "center",
          overflowX: "auto",
          overflowY: "hidden",
          cursor: isDragging ? "grabbing" : "grab",
          scrollBehavior: isDragging ? "auto" : "smooth",
          WebkitOverflowScrolling: "touch",
          flex: "1 1 auto",
          minWidth: 0,
          gap: "4px",
          padding: "0 4px",
        }}
      >
        {items.map((item) => {
          const isSelected = item.key === selectedKey;
          return (
            <button
              key={item.key}
              data-tab-key={item.key}
              type="button"
              onClick={() => handleTabClick(item.key)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "0 14px",
                height: "44px",
                background: "transparent",
                border: "none",
                borderBottom: isSelected ? "3px solid #0078d4" : "3px solid transparent",
                color: isSelected ? "#0078d4" : "#475569",
                fontWeight: isSelected ? 600 : 500,
                fontSize: "13.5px",
                whiteSpace: "nowrap",
                cursor: isDragging ? "grabbing" : "grab",
                transition: "color 0.15s ease, border-bottom 0.15s ease, background-color 0.15s ease",
                borderRadius: "4px 4px 0 0",
                outline: "none",
                flexShrink: 0,
                marginBottom: "-1px",
              }}
              onMouseEnter={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.color = "#0078d4";
                  e.currentTarget.style.backgroundColor = "#f8fafc";
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.color = "#475569";
                  e.currentTarget.style.backgroundColor = "transparent";
                }
              }}
            >
              <Icon
                iconName={item.itemIcon}
                style={{
                  fontSize: "14px",
                  color: isSelected ? "#0078d4" : "#64748b",
                  transition: "color 0.15s ease",
                }}
              />
              <span>{item.headerText}</span>
            </button>
          );
        })}
      </div>

      {/* Right Scroll Arrow */}
      {canScrollRight && (
        <IconButton
          iconProps={{ iconName: "ChevronRight" }}
          ariaLabel="Cuộn tab sang phải"
          title="Cuộn sang phải"
          onClick={() => scrollByOffset(200)}
          styles={{
            root: {
              width: "28px",
              height: "28px",
              minWidth: "28px",
              borderRadius: "50%",
              backgroundColor: "#ffffff",
              border: "1px solid #cbd5e1",
              boxShadow: "0 2px 4px rgba(0, 0, 0, 0.08)",
              color: "#0078d4",
              marginLeft: "4px",
              zIndex: 2,
              flexShrink: 0,
              selectors: {
                ":hover": {
                  backgroundColor: "#eff6ff",
                  borderColor: "#0078d4",
                  color: "#1d4ed8",
                },
              },
            },
            icon: { fontSize: "12px", fontWeight: 700 },
          }}
        />
      )}
    </div>
  );
};
