import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { IconButton } from "@fluentui/react/lib/Button";

import styles from "../../styles/SlaManagementPage.module.scss";

export type SlaSection =
  | "definitions"
  | "mappings"
  | "calendars"
  | "calendarExceptions"
  | "warnings"
  | "events";

export const SLA_SECTION_META: Record<
  SlaSection,
  { label: string; description: string }
> = {
  definitions: {
    label: "Chính sách SLA",
    description: "Thiết lập định nghĩa, phiên bản và vòng đời phát hành SLA.",
  },
  mappings: {
    label: "Liên kết dự án",
    description: "Liên kết dự án và mức độ sự cố tới SLA đã phát hành.",
  },
  calendars: {
    label: "Lịch chính sách",
    description: "Thiết lập múi giờ, khung giờ hoạt động và ngày nghỉ.",
  },
  calendarExceptions: {
    label: "Danh sách ngày nghỉ",
    description: "Quản lý ngày nghỉ lễ và ngày làm bù dùng chung cho các lịch chính sách.",
  },
  warnings: {
    label: "Chính sách cảnh báo",
    description: "Cấu hình ngưỡng cảnh báo và quy tắc leo thang.",
  },
  events: {
    label: "Sự kiện SLA",
    description: "Theo dõi bản chụp, nhật ký cảnh báo và lịch sử SLA.",
  },
};

const SLA_ICONS: Record<SlaSection, string> = {
  definitions: "Timer",
  mappings: "Link",
  calendars: "Calendar",
  calendarExceptions: "Calendar",
  warnings: "Warning",
  events: "Event",
};

interface ISlaTabItem {
  id: SlaSection;
  label: string;
  iconName: string;
}

const SLA_TABS: ISlaTabItem[] = (Object.keys(SLA_SECTION_META) as SlaSection[]).map(
  (section) => ({
    id: section,
    label: SLA_SECTION_META[section].label,
    iconName: SLA_ICONS[section],
  }),
);

export const SlaSectionNavigation: React.FC<{
  active: SlaSection;
  onChange: (section: SlaSection) => void;
}> = ({ active, onChange }) => {
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  const [canScrollLeft, setCanScrollLeft] = React.useState(false);
  const [canScrollRight, setCanScrollRight] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);

  const isMouseDownRef = React.useRef(false);
  const startXRef = React.useRef(0);
  const scrollStartRef = React.useRef(0);
  const hasDraggedRef = React.useRef(false);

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
  }, [checkScrollability]);

  React.useEffect(() => {
    const el = scrollContainerRef.current;
    const activeEl = tabRefs.current[active];
    if (el && activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
    const timer = setTimeout(checkScrollability, 300);
    return () => clearTimeout(timer);
  }, [active, checkScrollability]);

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

  const handleTabClick = (tabId: SlaSection) => {
    if (hasDraggedRef.current || isDragging) return;
    onChange(tabId);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const nextTab = SLA_TABS[(currentIndex + 1) % SLA_TABS.length];
      if (nextTab) {
        onChange(nextTab.id);
        tabRefs.current[nextTab.id]?.focus();
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prevTab = SLA_TABS[(currentIndex - 1 + SLA_TABS.length) % SLA_TABS.length];
      if (prevTab) {
        onChange(prevTab.id);
        tabRefs.current[prevTab.id]?.focus();
      }
    }
  };

  const scrollByOffset = (offset: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (typeof el.scrollBy === "function") {
      el.scrollBy({ left: offset, behavior: "smooth" });
    } else {
      el.scrollLeft += offset;
    }
    setTimeout(checkScrollability, 300);
  };

  return (
    <nav
      aria-label="Các danh mục quản trị SLA"
      className={styles.categoryTabs}
    >
      {canScrollLeft && (
        <div className={styles.tabScrollOverlayLeft}>
          <IconButton
            iconProps={{ iconName: "ChevronLeft" }}
            ariaLabel="Lướt danh mục sang trái"
            title="Lướt sang trái"
            onClick={() => scrollByOffset(-180)}
            className={styles.tabScrollButton}
          />
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className={styles.categoryTabsNav}
        role="tablist"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        style={{ cursor: isDragging ? "grabbing" : "default" }}
      >
        {SLA_TABS.map((tab, index) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              id={`sla-tab-${tab.id}`}
              role="tab"
              aria-selected={isActive}
              aria-controls={`sla-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              className={isActive ? styles.categoryTabActive : styles.categoryTab}
              onClick={() => handleTabClick(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
            >
              <Icon iconName={tab.iconName} className={styles.tabIcon} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {canScrollRight && (
        <div className={styles.tabScrollOverlayRight}>
          <IconButton
            iconProps={{ iconName: "ChevronRight" }}
            ariaLabel="Lướt danh mục sang phải"
            title="Lướt sang phải"
            onClick={() => scrollByOffset(180)}
            className={styles.tabScrollButton}
          />
        </div>
      )}
    </nav>
  );
};

export default SlaSectionNavigation;
