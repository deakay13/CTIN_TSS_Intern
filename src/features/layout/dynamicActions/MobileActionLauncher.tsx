import * as React from "react";
import {
  DefaultButton,
  IconButton,
  PrimaryButton,
  Spinner,
  SpinnerSize,
  type IButton,
  type IButtonStyles,
} from "@fluentui/react";
import { keyframes, mergeStyleSets } from "@fluentui/react";
import { useIsMobile } from "@core/hooks";
import { useLocation } from "react-router-dom";
import { useMobileActions } from "./MobileActionProvider";
import type { IMobileActionItem } from "./types";

export const MOBILE_ACTION_CAPACITY = 5;

export const getVisibleLauncherActions = (
  actions: readonly IMobileActionItem[],
  capacity?: number,
): readonly IMobileActionItem[] => capacity === undefined
  ? actions
  : actions.slice(0, Math.max(0, capacity));

const mobileActionListEnter = keyframes({
  from: { opacity: 0, transform: "translateY(8px) scale(0.98)" },
  to: { opacity: 1, transform: "translateY(0) scale(1)" },
});

const styles = mergeStyleSets({
  root: {
    position: "fixed",
    right: 16,
    bottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
    zIndex: 1000,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 12,
  },
  actionList: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 12,
    maxHeight: "calc(100vh - 104px - env(safe-area-inset-bottom, 0px))",
    overflowY: "auto",
    padding: "4px",
    animationName: mobileActionListEnter,
    animationDuration: "180ms",
    animationTimingFunction: "ease-out",
    animationFillMode: "both",
    selectors: {
      "@media (prefers-reduced-motion: reduce)": {
        animation: "none",
      },
    },
  },
  action: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
  },
  icon: {
    borderRadius: "50%",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
    height: 48,
    overflow: "visible",
    position: "relative",
    width: 48,
  },
  primaryIcon: {
    background: "#0078d4",
    color: "#ffffff",
    selectors: {
      ":hover": { background: "#106ebe", color: "#ffffff" },
      ":active": { background: "#005a9e", color: "#ffffff" },
    },
  },
  neutralIcon: {
    background: "#ffffff",
    color: "#323130",
    selectors: {
      ":hover": { background: "#f3f2f1", color: "#323130" },
      ":active": { background: "#edebe9", color: "#323130" },
    },
  },
  dangerIcon: {
    background: "#d13438",
    color: "#ffffff",
    selectors: {
      ":hover": { background: "#a4262c", color: "#ffffff" },
      ":active": { background: "#8e1c22", color: "#ffffff" },
    },
  },
  badge: {
    alignItems: "center",
    background: "#d13438",
    border: "2px solid #ffffff",
    borderRadius: 999,
    boxSizing: "border-box",
    color: "#ffffff",
    display: "inline-flex",
    fontSize: 11,
    fontWeight: 700,
    justifyContent: "center",
    lineHeight: 1,
    minHeight: 20,
    minWidth: 20,
    padding: "2px 5px",
    pointerEvents: "none",
    position: "absolute",
    right: -7,
    top: -7,
    zIndex: 2,
  },
  scrim: {
    background: "rgba(0, 0, 0, 0.08)",
    inset: 0,
    position: "fixed",
    zIndex: 0,
  },
  actionLayer: {
    position: "relative",
    zIndex: 1,
  },
  trigger: {
    minHeight: 56,
    minWidth: 56,
  },
});

const launcherButtonStyles: IButtonStyles = {
  root: {
    borderRadius: 24,
    minHeight: 48,
    maxWidth: "calc(100vw - 96px)",
    padding: "0 20px",
    position: "relative",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
  },
};

const launcherDangerButtonStyles: IButtonStyles = {
  root: {
    borderRadius: 24,
    minHeight: 48,
    maxWidth: "calc(100vw - 96px)",
    padding: "0 20px",
    position: "relative",
    backgroundColor: "#d13438",
    borderColor: "#d13438",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
    color: "#ffffff",
  },
  rootHovered: {
    backgroundColor: "#a4262c",
    borderColor: "#a4262c",
    color: "#ffffff",
  },
  rootPressed: {
    backgroundColor: "#8e1c22",
    borderColor: "#8e1c22",
    color: "#ffffff",
  },
};

let launcherSequence = 0;

