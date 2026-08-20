import * as React from "react";
import { useDebounce } from "@core/hooks";
import { type ISupportCategory } from "../models/ISupportCategory";
import { isRegionMatch } from "@features/supportCore";
import type { IMdmListContextFilter } from "../navigation/mdmNavigation";

interface ICategoryListSource {
  readonly records: readonly ISupportCategory[];
}

export const useCategoryListFilters = (
  context: IMdmListContextFilter = {},
) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedServiceGroup, setSelectedServiceGroup] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const normalizedContextCode = (context.customerCode || "").trim().toLowerCase();

  const getContextCategories = React.useCallback(
    (records: readonly ISupportCategory[]) =>
      records.filter(
        (category) =>
          !context.invalid &&
          (!normalizedContextCode ||
            category.code.trim().toLowerCase() === normalizedContextCode),
      ),
    [context.invalid, normalizedContextCode],
  );

  const filterRecords = React.useCallback((records: readonly ISupportCategory[]) => {
    return getContextCategories(records).filter((category) => {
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
  }, [debouncedSearchTerm, getContextCategories, selectedRegion, selectedServiceGroup, selectedStatus]);

  const pageRequest = React.useMemo(() => ({
    keyword: debouncedSearchTerm.trim() || undefined,
    customerCode: context.invalid ? "__invalid_context__" : context.customerCode?.trim() || undefined,
    region: selectedRegion || undefined,
    serviceGroup: selectedServiceGroup || undefined,
    isActive: selectedStatus === "all" ? undefined : selectedStatus === "active",
  }), [context.customerCode, context.invalid, debouncedSearchTerm, selectedRegion, selectedServiceGroup, selectedStatus]);

  return {
    searchTerm, setSearchTerm,
    selectedRegion, setSelectedRegion,
    selectedServiceGroup, setSelectedServiceGroup,
    selectedStatus, setSelectedStatus,
    filterRecords,
    getContextMatchCount: (records: readonly ISupportCategory[]) => getContextCategories(records).length,
    pageRequest,
  };
};

export const useCategoryList = (
  vm: ICategoryListSource,
  context: IMdmListContextFilter = {},
) => {
  const filters = useCategoryListFilters(context);
  const filteredCategories = React.useMemo(
    () => filters.filterRecords(vm.records),
    [filters.filterRecords, vm.records],
  );

  return {
    ...filters,
    filteredCategories,
    contextMatchCount: filters.getContextMatchCount(vm.records),
  };
};
