import * as React from "react";
import { useDebounce } from "@core/hooks";
import { type ISupportCategory } from "../models/ISupportCategory";
import { isRegionMatch } from "@features/supportCore";
import type { IMdmListContextFilter } from "../navigation/mdmNavigation";

interface ICategoryListSource {
  readonly records: readonly ISupportCategory[];
}

export const useCategoryList = (
  vm: ICategoryListSource,
  context: IMdmListContextFilter = {},
) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedServiceGroup, setSelectedServiceGroup] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const normalizedContextCode = (context.customerCode || "").trim().toLowerCase();

  const contextCategories = React.useMemo(
    () =>
      vm.records.filter(
        (category) =>
          !context.invalid &&
          (!normalizedContextCode ||
            category.code.trim().toLowerCase() === normalizedContextCode),
      ),
    [vm.records, context.invalid, normalizedContextCode],
  );

  const filteredCategories = React.useMemo(() => {
    return contextCategories.filter((category) => {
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
  }, [contextCategories, debouncedSearchTerm, selectedRegion, selectedServiceGroup, selectedStatus]);

  return {
    searchTerm, setSearchTerm,
    selectedRegion, setSelectedRegion,
    selectedServiceGroup, setSelectedServiceGroup,
    selectedStatus, setSelectedStatus,
    filteredCategories,
    contextMatchCount: contextCategories.length,
  };
};
