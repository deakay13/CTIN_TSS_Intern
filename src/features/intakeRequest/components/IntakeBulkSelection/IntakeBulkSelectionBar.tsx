import * as React from "react";
import { DefaultButton, PrimaryButton, Stack } from "@fluentui/react";

export interface IIntakeBulkSelectionBarProps {
  readonly selectedCount: number;
  readonly pageSelectableCount: number;
  readonly allPageSelected: boolean;
  readonly isBusy: boolean;
  readonly onTogglePage: () => void;
  readonly onClear: () => void;
  readonly onReject: () => void;
}

export const IntakeBulkSelectionBar: React.FC<IIntakeBulkSelectionBarProps> = ({
  selectedCount,
  pageSelectableCount,
  allPageSelected,
  isBusy,
  onTogglePage,
  onClear,
  onReject,
}) => (
  <Stack
    horizontal
    wrap
    verticalAlign="center"
    tokens={{ childrenGap: 8 }}
    styles={{
      root: {
        padding: 10,
        border: "1px solid #c7d2fe",
        borderRadius: 8,
        background: "#f8fbff",
      },
    }}
  >
    <strong>{selectedCount} yêu cầu đã chọn</strong>
    <DefaultButton
      text={allPageSelected ? "Bỏ chọn trang" : `Chọn tất cả trên trang (${pageSelectableCount})`}
      disabled={isBusy || pageSelectableCount === 0}
      onClick={onTogglePage}
    />
    <DefaultButton text="Bỏ chọn" disabled={isBusy || selectedCount === 0} onClick={onClear} />
    <PrimaryButton
      text={`Từ chối đã chọn (${selectedCount})`}
      iconProps={{ iconName: "Blocked2" }}
      disabled={isBusy || selectedCount === 0}
      onClick={onReject}
    />
  </Stack>
);
