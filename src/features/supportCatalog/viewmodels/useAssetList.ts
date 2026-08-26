import * as React from "react";
import { useDebounce } from "@core/hooks";
import { type IAsset } from "../models/IAsset";
import { type ISupportProject } from "../models/ISupportProject";
import { type ISupportCategory } from "../models/ISupportCategory";
import type { IMdmListContextFilter } from "../navigation/mdmNavigation";
import { getVendorSupportStatus } from "../helpers/VendorSupportStatus";

export const normalizeSearchText = (str?: string): string => {
  if (!str) return "";
  return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").trim();
};

export const matchesSearch = (text?: string, term?: string): boolean => {
  if (!term || !term.trim()) return true;
  if (!text) return false;
  return normalizeSearchText(text).includes(normalizeSearchText(term));
};

export const parseDateFilter = (val?: string): Date | null => {
  if (!val || !val.trim()) return null;
  if (val.includes("/")) {
    const parts = val.split("/").map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return new Date(parts[2], parts[1] - 1, parts[0]);
    }
  }
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
};

export const useAssetListFilters = (context: IMdmListContextFilter = {}) => {
  const initialSearch = React.useMemo(() => {
    try {
      const search = window.location.search || (window.location.hash.includes("?") ? window.location.hash.split("?")[1] : "");
      const params = new URLSearchParams(search);
      return params.get("search") || "";
    } catch {
      return "";
    }
  }, []);

  const [searchTerm, setSearchTerm] = React.useState(initialSearch);
  const [selectedVendor, setSelectedVendor] = React.useState("all");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [selectedVendorSupportStatus, setSelectedVendorSupportStatus] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  const pageRequest = React.useMemo(() => {
    const isVendorSupportStatusFiltered = selectedVendorSupportStatus !== "all";
    const isDateFiltered = startDate || endDate;

    // Currently OData filter doesn't easily support dynamic date checks or computed statuses in listPage
    // so we still just pass the basic ones.
    return {
      keyword: debouncedSearchTerm.trim() || undefined,
      projectId: context.projectId,
      status: selectedStatus === "all" ? undefined : selectedStatus,
    };
  }, [debouncedSearchTerm, context.projectId, selectedStatus]);

  return {
    searchTerm, setSearchTerm,
    debouncedSearchTerm,
    selectedVendor, setSelectedVendor,
    selectedStatus, setSelectedStatus,
    selectedVendorSupportStatus, setSelectedVendorSupportStatus,
    startDate, setStartDate,
    endDate, setEndDate,
    pageRequest,
  };
};

