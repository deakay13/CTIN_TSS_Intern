import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./Tab.module.scss";

export type TabItem = {
  id: string;
  label: string;
  iconName?: string;
  disabled?: boolean;
};

type Props = {
  tabs: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
};

export default function TabBar({ tabs, activeId, onChange, className }: Props) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  const [indicator, setIndicator] = React.useState({ x: 0, w: 0, show: false });
  const [scrollState, setScrollState] = React.useState({
    left: false,
    right: false,
  });

  const checkScroll = React.useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    setScrollState({
      left: el.scrollLeft > 5,
      right: el.scrollLeft < el.scrollWidth - el.clientWidth - 5,
    });
  }, []);

  const measure = React.useCallback(() => {
    const container = containerRef.current;
    const activeEl = tabRefs.current[activeId];

    if (!container || !activeEl) {
      // If measure fails, try again shortly (handles font loading/layout shift)
      const timer = setTimeout(() => {
        const retryEl = tabRefs.current[activeId];
        if (container && retryEl) {
          setIndicator({
            x: retryEl.offsetLeft,
            w: retryEl.offsetWidth,
            show: true,
          });
        }
      }, 100);
      return () => clearTimeout(timer);
    }

    setIndicator({
      x: activeEl.offsetLeft,
      w: activeEl.offsetWidth,
      show: true,
    });

    // Ensure active tab is visible in scroll area
    activeEl.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });

    checkScroll();
  }, [activeId, checkScroll]);

  React.useLayoutEffect(() => {
    measure();
  }, [measure, tabs]); // Added tabs to dependencies

  React.useEffect(() => {
    const onResize = () => {
      measure();
      checkScroll();
    };
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(() => {
      measure();
      checkScroll();
    });
    if (containerRef.current) ro.observe(containerRef.current);

    return () => {
      window.removeEventListener("resize", onResize);
      ro.disconnect();
    };
  }, [measure, checkScroll]);

  return (
    <div
      className={[
        styles.tabsWrapper,
        scrollState.left && styles.canScrollLeft,
        scrollState.right && styles.canScrollRight,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        ref={containerRef}
        className={[styles.tabs, className].filter(Boolean).join(" ")}
        role="tablist"
        onScroll={checkScroll}
      >
        <span
          className={styles.indicator}
          style={{
            transform: `translateX(${indicator.x}px)`,
            width: `${indicator.w}px`,
            opacity: indicator.show ? 1 : 0,
          }}
          aria-hidden="true"
        />

        {tabs.map((t) => {
          const isActive = t.id === activeId;

          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              className={[
                styles.tab,
                isActive && styles.active,
                t.disabled && styles.disabled,
              ]
                .filter(Boolean)
                .join(" ")}
              role="tab"
              aria-selected={isActive}
              aria-disabled={!!t.disabled}
              tabIndex={isActive ? 0 : -1}
              disabled={!!t.disabled}
              onClick={() => !t.disabled && onChange(t.id)}
            >
              {t.iconName && (
                <Icon
                  aria-hidden="true"
                  className={styles.tabIcon}
                  iconName={t.iconName}
                />
              )}
              <span className={styles.label}>{t.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
