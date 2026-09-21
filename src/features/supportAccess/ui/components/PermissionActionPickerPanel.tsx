import { Checkbox, DefaultButton, mergeStyles, PrimaryButton, Stack, Text, TooltipHost } from "@fluentui/react";
import * as React from "react";

import { SidePanel } from "@core/ui/SidePanel";
import type { PermissionAction } from "../../domain/models";

export interface IPermissionActionPickerCategory {
  readonly key: string;
  readonly label: string;
}

export interface IPermissionActionPickerPanelProps {
  readonly actionsByCategory: Readonly<Record<string, readonly PermissionAction[]>>;
  readonly categories: readonly IPermissionActionPickerCategory[];
  readonly isOpen: boolean;
  readonly value: readonly string[];
  onApply(actionCodes: string[]): void;
  onDismiss(): void;
}

const uniqueActionCodes = (actionCodes: readonly string[]): string[] =>
  Array.from(new Set(actionCodes));

const actionGridClassName = mergeStyles({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
  gap: "8px 16px",
  padding: "0 8px",
  selectors: {
    "@media (max-width: 768px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

export const PermissionActionPickerPanel: React.FC<IPermissionActionPickerPanelProps> = ({
  actionsByCategory,
  categories,
  isOpen,
  onApply,
  onDismiss,
  value,
}) => {
  const [draftActionCodes, setDraftActionCodes] = React.useState<string[]>(() => uniqueActionCodes(value));

  React.useEffect(() => {
    if (isOpen) setDraftActionCodes(uniqueActionCodes(value));
  }, [isOpen, value]);

  const toggleAction = (actionCode: string): void => {
    setDraftActionCodes((current) => current.indexOf(actionCode) >= 0
      ? current.filter((code) => code !== actionCode)
      : [...current, actionCode]);
  };

  const toggleCategory = (categoryActionCodes: readonly string[]): void => {
    const allSelected = categoryActionCodes.every((code) => draftActionCodes.indexOf(code) >= 0);
    setDraftActionCodes((current) => allSelected
      ? current.filter((code) => categoryActionCodes.indexOf(code) < 0)
      : uniqueActionCodes([...current, ...categoryActionCodes]));
  };

  const hasActions = categories.some((category) => (actionsByCategory[category.key] || []).length > 0);
  const footer = (
    <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }}>
      <DefaultButton onClick={onDismiss} text="Hủy thay đổi" />
      <PrimaryButton
        onClick={() => onApply(uniqueActionCodes(draftActionCodes))}
        text="Áp dụng lựa chọn"
      />
    </Stack>
  );

  return (
    <SidePanel
      allowFullscreen
      footer={footer}
      isOpen={isOpen}
      onClose={onDismiss}
      title="Chọn quyền thao tác"
      width="medium"
    >
      <div className="custom-scrollbar" style={{ marginTop: "16px", paddingRight: "4px" }}>
        {categories.map((category) => {
          const categoryActions = actionsByCategory[category.key] || [];
          if (categoryActions.length === 0) return null;

          const categoryActionCodes = categoryActions.map((action) => action.actionCode);
          const isAllCategorySelected = categoryActionCodes.every((code) => draftActionCodes.indexOf(code) >= 0);

          return (
            <div key={category.key} style={{ marginBottom: "16px" }}>
              <Stack
                horizontal
                horizontalAlign="space-between"
                style={{ backgroundColor: "#f1f5f9", borderRadius: "6px", marginBottom: "8px", padding: "8px" }}
                verticalAlign="center"
              >
                <Text style={{ color: "#475569", fontSize: "12px", fontWeight: 700 }}>{category.label}</Text>
                <Checkbox
                  checked={isAllCategorySelected}
                  label="Chọn tất cả"
                  onChange={() => toggleCategory(categoryActionCodes)}
                />
              </Stack>
              <div className={actionGridClassName}>
                {categoryActions.map((action) => (
                  <TooltipHost key={action.actionCode} content={action.actionCode} styles={{ root: { minWidth: 0 } }}>
                    <Checkbox
                      checked={draftActionCodes.indexOf(action.actionCode) >= 0}
                      label={action.title}
                      onChange={() => toggleAction(action.actionCode)}
                      styles={({ theme }) => ({
                        root: {
                          minHeight: 44,
                          height: "100%",
                          borderRadius: 6,
                          selectors: {
                            "@media (hover: hover)": {
                              ":hover": { backgroundColor: theme.palette.themeLighterAlt },
                            },
                            ":focus-within": {
                              outline: `2px solid ${theme.palette.themePrimary}`,
                              outlineOffset: "2px",
                            },
                          },
                        },
                        label: { alignItems: "flex-start", width: "100%", padding: "10px 8px", boxSizing: "border-box", cursor: "pointer" },
                        checkbox: { flexShrink: 0 },
                        text: { fontSize: "13px", whiteSpace: "normal", overflowWrap: "anywhere" },
                      })}
                    />
                  </TooltipHost>
                ))}
              </div>
            </div>
          );
        })}
        {!hasActions && (
          <Text style={{ color: "#94a3b8", fontSize: "13px" }}>Chưa có quyền thao tác nào trong hệ thống.</Text>
        )}
      </div>
    </SidePanel>
  );
};

export default PermissionActionPickerPanel;
