import * as React from "react";
import { IconButton } from "@fluentui/react";
import { DropdownField } from "@core/ui/fields";
import type { IDropdownOption } from "@core/models";
import type { TicketQueueKind } from "../../viewmodels/useTicketListVM";
import styles from "../../styles/Tickets.module.scss";

export interface ITicketQueueCountsHeader {
  myTickets: number;
  teamQueue: number;
  slaRisk: number;
  pendingApproval: number;
  all: number;
  processing: number;
  waiting: number;
  resolved: number;
  cancelled: number;
  closed: number;
}

export interface ITicketQueueTabsProps {
  queue: TicketQueueKind;
  counts: ITicketQueueCountsHeader;
  onQueueChange(queue: TicketQueueKind): void;
}

interface IQueueTabItem {
  id: TicketQueueKind;
  domId: string;
  label: string;
  count: number;
}

export const TicketQueueTabs: React.FC<ITicketQueueTabsProps> = ({
  queue,
  counts,
  onQueueChange,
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

  const tabs: IQueueTabItem[] = React.useMemo(
    () => [
      { id: "all", domId: "all-tickets-tab", label: "Tất cả", count: counts.all },
      { id: "my_tickets", domId: "my-tickets-tab", label: "Phiếu của tôi", count: counts.myTickets },
      { id: "in_progress", domId: "in-progress-tab", label: "Đang xử lý", count: counts.processing },
      { id: "resolved", domId: "resolved-tab", label: "Đã xử lý", count: counts.resolved },
      { id: "waiting", domId: "waiting-tab", label: "Đang chờ", count: counts.waiting },
      { id: "cancelled", domId: "cancelled-tab", label: "Đã huỷ", count: counts.cancelled },
      { id: "closed", domId: "closed-tab", label: "Đã đóng", count: counts.closed },
    ],
    [counts.all, counts.myTickets, counts.processing, counts.resolved, counts.waiting, counts.cancelled, counts.closed],
  );

  const queueOptions: IDropdownOption[] = React.useMemo(
    () => [
      { value: "all", label: `Tất cả (${counts.all})` },
      { value: "my_tickets", label: `Phiếu của tôi (${counts.myTickets})` },
      { value: "in_progress", label: `Đang xử lý (${counts.processing})` },
      { value: "resolved", label: `Đã xử lý (${counts.resolved})` },
      { value: "waiting", label: `Đang chờ (${counts.waiting})` },
      { value: "cancelled", label: `Đã huỷ (${counts.cancelled})` },
      { value: "closed", label: `Đã đóng (${counts.closed})` },
    ],
    [counts.all, counts.myTickets, counts.processing, counts.resolved, counts.waiting, counts.cancelled, counts.closed],
  );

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
    const activeEl = tabRefs.current[queue];
    if (el && activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
    const timer = setTimeout(checkScrollability, 300);
    return () => clearTimeout(timer);
  }, [queue, checkScrollability]);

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

  const handleTabClick = (tabId: TicketQueueKind) => {
    if (hasDraggedRef.current || isDragging) return;
    onQueueChange(tabId);
  };

  // Keyboard navigation support (ArrowLeft / ArrowRight)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const nextTab = tabs[(currentIndex + 1) % tabs.length];
      if (nextTab) {
        onQueueChange(nextTab.id);
        tabRefs.current[nextTab.id]?.focus();
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prevTab = tabs[(currentIndex - 1 + tabs.length) % tabs.length];
      if (prevTab) {
        onQueueChange(prevTab.id);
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
    <div className={styles.queueNavigationWrapper}>
      <div className={styles.mobileQueueSelectWrapper}>
        <DropdownField
          label="Danh mục"
          options={queueOptions}
          value={queue}
          onChange={(value) => onQueueChange(value as TicketQueueKind)}
          className={styles.mobileQueueDropdown}
        />
      </div>

      <div className={styles.queueTabsContainer}>
        {/* Left Scroll Button & Fade Overlay */}
        {canScrollLeft && (
          <div className={styles.tabScrollOverlayLeft}>
            <IconButton
              iconProps={{ iconName: "ChevronLeft" }}
              ariaLabel="Lướt tab sang trái"
              title="Lướt sang trái"
              onClick={() => scrollByOffset(-180)}
              className={styles.tabScrollButton}
            />
          </div>
        )}

        {/* Scrollable Tabs Container */}
        <div
          ref={scrollContainerRef}
          className={styles.queueNavigation}
          role="tablist"
          aria-label="Chọn danh mục phiếu"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          onScroll={checkScrollability}
          style={{
            cursor: isDragging ? "grabbing" : "grab",
          }}
        >
          {tabs.map((tab, idx) => {
            const isSelected = queue === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                aria-controls="ticket-queue-panel"
                aria-selected={isSelected}
                className={isSelected ? styles.queueActive : styles.queueTab}
                id={tab.domId}
                onClick={() => handleTabClick(tab.id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                role="tab"
                type="button"
              >
                {tab.label} <span className={styles.countBadge}>{tab.count}</span>
              </button>
            );
          })}
        </div>

        {/* Right Scroll Button & Fade Overlay */}
        {canScrollRight && (
          <div className={styles.tabScrollOverlayRight}>
            <IconButton
              iconProps={{ iconName: "ChevronRight" }}
              ariaLabel="Lướt tab sang phải"
              title="Lướt sang phải"
              onClick={() => scrollByOffset(180)}
              className={styles.tabScrollButton}
            />
          </div>
        )}
      </div>
    </div>
  );
};
