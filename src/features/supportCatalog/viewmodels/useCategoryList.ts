import * as React from "react";
import { useDebounce } from "@core/hooks";
import { type ISupportCategory } from "../models/ISupportCategory";
import { isRegionMatch } from "@features/supportCore";

export const useCategoryList = (vm: any) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedServiceGroup, setSelectedServiceGroup] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  const filteredCategories = React.useMemo(() => {
    return vm.records.filter((category: ISupportCategory) => {
      const matchSearch =
        !debouncedSearchTerm.trim() ||
        category.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        category.code.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        (!!category.phone && category.phone.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
        (!!category.email && category.email.toLowerCase().includes(debouncedSearchTerm.toLowerCase()));

      const matchRegion = isRegionMatch(category.region, selectedRegion);
      const matchServiceGroup = !selectedServiceGroup || (category.serviceGroup && category.serviceGroup.toLowerCase() === selectedServiceGroup.toLowerCase());

      const matchStatus =
        selectedStatus === "all"
          ? true
          : selectedStatus === "active"
          ? category.isActive
          : !category.isActive;

      return matchSearch && matchRegion && matchServiceGroup && matchStatus;
    });
  }, [vm.records, debouncedSearchTerm, selectedRegion, selectedServiceGroup, selectedStatus]);

  return {
    searchTerm, setSearchTerm,
    selectedRegion, setSelectedRegion,
    selectedServiceGroup, setSelectedServiceGroup,
    selectedStatus, setSelectedStatus,
    filteredCategories
  };
};
