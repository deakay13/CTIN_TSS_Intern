import * as React from "react";
import { DropdownField } from "@core/ui";
import type { IDropdownOption } from "@core/models";

interface BUFilterProps {
  value: string;
  options: IDropdownOption[];
  onChange: (value: string) => void;
}

export const BUFilter: React.FC<BUFilterProps> = ({
  value,
  options,
  onChange,
}) => (
  <DropdownField
    label=""
    value={value}
    options={options}
    onChange={onChange}
  />
);

export default BUFilter;
