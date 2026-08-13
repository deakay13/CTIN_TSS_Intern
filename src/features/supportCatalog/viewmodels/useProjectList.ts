import * as React from "react";
import { useDebounce } from "@core/hooks";
import { type ISupportProject } from "../models/ISupportProject";
import type { ISupportCategory } from "../models/ISupportCategory";
import { matchesSearch, parseDateFilter } from "../helpers/utils";
import { isRegionMatch } from "@features/supportCore";
import type { IMdmListContextFilter } from "../navigation/mdmNavigation";
import {
  isProjectForCustomerCode,
  resolveProjectCustomer,
} from "../helpers/projectCustomerResolver";

interface IProjectListSource {
  readonly records: readonly ISupportProject[];
}

export const useProjectList = (
  vm: IProjectListSource,
  dynamicCategories: readonly ISupportCategory[],
  context: IMdmListContextFilter = {},
) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedSla, setSelectedSla] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const normalizedContextCustomerCode = (context.customerCode || "")
    .trim()
    .toLowerCase();

  const contextProjects = React.useMemo(
    () =>
      vm.records.filter((project) => {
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
        return !context.projectId || project.id === context.projectId;
      }),
    [
      vm.records,
      context.invalid,
      context.projectId,
      dynamicCategories,
      normalizedContextCustomerCode,
    ],
  );

  const filteredProjects = React.useMemo(() => {
    return contextProjects.filter((project) => {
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
        matchesSearch(project.owningRegion, term) ||
        matchesSearch(project.slaPolicy, term) ||
        matchesSearch(project.supportTeam, term);

      const matchRegion = isRegionMatch(project.owningRegion, selectedRegion);
      const matchSla =
        !selectedSla ||
        (project.slaPolicy && project.slaPolicy.toLowerCase().includes(selectedSla.toLowerCase())) ||
        (!project.slaPolicy && "sla standard 24/7".toLowerCase().includes(selectedSla.toLowerCase()));

      let computedStatus = "active";
      const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
      const isExpiredByDate = project.customerServiceEndAt && new Date(project.customerServiceEndAt) < today;

      if (isExpiredByDate) {
        computedStatus = "expired";
      } else if (!project.isActive) {
        computedStatus = "inactive";
      } else if (project.status?.toLowerCase() === "draft") {
        computedStatus = "draft";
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

      return matchSearch && matchRegion && matchSla && matchStatus && matchStartDate && matchEndDate;
    });
  }, [contextProjects, debouncedSearchTerm, selectedRegion, selectedSla, selectedStatus, startDate, endDate, dynamicCategories]);

  return {
    searchTerm, setSearchTerm,
    selectedRegion, setSelectedRegion,
    selectedSla, setSelectedSla,
    selectedStatus, setSelectedStatus,
    startDate, setStartDate,
    endDate, setEndDate,
    filteredProjects,
    contextMatchCount: contextProjects.length,
    contextProjectCode:
      context.projectId && contextProjects.length === 1
        ? contextProjects[0].code
        : undefined,
  };
};
