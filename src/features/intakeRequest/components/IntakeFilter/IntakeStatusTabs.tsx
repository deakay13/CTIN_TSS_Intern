import * as React from "react";
import { Icon, IconButton } from "@fluentui/react";

export interface IIntakeStatusTabItem {
  id: string;
  label: string;
  iconName?: string;
  disabled?: boolean;
}

export interface IIntakeStatusTabsProps {
  tabs: IIntakeStatusTabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

export const IntakeStatusTabs: React.FC<IIntakeStatusTabsProps> = ({
  tabs,
  activeId,
  onChange,
  className,
}) => {
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  const [canScrollLeft, setCanScrollLeft] = React.useState(false);
  const [canScrollRight, setCanScrollRight] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);

  const isMouseDownRef = React.useRef(false);
  const startXRef = React.useRef(0);
  const scrollStartRef = React.useRef(0);
  const hasDraggedRef = React.useRef(false);

  // Check whether tabs container can scroll left or right
  const checkScrollability = React.useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 4);
  }, []);

  // Recalculate scrollability on mount, tabs change, and resize
  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    checkScrollability();

    const handleResize = () => checkScrollability();
    window.addEventListener("resize", handleResize);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => checkScrollability());
      resizeObserver.observe(el);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, [checkScrollability, tabs]);

  // Auto-scroll active tab into view smoothly
  React.useEffect(() => {
    const el = scrollContainerRef.current;
    const activeEl = tabRefs.current[activeId];
    if (el && activeEl) {
      activeEl.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
    const timer = setTimeout(checkScrollability, 300);
    return () => clearTimeout(timer);
  }, [activeId, checkScrollability]);

  // Horizontal mouse wheel scrolling support
  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;

      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta !== 0) {
        const canScroll =
          (delta > 0 && el.scrollLeft < el.scrollWidth - el.clientWidth - 2) ||
          (delta < 0 && el.scrollLeft > 0);

        if (canScroll) {
          e.preventDefault();
          el.scrollLeft += delta;
          checkScrollability();
        }
      }
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", handleWheel);
    };
  }, [checkScrollability]);

  // Mouse drag-to-scroll / swipe support
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    isMouseDownRef.current = true;
    hasDraggedRef.current = false;
    startXRef.current = e.pageX;
    scrollStartRef.current = el.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isMouseDownRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    const deltaX = e.pageX - startXRef.current;
    if (Math.abs(deltaX) > 4) {
      hasDraggedRef.current = true;
      if (!isDragging) setIsDragging(true);
      el.scrollLeft = scrollStartRef.current - deltaX;
      checkScrollability();
    }
  };

  const handleMouseUpOrLeave = () => {
    isMouseDownRef.current = false;
    setTimeout(() => {
      setIsDragging(false);
      hasDraggedRef.current = false;
    }, 60);
  };

  const handleTabClick = (tab: IIntakeStatusTabItem) => {
    if (hasDraggedRef.current || isDragging || tab.disabled) return;
    onChange(tab.id);
  };

  // Keyboard navigation support (ArrowLeft / ArrowRight)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const nextTab = tabs[(currentIndex + 1) % tabs.length];
      if (nextTab && !nextTab.disabled) {
        onChange(nextTab.id);
        tabRefs.current[nextTab.id]?.focus();
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prevTab = tabs[(currentIndex - 1 + tabs.length) % tabs.length];
      if (prevTab && !prevTab.disabled) {
        onChange(prevTab.id);
        tabRefs.current[prevTab.id]?.focus();
      }
    }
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
        width: "100%",
        display: "flex",
        alignItems: "center",
        borderBottom: "1px solid #e2e8f0",
        userSelect: "none",
        boxSizing: "border-box",
        minHeight: "42px",
      }}
    >
      <style>{`
        .intake-status-tabs-container::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        .intake-status-tabs-container {
          -ms-overflow-style: none !important;
          scrollbar-width: none !important;
        }
      `}</style>

      {/* Left Scroll Button & Fade Overlay */}
      {canScrollLeft && (
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            zIndex: 10,
            display: "flex",
            alignItems: "center",
            paddingRight: "16px",
            background: "linear-gradient(to right, #ffffff 65%, rgba(255, 255, 255, 0))",
          }}
        >
          <IconButton
            iconProps={{ iconName: "ChevronLeft" }}
            ariaLabel="Lướt tab sang trái"
            title="Lướt sang trái"
            onClick={() => scrollByOffset(-180)}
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
                flexShrink: 0,
                selectors: {
                  ":hover": {
                    backgroundColor: "#eff6ff",
                    borderColor: "#0078d4",
                    color: "#1d4ed8",
                  },
                },
              },
              icon: { fontSize: "11px", fontWeight: 700 },
            }}
          />
        </div>
      )}

      {/* Scrollable Tabs Container */}
      <div
        ref={scrollContainerRef}
        className="intake-status-tabs-container"
        role="tablist"
        aria-label="Danh sách trạng thái tiếp nhận yêu cầu"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        onScroll={checkScrollability}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          overflowX: "auto",
          overflowY: "hidden",
          WebkitOverflowScrolling: "touch",
          scrollBehavior: isDragging ? "auto" : "smooth",
          cursor: isDragging ? "grabbing" : "grab",
          width: "100%",
          padding: "0 2px",
          boxSizing: "border-box",
        }}
      >
        {tabs.map((tab, idx) => {
          const isSelected = tab.id === activeId;

          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              data-tab-id={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-disabled={!!tab.disabled}
              tabIndex={isSelected ? 0 : -1}
              disabled={!!tab.disabled}
              onClick={() => handleTabClick(tab)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              style={{
                position: "relative",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "8px 14px",
                height: "38px",
                backgroundColor: "transparent",
                border: "none",
                borderBottom: isSelected ? "3px solid #0078d4" : "3px solid transparent",
                color: isSelected ? "#0078d4" : "#475569",
                fontWeight: isSelected ? 600 : 500,
                fontSize: "13.5px",
                whiteSpace: "nowrap",
                cursor: tab.disabled ? "not-allowed" : isDragging ? "grabbing" : "pointer",
                transition: "color 0.15s ease, border-bottom 0.15s ease, background-color 0.15s ease",
                borderRadius: "4px 4px 0 0",
                outline: "none",
                flexShrink: 0,
                marginBottom: "-1px",
                opacity: tab.disabled ? 0.5 : 1,
              }}
              onMouseEnter={(e) => {
                if (!isSelected && !tab.disabled) {
                  e.currentTarget.style.color = "#0078d4";
                  e.currentTarget.style.backgroundColor = "#f8fafc";
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected && !tab.disabled) {
                  e.currentTarget.style.color = "#475569";
                  e.currentTarget.style.backgroundColor = "transparent";
                }
              }}
            >
              {tab.iconName && (
                <Icon
                  iconName={tab.iconName}
                  style={{
                    fontSize: "13px",
                    color: isSelected ? "#0078d4" : "#64748b",
                    verticalAlign: "middle",
                  }}
                />
              )}
              <span style={{ display: "inline-block", whiteSpace: "nowrap" }}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right Scroll Button & Fade Overlay */}
      {canScrollRight && (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            bottom: 0,
            zIndex: 10,
            display: "flex",
            alignItems: "center",
            paddingLeft: "16px",
            background: "linear-gradient(to left, #ffffff 65%, rgba(255, 255, 255, 0))",
          }}
        >
          <IconButton
            iconProps={{ iconName: "ChevronRight" }}
            ariaLabel="Lướt tab sang phải"
            title="Lướt sang phải"
            onClick={() => scrollByOffset(180)}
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
                flexShrink: 0,
                selectors: {
                  ":hover": {
                    backgroundColor: "#eff6ff",
                    borderColor: "#0078d4",
                    color: "#1d4ed8",
                  },
                },
              },
              icon: { fontSize: "11px", fontWeight: 700 },
            }}
          />
        </div>
      )}
    </div>
  );
};

export default IntakeStatusTabs;
