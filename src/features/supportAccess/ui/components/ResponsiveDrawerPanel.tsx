import * as React from "react";
import { Panel, PanelType, IPanelProps } from "@fluentui/react";
import { useIsMobile } from "@core/hooks";

export interface IResponsiveDrawerPanelProps extends IPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  headerText?: string;
  children?: React.ReactNode;
}

export const ResponsiveDrawerPanel: React.FC<IResponsiveDrawerPanelProps> = ({
  isOpen,
  onDismiss,
  headerText,
  children,
  ...rest
}) => {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Panel
        isOpen={isOpen}
        onDismiss={onDismiss}
        type={PanelType.smallFluid}
        headerText={headerText}
        isLightDismiss
        styles={{
          main: {
            maxHeight: "85vh",
            marginTop: "auto",
            borderRadius: "16px 16px 0 0",
            borderTop: "2px solid #0078d4",
          },
        }}
        {...rest}
      >
        <div style={{ paddingBottom: "24px" }}>{children}</div>
      </Panel>
    );
  }

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={onDismiss}
      type={PanelType.medium}
      headerText={headerText}
      isLightDismiss
      {...rest}
    >
      {children}
    </Panel>
  );
};
