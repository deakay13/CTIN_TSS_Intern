import { useState, useMemo, useEffect } from "react";
import type { IDropdownOption } from "../../../core/models";

export const removeVietnameseTones = (str: string) => {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
};

export interface IUseFeatureDropdownProps {
  options: IDropdownOption[];
  value?: string;
  searchable?: boolean;
  allowFreeForm?: boolean;
}

export const useFeatureDropdown = ({ options, value, searchable, allowFreeForm }: IUseFeatureDropdownProps) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const sanitizedOptions = useMemo(() => {
    return options.filter((opt) => !(opt.value === "" && opt.label.trim().toLowerCase().startsWith("chọn ")));
  }, [options]);

  const selectedOption = useMemo(
    () => sanitizedOptions.find((option) => option.value === value && option.value !== "" && !option.disabled),
    [sanitizedOptions, value]
  );

  const displayVal = useMemo(() => {
    if (isSearching) return searchTerm;
    return selectedOption?.label || value || "";
  }, [isSearching, searchTerm, selectedOption, value]);

  const filteredOptions = useMemo(() => {
    if (!searchable || !isSearching || !searchTerm.trim()) return sanitizedOptions;
    const lowerSearch = removeVietnameseTones(searchTerm.trim().toLowerCase());

    return sanitizedOptions.filter((opt) => {
      if (opt.disabled && opt.value.startsWith("header_")) return false;
      return removeVietnameseTones(opt.label.toLowerCase()).includes(lowerSearch);
    });
  }, [sanitizedOptions, searchable, isSearching, searchTerm]);

  useEffect(() => {
    if (!isOpen) {
      setIsSearching(false);
      setSearchTerm(selectedOption?.label || value || "");
    }
  }, [isOpen, selectedOption, value]);

  return {
    isOpen,
    setIsOpen,
    searchTerm,
    setSearchTerm,
    isSearching,
    setIsSearching,
    sanitizedOptions,
    selectedOption,
    displayVal,
    filteredOptions
  };
};
