import * as React from "react";
import DropdownField from "../fields/DropdownField";
import type { IDropdownOption } from "@core/models";

interface YearSelectorProps {
  value: number;
  options: IDropdownOption[];
  onChange: (year: number) => void;
  label?: string;
}

export const YearSelector: React.FC<YearSelectorProps> = ({
  value,
  options,
  onChange,
  label,
}) => (
  <DropdownField
    label={label}
    value={String(value)}
    options={options}
    onChange={(val) => onChange(parseInt(val, 10))}
  />
);

export default YearSelector;