export const useAssetList = (
  catalog: any,
  vm: any,
  projects: readonly ISupportProject[],
  dynamicVendorOptions: any[],
  context: IMdmListContextFilter = {},
  filters?: ReturnType<typeof useAssetListFilters>
) => {
  const defaultFilters = useAssetListFilters(context);
  const f = filters || defaultFilters;
  
  const { 
    searchTerm, setSearchTerm, debouncedSearchTerm,
    selectedVendor, setSelectedVendor,
    selectedStatus, setSelectedStatus,
    selectedVendorSupportStatus, setSelectedVendorSupportStatus,
    startDate, setStartDate, endDate, setEndDate 
  } = f;

  const projectMap = React.useMemo(() => {
    const map = new Map<number | string, string>();
    projects.forEach((p) => {
      map.set(p.id, p.code);
      map.set(String(p.id), p.code);
      if (p.code) map.set(p.code.toLowerCase(), p.code);
    });
    return map;
  }, [projects]);

  const projectNameMap = React.useMemo(() => {
    const map = new Map<number | string, string>();
    projects.forEach((p) => {
      const val = p.projectName || p.code || "";
      map.set(p.id, val);
      map.set(String(p.id), val);
      if (p.code) map.set(p.code.toLowerCase(), val);
    });
    return map;
  }, [projects]);

  // TSS_Devices has no ProjectId field; the Project -> Device relationship is
  // owned by TSS_Projects.DeviceId, so the association must be resolved from
  // the project side rather than from asset.supportProjectId.
  const deviceProjectsMap = React.useMemo(() => {
    const map = new Map<number, ISupportProject[]>();
    projects.forEach((p) => {
      const deviceIds = p.deviceIds && p.deviceIds.length > 0
        ? p.deviceIds
        : p.deviceId
        ? [p.deviceId]
        : [];
      deviceIds.forEach((deviceId) => {
        const linkedProjects = map.get(deviceId) || [];
        map.set(deviceId, [...linkedProjects, p]);
      });
    });
    return map;
  }, [projects]);

  const contextAssets = React.useMemo(
    () =>
      vm.records.filter((asset: IAsset) => {
        if (context.invalid) return false;
        if (!context.projectId) return true;
        return deviceProjectsMap
          .get(asset.id)
          ?.some((project) => project.id === context.projectId) || false;
      }),
    [vm.records, context.invalid, context.projectId, deviceProjectsMap],
  );

  const filteredAssets = React.useMemo(() => {
    return contextAssets.filter((asset: IAsset) => {
      const term = debouncedSearchTerm.trim();
      const owningProjects = deviceProjectsMap.get(asset.id) || [];

      const matchSearch =
        !term ||
        matchesSearch(asset.assetCode, term) ||
        matchesSearch(asset.assetName, term) ||
        matchesSearch(asset.serialNumber, term) ||
        matchesSearch(asset.partNumber, term) ||
        matchesSearch(asset.installationLocation, term) ||
        matchesSearch(asset.vendorName, term) ||
        owningProjects.some(
          (project) =>
            matchesSearch(project.code, term) ||
            matchesSearch(project.projectName, term),
        );

      let vName = asset.vendorName;
      if (!vName && asset.vendorId) {
        const found = dynamicVendorOptions.find((o: any) => o.id === asset.vendorId);
        if (found) vName = found.vendorName || found.value;
      }

      const matchVendor = selectedVendor === "all" ? true : vName === selectedVendor;
      const matchStatus = selectedStatus === "all" ? true : asset.status === selectedStatus;

      const filterStart = parseDateFilter(startDate);
      const filterEnd = parseDateFilter(endDate);
      const filterEndDay = filterEnd ? new Date(filterEnd.getFullYear(), filterEnd.getMonth(), filterEnd.getDate(), 23, 59, 59) : null;

      const assetStart = asset.warrantyStartAt ? new Date(asset.warrantyStartAt) : null;
      const assetEnd = asset.warrantyEndAt ? new Date(asset.warrantyEndAt) : null;
      const assetDate = assetStart || assetEnd;

      const matchStartDate = !filterStart || (assetDate ? assetDate >= filterStart : true);
      const matchEndDate = !filterEndDay || (assetDate ? assetDate <= filterEndDay : true);
      
      const vendorSupportStatus = asset.warrantyEndAt ? getVendorSupportStatus(new Date(asset.warrantyEndAt)) : "SERVICE NOT PURCHASED";
      const matchVendorSupportStatus = selectedVendorSupportStatus === "all" ? true : vendorSupportStatus === selectedVendorSupportStatus;

      return matchSearch && matchVendor && matchStatus && matchStartDate && matchEndDate && matchVendorSupportStatus;
    });
  }, [contextAssets, debouncedSearchTerm, selectedVendor, selectedStatus, startDate, endDate, deviceProjectsMap, dynamicVendorOptions, selectedVendorSupportStatus]);

  const exactSnLookupAsset = React.useMemo(() => {
    const term = debouncedSearchTerm.trim().toLowerCase();
    if (!term || term.length < 3) return null;
    return contextAssets.find(
      (asset: IAsset) =>
        !!asset.serialNumber && asset.serialNumber.toLowerCase() === term,
    );
  }, [contextAssets, debouncedSearchTerm]);

  // Because we support OData paging, requiresCompleteDataset shouldn't force fetching all items
  // unless we're filtering on properties not supported by OData (like Date bounds, computed vendor status, or projectId).
  const requiresCompleteDataset = Boolean(
    selectedVendor !== "all" ||
    selectedVendorSupportStatus !== "all" ||
    startDate ||
    endDate ||
    context.projectId ||
    debouncedSearchTerm.trim() !== ""
  );

  return {
    searchTerm, setSearchTerm,
    selectedVendor, setSelectedVendor,
    selectedStatus, setSelectedStatus,
    selectedVendorSupportStatus, setSelectedVendorSupportStatus,
    startDate, setStartDate,
    endDate, setEndDate,
    contextAssets,
    filteredAssets,
    exactSnLookupAsset,
    projectMap,
    projectNameMap,
    deviceProjectsMap,
    contextMatchCount: contextAssets.length,
    requiresCompleteDataset,
    contextProjectCode: context.projectId
        ? contextAssets[0]?.projectCode || projectMap.get(context.projectId)
        : undefined,
      contextProjectName: context.projectId
        ? projectNameMap.get(context.projectId) || contextAssets[0]?.projectName || contextAssets[0]?.projectCode || projectMap.get(context.projectId)
        : undefined,
  };
};
