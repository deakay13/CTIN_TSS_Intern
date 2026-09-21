import * as React from "react";
import { Stack, PrimaryButton, DefaultButton, Icon } from "@fluentui/react";
import { useIsMobile } from "@core/hooks";

export interface IAdmTabHeaderProps {
  title: string;
  subtitle: string;
  badgeText?: string;
  iconName: string;
  actionText?: string;
  actionIconName?: string;
  onActionClick?: () => void;
  secondaryActionText?: string;
  secondaryActionIconName?: string;
  onSecondaryActionClick?: () => void;
  tertiaryActionText?: string;
  tertiaryActionIconName?: string;
  onTertiaryActionClick?: () => void;
}

const ACTION_BUTTON_STYLES = {
  root: {
    borderRadius: "6px",
    height: "38px",
    fontSize: "13px",
    fontWeight: "600" as const,
    backgroundColor: "#0078d4",
    boxShadow: "0 2px 6px rgba(0, 120, 212, 0.25)",
    transition: "all 0.15s ease-in-out",
    whiteSpace: "nowrap" as const,
    padding: "0 16px",
    selectors: {
      ":hover": {
        backgroundColor: "#106ebe",
        boxShadow: "0 4px 10px rgba(0, 120, 212, 0.35)",
      },
    },
  },
  label: {
    whiteSpace: "nowrap" as const,
    fontWeight: "600" as const,
  },
  textContainer: {
    whiteSpace: "nowrap" as const,
  },
};

const SECONDARY_BUTTON_STYLES = {
  root: {
    borderRadius: "6px",
    height: "38px",
    fontSize: "13px",
    fontWeight: "600" as const,
    color: "#0078d4",
    borderColor: "#0078d4",
    backgroundColor: "#ffffff",
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
    transition: "all 0.15s ease-in-out",
    whiteSpace: "nowrap" as const,
    padding: "0 16px",
    selectors: {
      ":hover": {
        backgroundColor: "#f0f7ff",
        color: "#106ebe",
        borderColor: "#106ebe",
      },
    },
  },
  label: {
    whiteSpace: "nowrap" as const,
    fontWeight: "600" as const,
  },
  textContainer: {
    whiteSpace: "nowrap" as const,
  },
};

export const AdmTabHeader: React.FC<IAdmTabHeaderProps> = ({
  title,
  subtitle,
  badgeText,
  iconName,
  actionText,
  actionIconName,
  onActionClick,
  secondaryActionText,
  secondaryActionIconName,
  onSecondaryActionClick,
  tertiaryActionText,
  tertiaryActionIconName,
  onTertiaryActionClick,
}) => {
  const isMobile = useIsMobile();

  const primaryBtnStyles = isMobile
    ? {
        root: {
          ...ACTION_BUTTON_STYLES.root,
          height: "32px",
          fontSize: "12px",
          padding: "0 8px",
        },
        label: { whiteSpace: "nowrap" as const },
        textContainer: { whiteSpace: "nowrap" as const },
      }
    : ACTION_BUTTON_STYLES;

  const secondaryBtnStyles = isMobile
    ? {
        root: {
          ...SECONDARY_BUTTON_STYLES.root,
          height: "32px",
          fontSize: "12px",
          padding: "0 8px",
        },
        label: { whiteSpace: "nowrap" as const },
        textContainer: { whiteSpace: "nowrap" as const },
      }
    : SECONDARY_BUTTON_STYLES;

  return (
    <div
      style={{
        background: "linear-gradient(135deg, #ffffff 0%, #f0f7ff 100%)",
        border: "1px solid #c7d2fe",
        borderRadius: "10px",
        padding: isMobile ? "10px 12px" : "18px 20px",
        boxShadow: "0 2px 8px rgba(0, 120, 212, 0.06)",
        marginBottom: 0,
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      <Stack
        horizontal={!isMobile}
        horizontalAlign="space-between"
        verticalAlign="center"
        tokens={{ childrenGap: isMobile ? 8 : 16 }}
      >
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: isMobile ? 10 : 14 }} style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              width: isMobile ? 32 : 44,
              height: isMobile ? 32 : 44,
              borderRadius: isMobile ? "8px" : "10px",
              backgroundColor: "#0078d4",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: isMobile ? "16px" : "20px",
              flexShrink: 0,
              boxShadow: "0 2px 6px rgba(0, 120, 212, 0.3)",
            }}
          >
            <Icon iconName={iconName} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }} wrap={false}>
              <h3
                style={{
                  margin: 0,
                  fontSize: isMobile ? "15px" : "18px",
                  fontWeight: 600,
                  color: "#0f172a",
                  whiteSpace: isMobile ? "normal" : "nowrap",
                }}
              >
                {title}
              </h3>
              {!isMobile && badgeText && (
                <span
                  style={{
                    backgroundColor: "#e0e7ff",
                    color: "#3730a3",
                    fontSize: "11px",
                    fontWeight: 600,
                    padding: "2px 8px",
                    borderRadius: "12px",
                    lineHeight: "14px",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  {badgeText}
                </span>
              )}
            </Stack>
            {!isMobile && (
              <span style={{ fontSize: "13px", color: "#475569", marginTop: "4px", display: "block" }}>
                {subtitle}
              </span>
            )}
          </div>
        </Stack>

        <Stack
          horizontal={true}
          verticalAlign="center"
          tokens={{ childrenGap: isMobile ? 6 : 10 }}
          style={{ width: isMobile ? "100%" : "auto", flexShrink: 0 }}
        >
          {secondaryActionText && (
            <DefaultButton
              text={secondaryActionText}
              iconProps={secondaryActionIconName ? { iconName: secondaryActionIconName } : undefined}
              onClick={onSecondaryActionClick}
              styles={secondaryBtnStyles}
              style={{ flex: isMobile ? 1 : undefined, width: isMobile ? "auto" : undefined }}
            />
          )}
          {tertiaryActionText && (
            <DefaultButton
              text={tertiaryActionText}
              iconProps={tertiaryActionIconName ? { iconName: tertiaryActionIconName } : undefined}
              onClick={onTertiaryActionClick}
              styles={secondaryBtnStyles}
              style={{ flex: isMobile ? 1 : undefined, width: isMobile ? "auto" : undefined }}
            />
          )}
          {actionText && (
            <PrimaryButton
              text={actionText}
              iconProps={actionIconName ? { iconName: actionIconName } : undefined}
              onClick={onActionClick}
              styles={primaryBtnStyles}
              style={{ flex: isMobile ? 1 : undefined, width: isMobile ? "auto" : undefined }}
            />
          )}
        </Stack>
      </Stack>
    </div>
  );
};