export const MobileActionLauncher: React.FC = () => {
  const host = useMobileActions();
  const isMobile = useIsMobile();
  const location = useLocation();
  const triggerRef = React.useRef<IButton>(null);
  const firstActionRef = React.useRef<IButton>(null);
  const previousPathRef = React.useRef(location.pathname);
  const previousMenuOpenRef = React.useRef(false);
  const menuIdRef = React.useRef<string>(`mobile-action-menu-${++launcherSequence}`);
  const actions = getVisibleLauncherActions(host.state.actions);
  const { isMenuOpen } = host.state;
  const { setMenuOpen } = host;
  const selectedAdmTab = new URLSearchParams(location.search).get("tab");
  const isTaxonomyOrCapabilityRoute = location.pathname === "/adm"
    && (selectedAdmTab === "taxonomy" || selectedAdmTab === "capabilities");

  React.useEffect(() => {
    if (previousPathRef.current !== location.pathname) {
      previousPathRef.current = location.pathname;
      if (isMenuOpen) setMenuOpen(false);
    }
  }, [isMenuOpen, location.pathname, setMenuOpen]);

  React.useEffect(() => {
    if (!isMenuOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isMenuOpen, setMenuOpen]);

  React.useEffect(() => {
    if (!previousMenuOpenRef.current && isMenuOpen) {
      firstActionRef.current?.focus();
    } else if (previousMenuOpenRef.current && !isMenuOpen) {
      triggerRef.current?.focus();
    }
    previousMenuOpenRef.current = isMenuOpen;
  }, [isMenuOpen]);

  React.useEffect(() => {
    if (!isTaxonomyOrCapabilityRoute) return;

    const visibleActions = getVisibleLauncherActions(host.state.actions);
    console.info("[ADM_MOBILE_ACTION_LAUNCHER]", JSON.stringify({
      event: "ADM_MOBILE_ACTION_LAUNCHER",
      timestamp: new Date().toISOString(),
      selectedTab: selectedAdmTab,
      isMobile,
      viewportWidth: typeof window === "undefined" ? undefined : window.innerWidth,
      activeOwnerKey: host.state.activeOwnerKey,
      registeredActionIds: host.state.actions.map((item) => item.id),
      visibleActionIds: visibleActions.map((item) => item.id),
      willRender: isMobile && visibleActions.length > 0,
    }));
  }, [host.state.activeOwnerKey, host.state.actions, isMobile, isTaxonomyOrCapabilityRoute, selectedAdmTab]);

  if (!isMobile || actions.length === 0) return null;

  const invoke = (item: IMobileActionItem): void => {
    if (item.disabled || item.loading) return;
    const result = item.onInvoke();
    if (result && typeof (result as Promise<void>).then === "function") {
      void (result as Promise<void>).then(() => host.setMenuOpen(false));
      return;
    }
    host.setMenuOpen(false);
  };

  return (
    <div className={styles.root} role="region" aria-label="Thao tác nhanh">
      {isMenuOpen && <div className={styles.scrim} aria-hidden="true" onClick={() => setMenuOpen(false)} />}
      {isMenuOpen && (
        <div className={`${styles.actionLayer} ${styles.actionList}`} id={menuIdRef.current} role="menu" aria-label="Danh sách thao tác">
          {actions.map(item => (
            <div className={styles.action} key={item.id} role="none">
              {item.intent === "primary" ? (
                <PrimaryButton
                  ariaLabel={item.ariaLabel || item.label}
                  aria-disabled={item.disabled || item.loading ? "true" : undefined}
                  componentRef={ref => { firstActionRef.current = firstActionRef.current || ref; }}
                  data-testid={item.testId}
                  disabled={item.disabled || item.loading}
                  iconProps={item.loading ? undefined : { iconName: item.iconName }}
                  onClick={() => invoke(item)}
                  onRenderIcon={item.loading ? () => <Spinner ariaLabel={`Đang xử lý ${item.label}`} size={SpinnerSize.xSmall} /> : undefined}
                  role="menuitem"
                  styles={launcherButtonStyles}
                  text={item.loading ? "Đang xử lý..." : item.label}
                >
                  {item.badgeText !== undefined && <span className={styles.badge} aria-label={`${item.badgeText} mục đang áp dụng`}>{item.badgeText}</span>}
                </PrimaryButton>
              ) : (
                <DefaultButton
                  ariaLabel={item.ariaLabel || item.label}
                  aria-disabled={item.disabled || item.loading ? "true" : undefined}
                  componentRef={ref => { firstActionRef.current = firstActionRef.current || ref; }}
                  data-testid={item.testId}
                  disabled={item.disabled || item.loading}
                  iconProps={item.loading ? undefined : { iconName: item.iconName }}
                  onClick={() => invoke(item)}
                  onRenderIcon={item.loading ? () => <Spinner ariaLabel={`Đang xử lý ${item.label}`} size={SpinnerSize.xSmall} /> : undefined}
                  role="menuitem"
                  styles={item.intent === "danger" ? launcherDangerButtonStyles : launcherButtonStyles}
                  text={item.loading ? "Đang xử lý..." : item.label}
                >
                  {item.badgeText !== undefined && <span className={styles.badge} aria-label={`${item.badgeText} mục đang áp dụng`}>{item.badgeText}</span>}
                </DefaultButton>
              )}
            </div>
          ))}
        </div>
      )}
      <IconButton
        componentRef={ref => { triggerRef.current = ref; }}
        className={`${styles.actionLayer} ${styles.icon} ${styles.trigger} ${isMenuOpen ? styles.neutralIcon : styles.primaryIcon}`}
        aria-label={isMenuOpen ? "Đóng thao tác nhanh" : "Mở thao tác nhanh"}
        aria-expanded={isMenuOpen}
        aria-controls={menuIdRef.current}
        iconProps={{ iconName: isMenuOpen ? "Cancel" : "More", styles: { root: { color: "inherit" } } }}
        onClick={host.toggleMenu}
      />
    </div>
  );
};
