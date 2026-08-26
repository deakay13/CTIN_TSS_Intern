import * as React from "react";
import { createPortal } from "react-dom";
import { Icon } from "@fluentui/react";
import styles from "./SidePanel.module.scss";

export type SidePanelWidth = "narrow" | "medium" | "wide" | "extra-wide";

export interface ISidePanelProps {
  /** Whether the panel is open */
  isOpen: boolean;
  /** Called when the panel should close */
  onClose: () => void;
  /** Panel title */
  title?: string;
  /** Icon name for the header (Fluent UI icon) */
  headerIcon?: string;
  /** Panel width preset: narrow (360px) | medium (480px) | wide (600px) | extra-wide (780px) */
  width?: SidePanelWidth;
  /** Footer content */
  footer?: React.ReactNode;
  /** If true, clicking overlay or pressing Escape will not call onClose, but onCloseAttempt instead */
  isBlocking?: boolean;
  /** Whether the panel should close when the overlay is clicked. Defaults to true. */
  closeOnOverlayClick?: boolean;
  /** Called when the user attempts to close a blocking panel */
  onCloseAttempt?: () => void;
  /** Children content for panel body */
  children: React.ReactNode;
  /** Whether to show a fullscreen toggle button in the header */
  allowFullscreen?: boolean;
}

export const SidePanel: React.FC<ISidePanelProps> = ({
  isOpen,
  onClose,
  title,
  headerIcon,
  width = "medium",
  footer,
  isBlocking = false,
  closeOnOverlayClick = true,
  onCloseAttempt,
  children,
  allowFullscreen = false,
}) => {
  const [isClosing, setIsClosing] = React.useState(false);
  const [shouldRender, setShouldRender] = React.useState(isOpen);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
  const prevIsOpenRef = React.useRef(isOpen);
  const scrollYRef = React.useRef(0); // Store scroll position for iOS body-lock restore

  // Handle open/close state with animation
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (isOpen && !prevIsOpenRef.current) {
      setShouldRender(true);
      setIsClosing(false);
      setIsFullscreen(false);
      // iOS Safari fix: position:fixed prevents momentum scroll on background
      scrollYRef.current = window.pageYOffset || document.documentElement.scrollTop;
      document.body.style.overflow = "hidden";
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollYRef.current}px`;
      document.body.style.width = "100%";
    } else if (!isOpen && prevIsOpenRef.current) {
      setIsClosing(true);
      timer = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
        // Restore body scroll + scroll position
        document.body.style.overflow = "";
        document.body.style.position = "";
        document.body.style.top = "";
        document.body.style.width = "";
        window.scrollTo(0, scrollYRef.current);
      }, 250);
    }

    prevIsOpenRef.current = isOpen;

    return () => {
      if (timer) clearTimeout(timer);
      if (document.body.style.position === "fixed") {
        document.body.style.overflow = "";
        document.body.style.position = "";
        document.body.style.top = "";
        document.body.style.width = "";
      }
    };
  }, [isOpen]);

  // Unique ID for this panel instance
  const panelIdRef = React.useRef(
    `side-panel-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
  );

  // Create portal container
  React.useEffect(() => {
    const div = document.createElement("div");
    div.id = panelIdRef.current;
    document.body.appendChild(div);
    setContainer(div);

    return () => {
      if (div && div.parentNode) {
        div.parentNode.removeChild(div);
      }
      // Guard: restore body if panel was open when component unmounts
      if (document.body.style.position === "fixed") {
        document.body.style.overflow = "";
        document.body.style.position = "";
        document.body.style.top = "";
        document.body.style.width = "";
      }
    };
  }, []);

  // Focus panel when opened
  React.useEffect(() => {
    if (isOpen && panelRef.current) {
      panelRef.current.focus();
    }
  }, [isOpen]);

  // Handle close
  const handleClose = React.useCallback(() => {
    if (isBlocking) {
      if (onCloseAttempt) onCloseAttempt();
    } else {
      onClose();
    }
  }, [isBlocking, onClose, onCloseAttempt]);

  // Handle Escape key
  React.useEffect(() => {
    if (!isOpen) return;

    const handleEscapeKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.keyCode === 27) {
        e.preventDefault();
        e.stopPropagation();
        handleClose();
      }
    };

    window.addEventListener("keydown", handleEscapeKey, true);
    return () => {
      window.removeEventListener("keydown", handleEscapeKey, true);
    };
  }, [isOpen, handleClose]);

  // Handle overlay click
  const handleOverlayClick = React.useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget && closeOnOverlayClick) {
        handleClose();
      }
    },
    [handleClose, closeOnOverlayClick],
  );

  // Don't render until we have a container or if not needed
  if (!shouldRender || !container) {
    return null;
  }

  const widthClassMap: Record<string, string> = {
    narrow: styles.narrow,
    medium: styles.medium,
    wide: styles.wide,
    "extra-wide": (styles as Record<string, string>)["extraWide"] || styles.wide,
  };
  const widthClass = isFullscreen ? styles.fullscreen : (widthClassMap[width] || styles.medium);

  const panelContent = (
    <div
      ref={panelRef}
      className={`${styles.overlay} ${isClosing ? styles.closing : ""}`}
      tabIndex={-1}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? "side-panel-title" : undefined}
    >
      <div
        className={`${styles.panel} ${widthClass} ${isClosing ? styles.closing : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        {title ? (
          <div className={styles.panelHeader}>
            <h2 id="side-panel-title">
              {headerIcon && (
                <Icon iconName={headerIcon} className={styles.headerIcon} />
              )}
              {title}
            </h2>
            <div style={{ display: "flex", gap: "4px" }}>
              {allowFullscreen && (
                <button
                  className={styles.closeButton}
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  aria-label={isFullscreen ? "Thu nhỏ" : "Phóng to"}
                  type="button"
                >
                  <Icon iconName={isFullscreen ? "BackToWindow" : "FullScreen"} />
                </button>
              )}
              <button
                className={styles.closeButton}
                onClick={() => onClose()}
                aria-label="Đóng"
                type="button"
              >
                <Icon iconName="Cancel" />
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.panelHeader}>
            <div />
            <div style={{ display: "flex", gap: "4px" }}>
              {allowFullscreen && (
                <button
                  className={styles.closeButton}
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  aria-label={isFullscreen ? "Thu nhỏ" : "Phóng to"}
                  type="button"
                >
                  <Icon iconName={isFullscreen ? "BackToWindow" : "FullScreen"} />
                </button>
              )}
              <button
                className={styles.closeButton}
                onClick={() => onClose()}
                aria-label="Đóng"
                type="button"
              >
                <Icon iconName="Cancel" />
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className={styles.panelBody}>{children}</div>

        {/* Footer */}
        {footer ? <div className={styles.panelFooter}>{footer}</div> : null}
      </div>
    </div>
  );

  return createPortal(panelContent, container);
};

export default SidePanel;
