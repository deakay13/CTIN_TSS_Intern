import { useState, useMemo, useEffect, RefObject } from "react";
import type { IDropdownOption } from "../../../core/models";
import { removeVietnameseTones } from "./useFeatureDropdown";

export const useDropdownWidth = (isOpen: boolean, containerRef: RefObject<HTMLDivElement>) => {
  const [width, setWidth] = useState<number>(0);
  const menuWidth = useMemo(() => {
    if (typeof window === "undefined") return width;
    return Math.min(width || window.innerWidth - 24, Math.max(180, window.innerWidth - 24));
  }, [width]);

  useEffect(() => {
    if (isOpen && containerRef.current) {
      setWidth(containerRef.current.clientWidth);
    }
  }, [isOpen, containerRef]);

  return { width, menuWidth, setWidth };
};

export const useFeatureDropdownSearch = (options: IDropdownOption[], value?: string, searchable?: boolean) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchText, setSearchText] = useState<string>("");

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchText.trim()) return options;
    const search = removeVietnameseTones(searchText.trim().toLowerCase());
    return options.filter((option) =>
      removeVietnameseTones(option.label.toLowerCase()).includes(search),
    );
  }, [options, searchText, searchable]);

  return {
    isOpen,
    setIsOpen,
    searchText,
    setSearchText,
    selectedOption,
    filteredOptions,
  };
};
