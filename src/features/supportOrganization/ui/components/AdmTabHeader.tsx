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
    selectors: {
      ":hover": {
        backgroundColor: "#106ebe",
        boxShadow: "0 4px 10px rgba(0, 120, 212, 0.35)",
      },
    },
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
    selectors: {
      ":hover": {
        backgroundColor: "#f0f7ff",
        color: "#106ebe",
        borderColor: "#106ebe",
      },
    },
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

  return (
    <div
      style={{
        background: "linear-gradient(135deg, #ffffff 0%, #f0f7ff 100%)",
        border: "1px solid #c7d2fe",
        borderRadius: "10px",
        padding: isMobile ? "14px" : "18px 20px",
        boxShadow: "0 2px 8px rgba(0, 120, 212, 0.06)",
        marginBottom: "16px",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      <Stack
        horizontal={!isMobile}
        horizontalAlign="space-between"
        verticalAlign="center"
        tokens={{ childrenGap: isMobile ? 12 : 16 }}
      >
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: "10px",
              backgroundColor: "#0078d4",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "20px",
              flexShrink: 0,
              boxShadow: "0 2px 6px rgba(0, 120, 212, 0.3)",
            }}
          >
            <Icon iconName={iconName} />
          </div>
          <div>
            <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#0f172a" }}>
                {title}
              </h3>
              {badgeText && (
                <span
                  style={{
                    backgroundColor: "#e0e7ff",
                    color: "#3730a3",
                    fontSize: "11px",
                    fontWeight: 600,
                    padding: "2px 8px",
                    borderRadius: "12px",
                    lineHeight: "14px",
                  }}
                >
                  {badgeText}
                </span>
              )}
            </Stack>
            <span style={{ fontSize: "13px", color: "#475569", marginTop: "4px", display: "block" }}>
              {subtitle}
            </span>
          </div>
        </Stack>

        <Stack
          horizontal={!isMobile}
          verticalAlign="center"
          tokens={{ childrenGap: 10 }}
          style={{ width: isMobile ? "100%" : "auto" }}
        >
          {secondaryActionText && (
            <DefaultButton
              text={secondaryActionText}
              iconProps={secondaryActionIconName ? { iconName: secondaryActionIconName } : undefined}
              onClick={onSecondaryActionClick}
              styles={SECONDARY_BUTTON_STYLES}
              style={{ width: isMobile ? "100%" : "auto" }}
            />
          )}
          {tertiaryActionText && (
            <DefaultButton
              text={tertiaryActionText}
              iconProps={tertiaryActionIconName ? { iconName: tertiaryActionIconName } : undefined}
              onClick={onTertiaryActionClick}
              styles={SECONDARY_BUTTON_STYLES}
              style={{ width: isMobile ? "100%" : "auto" }}
            />
          )}
          {actionText && (
            <PrimaryButton
              text={actionText}
              iconProps={actionIconName ? { iconName: actionIconName } : undefined}
              onClick={onActionClick}
              styles={ACTION_BUTTON_STYLES}
              style={{ width: isMobile ? "100%" : "auto" }}
            />
          )}
        </Stack>
      </Stack>
    </div>
  );
};
