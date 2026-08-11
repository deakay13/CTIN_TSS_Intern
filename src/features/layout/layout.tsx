import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { AppFooter } from "@core/ui";
import { IRouteMeta } from "@webparts/tss/routing/routes";
import { Header } from "./header/Header";
import { Sidebar } from "./sidebar";
import styles from "@webparts/tss/Tss.module.scss";
import { Breadcrumbs } from "./breadcrumbs/Breadcrumbs";
import { useAdmAccess } from "@features/supportAccess/ui";

export interface LayoutProps {
  route: IRouteMeta;
  routes: readonly IRouteMeta[];
  children: React.ReactNode;
  hiddenSidebarItems?: string[];
}

export const Layout: React.FC<LayoutProps> = ({ route, routes, children, hiddenSidebarItems }) => {
  const { isLoading: isAdmAccessLoading, access: admAccess } = useAdmAccess();
  const isMobile = useIsMobile();
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [headerHidden, setHeaderHidden] = React.useState(false);

  const contentAreaRef = React.useRef<HTMLDivElement>(null);
  const mainContentRef = React.useRef<HTMLDivElement>(null);
  const lastScrollTop = React.useRef(0);

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);

  // Auto-hide header on mobile when scrolling down
  const tickingRef = React.useRef(false); // useRef to survive re-renders without resetting

  React.useEffect(() => {
    const updateHeaderState = (scrollTop: number) => {
      // Only apply on mobile
      if (!isMobile) {
        setHeaderHidden(prev => prev ? false : prev);
        return;
      }

      const scrollDelta = scrollTop - lastScrollTop.current;

      // Threshold to avoid small flickers
      if (Math.abs(scrollDelta) < 5) return;

      if (scrollDelta > 0 && scrollTop > 100) {
        // Scrolling down
        setHeaderHidden(prev => !prev ? true : prev);
      } else if (scrollDelta < -15) {
        // Scrolling up significantly
        setHeaderHidden(prev => prev ? false : prev);
      }

      // Always show header when at the top
      if (scrollTop <= 50) {
        setHeaderHidden(prev => prev ? false : prev);
      }

      lastScrollTop.current = scrollTop;
    };

    const handleScroll = (e: Event) => {
      if (!tickingRef.current) {
        tickingRef.current = true; // Must set BEFORE rAF to guard against queued events
        window.requestAnimationFrame(() => {
          const target = e.target as HTMLElement | Document | Window;
          let scrollTop = 0;
          if (target === document || target === window) {
            scrollTop = window.pageYOffset || document.documentElement.scrollTop;
          } else {
            scrollTop = (target as HTMLElement).scrollTop;
          }
          updateHeaderState(scrollTop);
          tickingRef.current = false;
        });
      }
    };

    const contentEl = contentAreaRef.current;
    const mainEl = mainContentRef.current;

    // On mobile, contentArea and mainContent overflow:visible — they never scroll.
    // Only attach their listeners on desktop to avoid wasting memory.
    if (!isMobile) {
      if (contentEl) contentEl.addEventListener("scroll", handleScroll, { passive: true });
      if (mainEl) mainEl.addEventListener("scroll", handleScroll, { passive: true });
    }
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      if (contentEl) contentEl.removeEventListener("scroll", handleScroll);
      if (mainEl) mainEl.removeEventListener("scroll", handleScroll);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [isMobile]);


  return (
    <>
      <div className={styles.layoutWithSidebar}>
        {/* Overlay backdrop khi sidebar mở trên mobile */}
        <div
          className={`${styles.sidebarOverlay} ${sidebarOpen ? styles.open : ""}`}
          onClick={() => setSidebarOpen(false)}
        />

        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          hiddenItemIds={[
            ...(hiddenSidebarItems || []),
            ...(isAdmAccessLoading || !admAccess.hasAnyAccess ? ["admHub"] : []),
          ]}
        />

        <div className={styles.contentArea} ref={contentAreaRef}>
          <Header
            route={route}
            onMenuClick={toggleSidebar}
            hidden={headerHidden}
          />
          <Breadcrumbs routes={routes} />
          <div className={styles.mainContent} ref={mainContentRef}>
            {children}
          </div>
          {/* <AppFooter variant="surface" /> */}
        </div>
      </div>
    </>
  );
};
