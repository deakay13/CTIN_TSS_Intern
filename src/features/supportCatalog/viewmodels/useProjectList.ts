import * as React from "react";
import { useDebounce } from "@core/hooks";
import { type ISupportProject } from "../models/ISupportProject";
import type { ISupportCategory } from "../models/ISupportCategory";
import { matchesSearch, parseDateFilter } from "../helpers/utils";
import type { IMdmListContextFilter } from "../navigation/mdmNavigation";
import {
  isProjectForCustomerCode,
  resolveProjectCustomer,
} from "../helpers/projectCustomerResolver";

interface IProjectListSource {
  readonly records: readonly ISupportProject[];
}

export const useProjectListFilters = (
  dynamicCategories: readonly ISupportCategory[],
  context: IMdmListContextFilter = {},
) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const normalizedContextCustomerCode = (context.customerCode || "")
    .trim()
    .toLowerCase();

  const getContextProjects = React.useCallback(
    (records: readonly ISupportProject[]) =>
      records.filter((project) => {
        if (context.invalid) return false;
        if (
          normalizedContextCustomerCode &&
          !isProjectForCustomerCode(
            project,
            dynamicCategories,
            normalizedContextCustomerCode,
          )
        ) {
          return false;
        }
        if (context.projectId && project.id !== context.projectId) return false;
        if (context.deviceId) {
          const deviceIds = project.deviceIds?.length
            ? project.deviceIds
            : project.deviceId
            ? [project.deviceId]
            : [];
          if (!deviceIds.includes(context.deviceId)) return false;
        }
        return true;
      }),
    [
      context.invalid,
      context.projectId,
      context.deviceId,
      dynamicCategories,
      normalizedContextCustomerCode,
    ],
  );

  const filterRecords = React.useCallback((records: readonly ISupportProject[]) => {
    return getContextProjects(records).filter((project) => {
      const term = debouncedSearchTerm.trim();
      const resolvedCustomer = resolveProjectCustomer(project, dynamicCategories);
      const custName = resolvedCustomer ? resolvedCustomer.name : project.customerName;
      const custCode = resolvedCustomer ? resolvedCustomer.code : "";

      const matchSearch =
        !term ||
        matchesSearch(project.code, term) ||
        matchesSearch(project.projectName, term) ||
        matchesSearch(project.customerName, term) ||
        matchesSearch(custName, term) ||
        matchesSearch(custCode, term) ||
        matchesSearch(project.deviceName, term) ||
        matchesSearch(project.poCode, term);

      const matchRegion = !selectedRegion || project.owningRegion === selectedRegion;

      let computedStatus = "active";
      const warning = project.customerWarning?.toLowerCase() || "";
      if (warning.includes("hết hạn") || warning.includes("expired")) {
        computedStatus = "expired";
      } else if (warning.includes("ngưng áp dụng") || warning.includes("chưa bắt đầu") || warning.includes("inactive") || !project.isActive || project.status?.toLowerCase() === "draft") {
        computedStatus = "inactive";
      } else {
        computedStatus = "active";
      }

      const matchStatus = selectedStatus === "all" || selectedStatus === computedStatus;

      const filterStart = parseDateFilter(startDate);
      const filterEnd = parseDateFilter(endDate);
      const filterEndDay = filterEnd ? new Date(filterEnd.getFullYear(), filterEnd.getMonth(), filterEnd.getDate(), 23, 59, 59) : null;

      const projectStart = project.customerServiceStartAt ? new Date(project.customerServiceStartAt) : null;
      const projectEnd = project.customerServiceEndAt ? new Date(project.customerServiceEndAt) : null;
      const projectDate = projectStart || projectEnd;

      const matchStartDate = !filterStart || (projectDate ? projectDate >= filterStart : true);
      const matchEndDate = !filterEndDay || (projectDate ? projectDate <= filterEndDay : true);

      return matchSearch && matchRegion && matchStatus && matchStartDate && matchEndDate;
    });
  }, [debouncedSearchTerm, dynamicCategories, endDate, getContextProjects, selectedRegion, selectedStatus, startDate]);

  const pageRequest = React.useMemo(() => ({
    keyword: debouncedSearchTerm.trim() || undefined,
    customerCode: context.invalid ? "__invalid_context__" : context.customerCode?.trim() || undefined,
    projectId: context.invalid ? undefined : context.projectId,
    region: selectedRegion || undefined,
    status: selectedStatus === "all" ? undefined : selectedStatus as "active" | "inactive" | "expired",
    serviceStartFrom: startDate || undefined,
    serviceStartTo: endDate || undefined,
  }), [context.customerCode, context.invalid, context.projectId, debouncedSearchTerm, endDate, selectedRegion, selectedStatus, startDate]);

  return {
    searchTerm, setSearchTerm,
    selectedRegion, setSelectedRegion,
    selectedStatus, setSelectedStatus,
    startDate, setStartDate,
    endDate, setEndDate,
    filterRecords,
    getContextMatchCount: (records: readonly ISupportProject[]) => getContextProjects(records).length,
    getContextProjectCode: (records: readonly ISupportProject[]) => {
      const contextProjects = getContextProjects(records);
      return context.projectId && contextProjects.length === 1
        ? contextProjects[0].code
        : undefined;
    },
    pageRequest,
  };
};

export const useProjectList = (
  vm: IProjectListSource,
  dynamicCategories: readonly ISupportCategory[],
  context: IMdmListContextFilter = {},
) => {
  const filters = useProjectListFilters(dynamicCategories, context);
  const filteredProjects = React.useMemo(
    () => filters.filterRecords(vm.records),
    [filters.filterRecords, vm.records],
  );
  const contextProjects = React.useMemo(
    () => filters.getContextMatchCount(vm.records),
    [filters, vm.records],
  );

  return {
    ...filters,
    filteredProjects,
    contextMatchCount: contextProjects,
    contextProjectCode: filters.getContextProjectCode(vm.records),
  };
};
