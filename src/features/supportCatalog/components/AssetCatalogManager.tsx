import * as React from "react";

import { useIsMobile, useDebounce, useUnsavedChangesGuard } from "@core/hooks";
import { PageState } from "@core/ui/page/PageState";
import DataTable, { Column } from "@core/ui/table/DataTable";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField from "@core/ui/fields/DropdownField";
import CustomTextField from "@core/ui/fields/CustomTextField";
import Textarea from "@core/ui/fields/Textarea";
import EditButton from "@core/ui/buttons/EditButton";
import ActionButton from "@core/ui/buttons/ActionButton";
import DateField from "@core/ui/DateField/DateField";
import Modal from "@core/ui/Modal/Modal";
import { InlineAlert } from "@core/ui/InlineAlert";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { PaginationControls, usePagination } from "@core/ui/pagination";

import { ASSET_STATUSES, type AssetStatus, type IAsset } from "../models/IAsset";
import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportProject } from "../models/ISupportProject";
import type { IAssetDraft, ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import AssetService from "../services/AssetService";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";
import { ExcelImportModal } from "./ExcelImportModal";
import CatalogOverflowActions from "./CatalogOverflowActions";
import CatalogExcelTemplateService from "../services/CatalogExcelTemplateService";
import DropdownField2 from "./FeatureDropdownField2";
import type { ISupportAccess } from "@features/supportAccess";
import { useAdmAccess, ADM_COORDINATOR_SET_CODE } from "@features/supportAccess";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";

const ENG_L1 = "L1";
const TL_L1 = "RegionalLead";

interface IAssetFormValues {
  assetCode: string;
  assetName: string;
  assetType: string;
  techGroup: string;
  serialNumber: string;
  vendorName: string;
  partNumber: string;
  installationLocation: string;
  warrantyStartAt: string;
  warrantyEndAt: string;
  supportProjectId: "" | number;
  status: AssetStatus;
}

interface IRmaReplacementRecord {
  id: number;
  oldDeviceId: number;
  assetCode: string;
  oldSerialNumber: string;
  newSerial: string;
  replacementAt: string;
  rmaCaseNo?: string;
  ticketId?: string;
  note?: string;
}

const EMPTY_DRAFT: IAssetFormValues = {
  assetCode: "",
  assetName: "",
  assetType: "",
  techGroup: "",
  serialNumber: "",
  vendorName: "",
  partNumber: "",
  installationLocation: "",
  warrantyStartAt: "",
  warrantyEndAt: "",
  supportProjectId: "",
  status: "Operating",
};

const normalizeSearchText = (str?: string): string => {
  if (!str) return "";
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim();
};

const matchesSearch = (text?: string, term?: string): boolean => {
  if (!term || !term.trim()) return true;
  if (!text) return false;
  return normalizeSearchText(text).includes(normalizeSearchText(term));
};

const toDateValue = (date: Date | string | undefined): string => {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

const formatDateDisplay = (date: Date | string | undefined): string => {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "-";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const STATUS_LABELS: Record<AssetStatus, string> = {
  Operating: "Đang hoạt động",
  Replaced: "Đã thay thế",
  Returned: "Đã trả lại",
  Retired: "Ngưng sử dụng",
};

const STATUS_COLORS: Record<AssetStatus, { color: string; bg: string }> = {
  Operating: { color: "#107c41", bg: "#dff6dd" },
  Replaced: { color: "#0078d4", bg: "#deecf9" },
  Returned: { color: "#797775", bg: "#f3f2f1" },
  Retired: { color: "#a80000", bg: "#fde7e9" },
};

const useResponsiveLayout = () => {
  const isMobile = useIsMobile(768);
  const isTabletOrMobile = useIsMobile(1024);
  const isTablet = isTabletOrMobile && !isMobile;
  const isDesktop = !isTabletOrMobile;
  return { isMobile, isTablet, isDesktop };
};

export const AssetCatalogManager: React.FC<{ catalog: ISupportCatalogManagement, access?: ISupportAccess }> = ({ catalog, access }) => {
  const { isMobile, isTablet, isDesktop } = useResponsiveLayout();
  const service = React.useMemo(() => new AssetService(catalog), [catalog]);
  
  const { access: mdmAccess } = useMdmAccess();
  
  const hasManageRole = React.useMemo(() => {
    return mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE);
  }, [mdmAccess]);

  const editor = React.useMemo(
    () => ({
      list: () => catalog.listAssets(),
      save: (draft: IAssetDraft, id?: number) => service.save(draft, id),
    }),
    [catalog, service]
  );
  const vm = useCatalogEditorVM(editor);

  const [projects, setProjects] = React.useState<readonly ISupportProject[]>([]);
  const [draft, setDraft] = React.useState<IAssetFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = React.useState<boolean>(false);

  const existingAssetKeys = React.useMemo(() => {
    const set = new Set<string>();
    vm.records.forEach((r) => {
      set.add(r.assetCode.toLowerCase());
      set.add(r.serialNumber.toLowerCase());
    });
    return set;
  }, [vm.records]);

const parseExcelDate = (val: any): Date => {
  if (!val) return new Date();
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  const str = String(val).trim();
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d;

  const dmYMatch = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (dmYMatch) {
    const day = Number(dmYMatch[1]);
    const month = Number(dmYMatch[2]);
    const year = Number(dmYMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }

  const yMdMatch = str.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (yMdMatch) {
    const year = Number(yMdMatch[1]);
    const month = Number(yMdMatch[2]);
    const day = Number(yMdMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }

  return new Date();
};

  const handleImportAssets = async (validRows: readonly Record<string, string>[]): Promise<void> => {
    const defaultProjectId = projects.length > 0 ? projects[0].id : 1;
    let successCount = 0;
    const errorsList: string[] = [];

    for (const row of validRows) {
      try {
        const proj = projects.find(
          (p) => p.code.toLowerCase() === (row.projectCode || "").toLowerCase()
        );
        const pId = proj ? proj.id : defaultProjectId;

        let statusVal: AssetStatus = "Operating";
        if (row.status) {
          const s = row.status.toLowerCase();
          if (s.includes("thay thế") || s.includes("replaced")) statusVal = "Replaced";
          else if (s.includes("trả") || s.includes("returned")) statusVal = "Returned";
          else if (s.includes("ngưng") || s.includes("retired")) statusVal = "Retired";
        }

        let rawVendorInput = row.vendorName?.trim() || "";
        let matchedVendorId: number | undefined;
        let finalVendorName: string | undefined = rawVendorInput || undefined;

        if (rawVendorInput && dynamicVendorOptions.length > 0) {
          const lower = rawVendorInput.toLowerCase();
          const foundV = dynamicVendorOptions.find(
            (v: any) =>
              (v.vendorCode && v.vendorCode.toLowerCase() === lower) ||
              (v.vendorName && v.vendorName.toLowerCase() === lower) ||
              (v.value && v.value.toLowerCase() === lower) ||
              (v.label && v.label.toLowerCase() === lower) ||
              (v.id && String(v.id) === rawVendorInput) ||
              (v.vendorCode && v.vendorCode.toLowerCase().includes(lower)) ||
              (v.vendorName && v.vendorName.toLowerCase().includes(lower)) ||
              (v.value && v.value.toLowerCase().includes(lower))
          );
          if (foundV) {
            matchedVendorId = (foundV as any).id;
            finalVendorName = (foundV as any).vendorName || foundV.value;
          }
        }

        const saved = await vm.save({
          assetCode: row.assetCode || "",
          assetName: row.assetName || row.assetCode || "Thiết bị CNTT",
          assetType: row.assetType || "Thiết bị Mạng",
          techGroup: row.techGroup || undefined,
          serialNumber: row.serialNumber || "",
          vendorName: finalVendorName,
          vendorId: matchedVendorId,
          partNumber: row.partNumber || "PN-GENERIC",
          installationLocation: row.installationLocation || undefined,
          warrantyStartAt: row.warrantyStartAt ? parseExcelDate(row.warrantyStartAt) : undefined,
          warrantyEndAt: row.warrantyEndAt ? parseExcelDate(row.warrantyEndAt) : undefined,
          supportProjectId: pId,
          status: statusVal,
        });

        if (!saved) {
          throw new Error(vm.error || "Không thể lưu dữ liệu thiết bị.");
        }
        successCount++;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error("[Import Asset Error]:", row.assetCode, errMsg);
        errorsList.push(`Thiết bị "${row.assetCode || 'không mã'}": ${errMsg}`);
      }
    }

    await vm.reload();

    if (errorsList.length > 0) {
      addToast("warning", "Kết quả Import Thiết bị", `Đã nhập thành công ${successCount}/${validRows.length} Thiết bị. Chi tiết lỗi: ${errorsList.join("; ")}`);
    } else {
      addToast("success", "Import thành công", `Đã nhập thành công ${successCount} Thiết bị vào hệ thống!`);
    }
  };

  // Toast Notifications State
  const [toasts, setToasts] = React.useState<IToast[]>([]);
  const addToast = React.useCallback((type: "success" | "error" | "warning" | "info", title: string, message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, message, duration: 4000 }]);
  }, []);
  const removeToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // RMA Replacement State (TSS_DeviceReplacements)
  const [isRmaModalOpen, setIsRmaModalOpen] = React.useState<boolean>(false);
  const [rmaTargetAsset, setRmaTargetAsset] = React.useState<IAsset | null>(null);
  const [newSerial, setNewSerial] = React.useState("");
  const [replacementAt, setReplacementAt] = React.useState(toDateValue(new Date()));
  const [rmaCaseNo, setRmaCaseNo] = React.useState("");
  const [ticketId, setTicketId] = React.useState("");
  const [note, setNote] = React.useState("");
  const [rmaError, setRmaError] = React.useState<string>();
  const [rmaSaving, setRmaSaving] = React.useState(false);
  const [rmaHistory, setRmaHistory] = React.useState<IRmaReplacementRecord[]>([]);
  const [ticketOptions, setTicketOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [ticketSearchInput, setTicketSearchInput] = React.useState("");
  const [isTicketDropdownOpen, setIsTicketDropdownOpen] = React.useState(false);

  const filteredTicketSuggestions = React.useMemo(() => {
    if (!ticketSearchInput.trim()) return ticketOptions;
    const term = ticketSearchInput.toLowerCase().trim();
    return ticketOptions.filter(
      (opt) => opt.label.toLowerCase().includes(term) || opt.value.toLowerCase().includes(term)
    );
  }, [ticketOptions, ticketSearchInput]);

  // Filters state
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedProject, setSelectedProject] = React.useState("");
  const [selectedType, setSelectedType] = React.useState("");
  const [selectedTechGroup, setSelectedTechGroup] = React.useState("");
  const [selectedVendor, setSelectedVendor] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const parseDateFilter = (val?: string): Date | null => {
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

  const [categories, setCategories] = React.useState<readonly ISupportCategory[]>([]);

  React.useEffect(() => {
    let isMounted = true;
    catalog
      .listProjects()
      .then((items) => {
        if (isMounted) setProjects(items || []);
      })
      .catch((error: unknown) => {
        if (isMounted) setFormError(error instanceof Error ? error.message : "Không thể tải danh sách mã hợp đồng.");
      });

    catalog
      .listCategories()
      .then((items) => {
        if (isMounted) setCategories(items || []);
      })
      .catch(() => {});

    if (typeof (catalog as any)?.getTicketOptions === "function") {
      (catalog as any)
        .getTicketOptions()
        .then((opts: any[]) => {
          if (isMounted && Array.isArray(opts)) {
            setTicketOptions([{ value: "", label: "-- Không chọn / Không có Ticket --" }, ...opts]);
          }
        })
        .catch(() => {});
    }

    if (typeof (catalog as any)?.listDeviceReplacements === "function") {
      (catalog as any)
        .listDeviceReplacements()
        .then((items: any[]) => {
          if (isMounted && Array.isArray(items)) {
            setRmaHistory(
              items.map((item) => ({
                id: item.id || Date.now(),
                oldDeviceId: item.oldDeviceId,
                assetCode: item.assetCode || "TB",
                oldSerialNumber: item.oldSerialNumber || "-",
                newSerial: item.newSerial,
                replacementAt: formatDateDisplay(item.replacementAt),
                rmaCaseNo: item.rmaCaseNo,
                ticketId: item.ticketId,
                note: item.note,
              }))
            );
          }
        })
        .catch(() => {});
    }

    return () => {
      isMounted = false;
    };
  }, [catalog]);

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!draft.assetCode.trim()) {
      setFormError("Vui lòng nhập Mã thiết bị.");
      return;
    }
    if (!draft.assetName.trim()) {
      setFormError("Vui lòng nhập Tên thiết bị.");
      return;
    }
    if (!draft.supportProjectId) {
      setFormError("Vui lòng chọn Dự án.");
      return;
    }
    if (!draft.assetType.trim()) {
      setFormError("Vui lòng chọn Loại thiết bị.");
      return;
    }
    if (!draft.vendorName.trim()) {
      setFormError("Vui lòng chọn Hãng.");
      return;
    }
    if (!draft.partNumber.trim()) {
      setFormError("Vui lòng nhập Part Number.");
      return;
    }
    if (!draft.serialNumber.trim()) {
      setFormError("Vui lòng nhập Serial Number.");
      return;
    }
    const isEditMode = !!editingId;
    const startObj = parseDateFilter(draft.warrantyStartAt);
    const endObj = parseDateFilter(draft.warrantyEndAt);
    const todayObj = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

    if (startObj && startObj < todayObj && !isEditMode) {
      setFormError("Ngày bắt đầu bảo hành phải từ ngày hiện tại trở đi.");
      return;
    }

    if (startObj && endObj) {
      if (startObj >= endObj) {
        setFormError("Thời hạn bảo hành: Ngày bắt đầu không được lớn hơn hoặc bằng ngày hết hạn, và ngược lại.");
        return;
      }
    }
    try {
      const saved = await vm.save(
        {
          assetCode: draft.assetCode.trim(),
          assetName: draft.assetName.trim(),
          assetType: draft.assetType.trim(),
          techGroup: draft.techGroup.trim() || undefined,
          serialNumber: draft.serialNumber.trim(),
          vendorName: draft.vendorName.trim(),
          partNumber: draft.partNumber.trim(),
          installationLocation: draft.installationLocation.trim() || undefined,
          warrantyStartAt: parseDateFilter(draft.warrantyStartAt) || undefined,
          warrantyEndAt: parseDateFilter(draft.warrantyEndAt) || undefined,
          supportProjectId: draft.supportProjectId,
          status: draft.status,
        },
        editingId
      );
      if (saved) {
        setDraft(EMPTY_DRAFT);
        setEditingId(undefined);
        setIsModalOpen(false);
        addToast("success", "Thành công", isEditMode ? "Cập nhật thông tin Thiết bị thành công!" : "Tạo mới Thiết bị thành công!");
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    }
  };

  const edit = async (asset: IAsset): Promise<void> => {
    let currentVendors = dynamicVendorOptions;
    if (currentVendors.length === 0 && typeof (catalog as any)?.getVendorOptions === "function") {
      try {
        currentVendors = await (catalog as any).getVendorOptions();
        setDynamicVendorOptions(currentVendors);
      } catch {}
    }

    let matchedVendor = asset.vendorName || "";
    if ((!matchedVendor || matchedVendor.startsWith("Hãng #")) && asset.vendorId && currentVendors.length > 0) {
      const foundById = currentVendors.find((v: any) => v.id === asset.vendorId);
      if (foundById) {
        matchedVendor = foundById.value;
      }
    }
    if (matchedVendor && currentVendors.length > 0) {
      const foundV = currentVendors.find(
        (v) =>
          (v.value && v.value.toLowerCase() === matchedVendor.toLowerCase()) ||
          (v.label && v.label.toLowerCase() === matchedVendor.toLowerCase()) ||
          (v.label && v.label.toLowerCase().includes(matchedVendor.toLowerCase())) ||
          (v.value && matchedVendor.toLowerCase().includes(v.value.toLowerCase()))
      );
      if (foundV) {
        matchedVendor = foundV.value;
      }
    }

    setDraft({
      assetCode: asset.assetCode,
      assetName: asset.assetName || "",
      assetType: asset.assetType || "",
      techGroup: asset.techGroup || "",
      serialNumber: asset.serialNumber || "",
      vendorName: matchedVendor,
      partNumber: asset.partNumber || "",
      installationLocation: asset.installationLocation || "",
      warrantyStartAt: asset.warrantyStartAt ? formatDateDisplay(asset.warrantyStartAt) : "",
      warrantyEndAt: asset.warrantyEndAt ? formatDateDisplay(asset.warrantyEndAt) : "",
      supportProjectId: asset.supportProjectId,
      status: asset.status,
    });
    setEditingId(asset.id);
    setFormError(undefined);
    setIsModalOpen(true);
  };

  const openRmaModal = (asset: IAsset): void => {
    setRmaTargetAsset(asset);
    setNewSerial("");
    setReplacementAt(formatDateDisplay(new Date()));
    setRmaCaseNo("");
    setTicketId("");
    setTicketSearchInput("");
    setIsTicketDropdownOpen(false);
    setNote("");
    setRmaError(undefined);
    if (typeof (catalog as any)?.getTicketOptions === "function") {
      (catalog as any)
        .getTicketOptions()
        .then((opts: any[]) => {
          if (Array.isArray(opts)) {
            setTicketOptions([{ value: "", label: "-- Không chọn / Không có Ticket --" }, ...opts]);
          }
        })
        .catch(() => {});
    }
    setIsRmaModalOpen(true);
  };

  const handleRmaSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!rmaTargetAsset) return;
    const cleanNewSerial = newSerial.trim().toUpperCase();
    if (!cleanNewSerial) {
      setRmaError("Vui lòng nhập Số Serial mới.");
      return;
    }
    if (!/^[A-Z0-9_-]{3,50}$/i.test(cleanNewSerial)) {
      setRmaError("Số Serial mới chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 50 ký tự).");
      return;
    }
    if (rmaTargetAsset.serialNumber && cleanNewSerial === rmaTargetAsset.serialNumber.trim().toUpperCase()) {
      setRmaError("Số Serial mới không được trùng với Serial cũ hiện tại.");
      return;
    }
    const duplicateAsset = vm.records.find((a) => a.id !== rmaTargetAsset.id && a.serialNumber && a.serialNumber.trim().toUpperCase() === cleanNewSerial);
    if (duplicateAsset) {
      setRmaError(`Số Serial "${cleanNewSerial}" đã tồn tại cho thiết bị "${duplicateAsset.assetCode}" trên hệ thống!`);
      return;
    }
    if (!replacementAt.trim()) {
      setRmaError("Vui lòng chọn Ngày thay thế.");
      return;
    }
    const replaceDate = new Date(replacementAt);
    if (isNaN(replaceDate.getTime())) {
      setRmaError("Ngày thay thế không hợp lệ.");
      return;
    }
    if (replaceDate.getTime() > Date.now() + 86400000) {
      setRmaError("Ngày thay thế không thể là một ngày trong tương lai.");
      return;
    }
    if (!rmaCaseNo.trim()) {
      setRmaError("Vui lòng nhập Mã hồ sơ RMA (RmaCaseNo).");
      return;
    }
    if (!ticketId.trim()) {
      setRmaError("Vui lòng chọn Mã Ticket liên quan (TicketId).");
      return;
    }
    setRmaError(undefined);
    setRmaSaving(true);
    try {
      const updated = await vm.save(
        {
          assetCode: rmaTargetAsset.assetCode,
          assetName: rmaTargetAsset.assetName,
          assetType: rmaTargetAsset.assetType,
          techGroup: rmaTargetAsset.techGroup,
          serialNumber: newSerial.trim(),
          vendorName: rmaTargetAsset.vendorName,
          partNumber: rmaTargetAsset.partNumber,
          installationLocation: rmaTargetAsset.installationLocation,
          warrantyStartAt: rmaTargetAsset.warrantyStartAt,
          warrantyEndAt: rmaTargetAsset.warrantyEndAt,
          supportProjectId: rmaTargetAsset.supportProjectId,
          status: "Replaced",
        },
        rmaTargetAsset.id
      );
      if (updated) {
        let savedRepRecord: any = null;
        if (typeof (catalog as any)?.saveDeviceReplacement === "function") {
          try {
            savedRepRecord = await (catalog as any).saveDeviceReplacement({
              oldDeviceId: rmaTargetAsset.id,
              assetCode: rmaTargetAsset.assetCode,
              oldSerialNumber: rmaTargetAsset.serialNumber || "-",
              newSerial: cleanNewSerial,
              replacementAt: replaceDate,
              rmaCaseNo: rmaCaseNo.trim() || undefined,
              ticketId: ticketId.trim() || undefined,
              note: note.trim() || undefined,
            });
          } catch (repErr) {
            console.error("[RMA Replacement Save Error]:", repErr);
          }
        }

        setRmaHistory((prev) => [
          {
            id: savedRepRecord?.id || Date.now(),
            oldDeviceId: rmaTargetAsset.id,
            assetCode: rmaTargetAsset.assetCode,
            oldSerialNumber: rmaTargetAsset.serialNumber || "-",
            newSerial: cleanNewSerial,
            replacementAt: formatDateDisplay(replacementAt),
            rmaCaseNo: rmaCaseNo.trim() || undefined,
            ticketId: ticketId.trim() || undefined,
            note: note.trim() || undefined,
          },
          ...prev,
        ]);
        setIsRmaModalOpen(false);
        addToast("success", "Thành công", `Đổi Serial RMA thành công cho thiết bị ${rmaTargetAsset.assetCode} và đã lưu vào TSS_DeviceReplacements!`);
      }
    } catch (err) {
      setRmaError(err instanceof Error ? err.message : "Không thể đổi Serial Number.");
    } finally {
      setRmaSaving(false);
    }
  };

  const closeModal = (): void => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setIsModalOpen(false);
  };

  // Summary counts
  const totalCount = vm.records.length;
  const operatingCount = vm.records.filter((a) => a.status === "Operating").length;
  const replacedCount = vm.records.filter((a) => a.status === "Replaced" || a.status === "Returned").length;
  const retiredCount = vm.records.filter((a) => a.status === "Retired").length;

  const uniqueTypes = React.useMemo(() => {
    const types = new Set<string>();
    vm.records.forEach((a) => a.assetType && types.add(a.assetType));
    return Array.from(types);
  }, [vm.records]);

  const uniqueTechGroups = React.useMemo(() => {
    const groups = new Set<string>();
    vm.records.forEach((a) => a.techGroup && groups.add(a.techGroup));
    return Array.from(groups);
  }, [vm.records]);

  const uniqueVendors = React.useMemo(() => {
    const vendors = new Set<string>();
    vm.records.forEach((a) => a.vendorName && vendors.add(a.vendorName));
    return Array.from(vendors);
  }, [vm.records]);

  const [dynamicVendorOptions, setDynamicVendorOptions] = React.useState<{ value: string; label: string }[]>([]);

  React.useEffect(() => {
    let isMounted = true;
    const cat = catalog as any;
    if (typeof cat?.getVendorOptions === "function") {
      cat.getVendorOptions().then((opts: { value: string; label: string }[]) => {
        if (isMounted && opts && opts.length > 0) {
          setDynamicVendorOptions(opts);
        }
      }).catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, [catalog]);

  const vendorFormOptions = React.useMemo(() => {
    let opts = [...dynamicVendorOptions];
    if (opts.length === 0) {
      const fallbackList = Array.from(new Set([...uniqueVendors, "Cisco", "Juniper", "Fortinet", "Dell", "HPE", "Aruba", "Palo Alto", "Check Point"]));
      opts = fallbackList.map((v) => ({ value: v, label: v }));
    }
    if (draft.vendorName && !opts.some((o) => o.value.toLowerCase() === draft.vendorName.toLowerCase())) {
      opts.unshift({ value: draft.vendorName, label: draft.vendorName });
    }
    return [{ value: "", label: "Chọn Hãng sản xuất" }, ...opts];
  }, [dynamicVendorOptions, uniqueVendors, draft.vendorName]);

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

  const existingProjectKeys = React.useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.code) set.add(p.code.toLowerCase());
      set.add(String(p.id).toLowerCase());
    });
    return set;
  }, [projects]);

  const existingCustomerKeys = React.useMemo(() => {
    const set = new Set<string>();
    categories.forEach((c) => {
      if (c.code) set.add(c.code.trim().toLowerCase());
      if (c.name) set.add(c.name.trim().toLowerCase());
      set.add(String(c.id).toLowerCase());
    });
    projects.forEach((p) => {
      if (p.customerName) set.add(p.customerName.trim().toLowerCase());
    });
    return set;
  }, [categories, projects]);

  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  useUnsavedChangesGuard(draft, EMPTY_DRAFT, isModalOpen);

  const projectOptions = React.useMemo(() => {
    const opts = projects.map((p) => ({
      value: String(p.id),
      label: p.projectName ? `${p.code} - ${p.projectName}` : p.code,
    }));
    return [{ value: "", label: "Tất cả dự án" }, ...opts];
  }, [projects]);

  const filteredAssets = React.useMemo(() => {
    return vm.records.filter((asset) => {
      const term = debouncedSearchTerm.trim();
      const pName = projectNameMap.get(asset.supportProjectId) || "";
      const pCode = projectMap.get(asset.supportProjectId) || "";

      const matchSearch =
        !term ||
        matchesSearch(asset.assetCode, term) ||
        matchesSearch(asset.assetName, term) ||
        matchesSearch(asset.serialNumber, term) ||
        matchesSearch(asset.partNumber, term) ||
        matchesSearch(asset.installationLocation, term) ||
        matchesSearch(asset.vendorName, term) ||
        matchesSearch(asset.assetType, term) ||
        matchesSearch(asset.techGroup, term) ||
        matchesSearch(String(asset.supportProjectId), term) ||
        matchesSearch(pCode, term) ||
        matchesSearch(pName, term);

      const matchProject = !selectedProject || String(asset.supportProjectId) === selectedProject || pCode === selectedProject;
      const matchType = !selectedType || asset.assetType === selectedType;
      const matchTechGroup = !selectedTechGroup || asset.techGroup === selectedTechGroup;
      const matchVendor = !selectedVendor || asset.vendorName === selectedVendor;
      const matchStatus = selectedStatus === "all" ? true : asset.status === selectedStatus;

      const filterStart = parseDateFilter(startDate);
      const filterEnd = parseDateFilter(endDate);
      const filterEndDay = filterEnd ? new Date(filterEnd.getFullYear(), filterEnd.getMonth(), filterEnd.getDate(), 23, 59, 59) : null;

      const assetStart = asset.warrantyStartAt ? new Date(asset.warrantyStartAt) : null;
      const assetEnd = asset.warrantyEndAt ? new Date(asset.warrantyEndAt) : null;
      const assetDate = assetStart || assetEnd;

      const matchStartDate = !filterStart || (assetDate ? assetDate >= filterStart : true);
      const matchEndDate = !filterEndDay || (assetDate ? assetDate <= filterEndDay : true);

      return matchSearch && matchProject && matchType && matchTechGroup && matchVendor && matchStatus && matchStartDate && matchEndDate;
    });
  }, [vm.records, debouncedSearchTerm, selectedProject, selectedType, selectedTechGroup, selectedVendor, selectedStatus, startDate, endDate, projectMap, projectNameMap]);

  const assetPagination = usePagination(filteredAssets, 10);

  // RMA Replacement History Filter State & Pagination
  const [rmaSearchTerm, setRmaSearchTerm] = React.useState("");
  const [rmaStartDate, setRmaStartDate] = React.useState("");
  const [rmaEndDate, setRmaEndDate] = React.useState("");

  const debouncedRmaSearchTerm = useDebounce(rmaSearchTerm, 300);

  const filteredRmaHistory = React.useMemo(() => {
    return rmaHistory.filter((item) => {
      const term = debouncedRmaSearchTerm.trim().toLowerCase();
      const matchedAsset = vm.records.find((a: IAsset) => a.id === item.oldDeviceId);
      const code = (item.assetCode && item.assetCode !== "TB") ? item.assetCode : matchedAsset?.assetCode || item.assetCode || "";
      const oldSerial = (item.oldSerialNumber && item.oldSerialNumber !== "-") ? item.oldSerialNumber : matchedAsset?.serialNumber || item.oldSerialNumber || "";

      let ticketDisplay = item.ticketId || "";
      if (item.ticketId) {
        const rawId = item.ticketId.replace("Ticket #", "").trim();
        const found = ticketOptions.find(
          (t) =>
            t.value === rawId ||
            (t as any).id === Number(rawId) ||
            (t as any).ticketCode === item.ticketId ||
            (t as any).ticketCode === rawId ||
            t.label.includes(rawId)
        );
        if (found) {
          ticketDisplay = `${(found as any).ticketCode || ""} ${found.label} ${item.ticketId}`;
        }
      }

      const matchSearch =
        !term ||
        code.toLowerCase().includes(term) ||
        oldSerial.toLowerCase().includes(term) ||
        item.newSerial.toLowerCase().includes(term) ||
        (item.rmaCaseNo && item.rmaCaseNo.toLowerCase().includes(term)) ||
        (ticketDisplay && ticketDisplay.toLowerCase().includes(term)) ||
        (item.note && item.note.toLowerCase().includes(term));

      const filterStart = parseDateFilter(rmaStartDate);
      const filterEnd = parseDateFilter(rmaEndDate);

      const replaceDate = parseDateFilter(item.replacementAt);

      const matchStartDate = !filterStart || (replaceDate ? replaceDate >= filterStart : true);
      const matchEndDate = !filterEnd || (replaceDate ? replaceDate <= new Date(filterEnd.getFullYear(), filterEnd.getMonth(), filterEnd.getDate(), 23, 59, 59) : true);

      return matchSearch && matchStartDate && matchEndDate;
    });
  }, [rmaHistory, debouncedRmaSearchTerm, rmaStartDate, rmaEndDate, vm.records, ticketOptions]);

  const rmaPagination = usePagination(filteredRmaHistory, 10);

  const exactSnLookupAsset = React.useMemo(() => {
    const term = debouncedSearchTerm.trim().toLowerCase();
    if (!term || term.length < 3) return null;
    return vm.records.find((a) => a.serialNumber.toLowerCase() === term);
  }, [vm.records, debouncedSearchTerm]);

  // Exact column titles & 12 fields mapping matching TSS_Devices
  const columns: Column<IAsset>[] = [
    {
      id: "assetCode",
      title: "Mã Thiết bị",
      width: "130px",
      sortAccessor: (item) => item.assetCode,
      render: (item) => (
        <span style={{ fontWeight: 600, color: "#0078d4" }}>
          {item.assetCode}
        </span>
      ),
    },
    {
      id: "assetName",
      title: "Tên Thiết bị",
      width: "180px",
      sortAccessor: (item) => item.assetName || item.assetCode,
      render: (item) => item.assetName || item.assetCode,
    },
    {
      id: "supportProjectId",
      title: "Mã hợp đồng",
      width: "160px",
      sortAccessor: (item) => item.projectCode || projectMap.get(item.supportProjectId) || "",
      render: (item) => {
        const code = item.projectCode || projectMap.get(item.supportProjectId) || (item.supportProjectId ? `Mã hợp đồng #${item.supportProjectId}` : undefined);
        return code ? (
          <span style={{ fontWeight: 600, color: "#0078d4" }}>{code}</span>
        ) : (
          <span style={{ color: "#a19f9d" }}>-</span>
        );
      },
    },
    {
      id: "projectName",
      title: "Tên hợp đồng",
      width: "180px",
      sortAccessor: (item) => item.projectName || projectNameMap.get(item.supportProjectId) || "",
      render: (item) => {
        const name = item.projectName || projectNameMap.get(item.supportProjectId);
        return name ? (
          <span>{name}</span>
        ) : (
          <span style={{ color: "#a19f9d" }}>-</span>
        );
      },
    },
    {
      id: "assetType",
      title: "Loại",
      width: "120px",
      sortAccessor: (item) => item.assetType || "",
      render: (item) => item.assetType || "-",
    },
    {
      id: "techGroup",
      title: "Nhóm công nghệ",
      width: "150px",
      sortAccessor: (item) => item.techGroup || "",
      render: (item) => item.techGroup || "-",
    },
    {
      id: "vendorName",
      title: "Hãng",
      width: "120px",
      sortAccessor: (item) => item.vendorName || "",
      render: (item) => {
        let vName = item.vendorName || "";
        if (vName.includes("[object Object]")) {
          vName = "";
        }
        if (item.vendorId && dynamicVendorOptions.length > 0) {
          const found = dynamicVendorOptions.find((o: any) => o.id === item.vendorId);
          if (found) {
            vName = (found as any).vendorName || found.value;
          }
        }
        return vName || "-";
      },
    },
    {
      id: "partNumber",
      title: "Part Number",
      width: "140px",
      sortAccessor: (item) => item.partNumber || "",
      render: (item) => item.partNumber || "-",
    },
    {
      id: "serialNumber",
      title: "Serial Number",
      width: "150px",
      sortAccessor: (item) => item.serialNumber,
      render: (item) => (
        <span style={{ fontWeight: 600, color: "#0078d4" }}>
          {item.serialNumber}
        </span>
      ),
    },
    {
      id: "installationLocation",
      title: "Vị trí thiết bị",
      width: "150px",
      sortAccessor: (item) => item.installationLocation || "",
      render: (item) => item.installationLocation || "-",
    },
    {
      id: "warrantyPeriod",
      title: "Thời hạn hỗ trợ",
      width: "180px",
      sortAccessor: (item) => item.warrantyEndAt,
      render: (item) => (
        <div style={{ fontSize: "13px", lineHeight: "1.5" }}>
          <div>Từ {formatDateDisplay(item.warrantyStartAt)}</div>
          <div style={{ color: "#605e5c" }}>đến {formatDateDisplay(item.warrantyEndAt)}</div>
        </div>
      ),
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "130px",
      sortAccessor: (item) => item.status,
      render: (item) => {
        const style = STATUS_COLORS[item.status] || { color: "#323130", bg: "#f3f2f1" };
        return (
          <span
            style={{
              display: "inline-block",
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "12px",
              fontWeight: 600,
              color: style.color,
              backgroundColor: style.bg,
              whiteSpace: "nowrap",
            }}
          >
            {STATUS_LABELS[item.status] || item.status}
          </span>
        );
      },
    },
    ...(hasManageRole ? [{
      id: "actions",
      title: "Thao tác",
      width: "100px",
      align: "center",
      sticky: "right",
      render: (item: IAsset) => (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <CatalogOverflowActions
            actions={[
              {
                key: "edit",
                text: "Chỉnh sửa",
                iconName: "Edit",
                onClick: () => edit(item),
              },
              {
                key: "rma",
                text: "Đổi SN",
                iconName: "Sync",
                onClick: () => openRmaModal(item),
              },
            ]}
            ariaLabel="Thao tác thiết bị"
          />
        </div>
      ),
    } as Column<IAsset>] : []),
  ];

  const rmaColumns: Column<IRmaReplacementRecord>[] = [
    {
      id: "assetCode",
      title: "Mã Thiết bị cũ",
      width: "160px",
      sortAccessor: (item) => item.assetCode,
      render: (item) => {
        const matched = vm.records.find((a: IAsset) => a.id === item.oldDeviceId);
        const code = (item.assetCode && item.assetCode !== "TB") ? item.assetCode : matched?.assetCode || item.assetCode || "-";
        return (
          <span style={{ fontWeight: 600, color: "#0078d4" }}>
            {code}
          </span>
        );
      },
    },
    {
      id: "oldSerialNumber",
      title: "Serial Cũ",
      width: "140px",
      render: (item) => {
        const matched = vm.records.find((a: IAsset) => a.id === item.oldDeviceId);
        const serial = (item.oldSerialNumber && item.oldSerialNumber !== "-") ? item.oldSerialNumber : matched?.serialNumber || item.oldSerialNumber || "-";
        return (
          <span style={{ color: "#a80000", textDecoration: "line-through" }}>
            {serial}
          </span>
        );
      },
    },
    {
      id: "newSerial",
      title: "Serial Mới",
      width: "150px",
      sortAccessor: (item) => item.newSerial,
      render: (item) => (
        <span style={{ color: "#107c41", fontWeight: 600 }}>
          {item.newSerial}
        </span>
      ),
    },
    {
      id: "replacementAt",
      title: "Ngày thay thế",
      width: "140px",
      sortAccessor: (item) => item.replacementAt,
      render: (item) => item.replacementAt,
    },
    {
      id: "rmaCaseNo",
      title: "Mã RMA",
      width: "140px",
      render: (item) => item.rmaCaseNo || "-",
    },
    {
      id: "ticketId",
      title: "Mã Ticket",
      width: "180px",
      render: (item) => {
        if (!item.ticketId) return "-";
        const rawId = item.ticketId.replace("Ticket #", "").trim();
        const found = ticketOptions.find(
          (t) =>
            t.value === rawId ||
            (t as any).id === Number(rawId) ||
            (t as any).ticketCode === item.ticketId ||
            t.label.includes(rawId)
        );
        return found ? ((found as any).ticketCode || found.label) : item.ticketId;
      },
    },
    {
      id: "note",
      title: "Ghi chú",
      width: "220px",
      render: (item) => {
        if (!item.note) return "-";
        const clean = item.note.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
        return clean || "-";
      },
    },
  ];

  const [dynamicDeviceTypes, setDynamicDeviceTypes] = React.useState<readonly string[]>(["Switch", "Router", "Firewall", "Server"]);
  const [dynamicTechGroups, setDynamicTechGroups] = React.useState<readonly string[]>(["Mạng & Viễn thông", "Bảo mật & ANTT", "Hạ tầng Cloud"]);
  const [dynamicStatuses, setDynamicStatuses] = React.useState<readonly string[]>(ASSET_STATUSES);

  React.useEffect(() => {
    let isMounted = true;
    const cat = catalog as any;
    if (typeof cat?.getDeviceTypeChoices === "function") {
      cat.getDeviceTypeChoices().then((items: string[]) => {
        if (isMounted && items && items.length > 0) setDynamicDeviceTypes(items);
      }).catch(() => {});
    }
    if (typeof cat?.getDeviceTechGroupChoices === "function") {
      cat.getDeviceTechGroupChoices().then((items: string[]) => {
        if (isMounted && items && items.length > 0) setDynamicTechGroups(items);
      }).catch(() => {});
    }
    if (typeof cat?.getDeviceStatusChoices === "function") {
      cat.getDeviceStatusChoices().then((items: string[]) => {
        if (isMounted && items && items.length > 0) setDynamicStatuses(items);
      }).catch(() => {});
    }
    return () => { isMounted = false; };
  }, [catalog]);


  const projectFormOptions = React.useMemo(() => {
    const opts = projects.map((p) => ({ value: String(p.id), label: `${p.code}${p.customerName ? ` (${p.customerName})` : ""}` }));
    if (draft.supportProjectId && !opts.some((o) => o.value === String(draft.supportProjectId))) {
      opts.unshift({ value: String(draft.supportProjectId), label: `Dự án #${draft.supportProjectId}` });
    }
    return [{ value: "", label: "Chọn dự án" }, ...opts];
  }, [projects, draft.supportProjectId]);

  const allDeviceTypes = Array.from(new Set([...dynamicDeviceTypes, ...uniqueTypes]));
  const typeOptions = [
    { value: "", label: "Tất cả" },
    ...allDeviceTypes.map((t) => ({ value: t, label: t })),
  ];
  const typeFormOptions = allDeviceTypes.map((t) => ({ value: t, label: t }));

  const allTechGroups = Array.from(new Set([...dynamicTechGroups, ...uniqueTechGroups]));
  const techGroupFormOptions = allTechGroups.map((g) => ({ value: g, label: g }));
  const techGroupOptions = [
    { value: "", label: "Tất cả" },
    ...allTechGroups.map((g) => ({ value: g, label: g })),
  ];

  const vendorOptions = [
    { value: "", label: "Tất cả" },
    ...uniqueVendors.map((v) => ({ value: v, label: v })),
  ];

  const statusOptions = [
    { value: "all", label: "Tất cả" },
    ...dynamicStatuses.map((s) => ({ value: s, label: STATUS_LABELS[s as AssetStatus] || s })),
  ];

  const statusFormOptions = dynamicStatuses
    .filter((s) => s !== "Replaced" || draft.status === "Replaced")
    .map((s) => ({ value: s, label: STATUS_LABELS[s as AssetStatus] || s }));

  return (
    <>
      <style>{`
        .asset-table-actions-container button {
          white-space: nowrap !important;
        }
        .required-dropdown label::after {
          content: " *";
          color: red;
        }
      `}</style>

      {/* Toast Container Portal */}
      <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />

      {/* Summary Cards Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(4, 1fr)",
          gap: isMobile ? "12px" : "16px",
          marginBottom: "0px",
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>TỔNG SỐ THIẾT BỊ</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#0078d4", marginTop: "4px" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>ĐANG HOẠT ĐỘNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#107c41", marginTop: "4px" }}>{operatingCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>ĐÃ THAY THẾ / RMA</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#0078d4", marginTop: "4px" }}>{replacedCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>NGƯNG SỬ DỤNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#a80000", marginTop: "4px" }}>{retiredCount}</div>
        </div>
      </div>

      {/* Main Content Card Container */}
      <div
        style={{
          background: "#ffffff",
          padding: isMobile ? "14px" : "20px",
          borderRadius: "8px",
          border: "1px solid #e1dfdd",
          boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)",
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        {/* Header Action Bar */}
        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: isMobile ? "stretch" : "center",
            gap: "12px",
            marginBottom: "20px",
            borderBottom: "1px solid #edebe9",
            paddingBottom: "16px",
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "#323130" }}>Danh sách Thiết bị & Tài sản kỹ thuật</h3>
          </div>
          {hasManageRole && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <ActionButton
                variant="ghost"
                iconName="ExcelDocument"
                label="Import Excel"
                onClick={() => setIsImportModalOpen(true)}
              />
              <ActionButton
                variant="full"
                iconName="Add"
                label="Thêm thiết bị mới"
                onClick={() => {
                  setDraft(EMPTY_DRAFT);
                  setEditingId(undefined);
                  setFormError(undefined);
                  setIsModalOpen(true);
                }}
              />
            </div>
          )}
        </div>

        {/* Modal Import Excel Thiết bị */}
        <ExcelImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          entityType="assets"
          existingKeys={existingAssetKeys}
          referencedKeys={existingProjectKeys}
          customerKeys={existingCustomerKeys}
          onImportConfirm={handleImportAssets}
          dynamicOptions={{
            assetType: allDeviceTypes,
            vendorName: vendorFormOptions.map(o => o.value),
            techGroup: allTechGroups,
            status: dynamicStatuses
          }}
        />

        {/* Filter toolbar */}
        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            flexWrap: "wrap",
            gap: "8px",
            marginBottom: "16px",
            width: "100%",
            boxSizing: "border-box",
            alignItems: isMobile ? "stretch" : "flex-end",
            overflow: "visible",
            position: "relative",
            zIndex: 999,
          }}
        >
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 150px", minWidth: isMobile ? "100%" : "150px" }}>
            <SearchBox
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Mã/Tên thiết bị, S/N, P/N, Vị trí, Hãng, Mã/Tên dự án"
            />
          </div>
          {projects.length > 0 && (
            <div style={{ flex: isMobile ? "1 1 100%" : "0 0 140px", minWidth: isMobile ? "100%" : "140px" }}>
              <DropdownField2
                label="Dự án"
                searchable
                value={selectedProject}
                options={projectOptions}
                onChange={setSelectedProject}
              />
            </div>
          )}
          {uniqueTypes.length > 0 && (
            <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
              <DropdownField2
                label="Loại"
                searchable
                value={selectedType}
                options={typeOptions}
                onChange={setSelectedType}
              />
            </div>
          )}
          {uniqueTechGroups.length > 0 && (
            <div style={{ flex: isMobile ? "1 1 100%" : "0 0 130px", minWidth: isMobile ? "100%" : "130px" }}>
              <DropdownField2
                label="Nhóm công nghệ"
                searchable
                value={selectedTechGroup}
                options={techGroupOptions}
                onChange={setSelectedTechGroup}
              />
            </div>
          )}
          {uniqueVendors.length > 0 && (
            <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
              <DropdownField2
                label="Hãng"
                searchable
                value={selectedVendor}
                options={vendorOptions}
                onChange={setSelectedVendor}
              />
            </div>
          )}
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
            <DropdownField2
              label="Trạng thái"
              searchable
              value={selectedStatus}
              options={statusOptions}
              onChange={setSelectedStatus}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 125px", minWidth: isMobile ? "100%" : "125px" }}>
            <DateField
              label="Từ ngày"
              value={startDate}
              onChange={setStartDate}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 125px", minWidth: isMobile ? "100%" : "125px" }}>
            <DateField
              label="Đến ngày"
              value={endDate}
              onChange={setEndDate}
            />
          </div>
        </div>

        {/* Active Filter Tags Bar */}
        {(!!searchTerm.trim() || !!selectedProject || !!selectedType || !!selectedTechGroup || !!selectedVendor || selectedStatus !== "all" || !!startDate || !!endDate) && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              marginBottom: "16px",
              padding: "8px 12px",
              backgroundColor: "#faf9f8",
              borderRadius: "8px",
              border: "1px solid #f3f2f1",
              fontSize: "13px",
            }}
          >
            <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc theo:</span>

            {searchTerm.trim() && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Từ khóa: <strong>"{searchTerm}"</strong>
                <button onClick={() => setSearchTerm("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ khóa">✕</button>
              </span>
            )}

            {selectedType && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Loại: <strong>{selectedType}</strong>
                <button onClick={() => setSelectedType("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa loại">✕</button>
              </span>
            )}

            {selectedTechGroup && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Công nghệ: <strong>{selectedTechGroup}</strong>
                <button onClick={() => setSelectedTechGroup("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa nhóm công nghệ">✕</button>
              </span>
            )}

            {selectedVendor && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Hãng: <strong>{selectedVendor}</strong>
                <button onClick={() => setSelectedVendor("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa hãng">✕</button>
              </span>
            )}

            {selectedStatus !== "all" && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Trạng thái: <strong>{STATUS_LABELS[selectedStatus as AssetStatus] || selectedStatus}</strong>
                <button onClick={() => setSelectedStatus("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa trạng thái">✕</button>
              </span>
            )}

            {startDate && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Từ ngày: <strong>{startDate}</strong>
                <button onClick={() => setStartDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ ngày">✕</button>
              </span>
            )}

            {endDate && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Đến ngày: <strong>{endDate}</strong>
                <button onClick={() => setEndDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa đến ngày">✕</button>
              </span>
            )}

            <button
              onClick={() => {
                setSearchTerm("");
                setSelectedType("");
                setSelectedTechGroup("");
                setSelectedVendor("");
                setSelectedStatus("all");
                setStartDate("");
                setEndDate("");
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "4px 12px",
                borderRadius: "16px",
                border: "1px solid #fde7e9",
                backgroundColor: "#fdf2f2",
                color: "#d13438",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                marginLeft: "auto",
              }}
            >
              Xóa tất cả
            </button>
          </div>
        )}

        {/* Quick Master Data Result Banner */}
        {exactSnLookupAsset && (
          <div
            style={{
              marginBottom: "16px",
              padding: "12px 16px",
              backgroundColor: "#eff6fc",
              border: "1px solid #0078d4",
              borderRadius: "6px",
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              justifyContent: "space-between",
              alignItems: isMobile ? "flex-start" : "center",
              gap: "12px",
              width: "100%",
              maxWidth: "100%",
              boxSizing: "border-box",
            }}
          >
            <div>
              <div style={{ fontSize: "12px", color: "#0078d4", fontWeight: 700, textTransform: "uppercase" }}>
                KẾT QUẢ TRA CỨU MASTER DATA THEO SERIAL NUMBER
              </div>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "#323130", marginTop: "2px" }}>
                S/N: <span style={{ fontWeight: 600, color: "#0078d4" }}>{exactSnLookupAsset.serialNumber}</span> - {exactSnLookupAsset.assetName || exactSnLookupAsset.assetCode} - {exactSnLookupAsset.vendorName || "Không rõ hãng"}
              </div>
              <div style={{ fontSize: "13px", color: "#605e5c", marginTop: "4px" }}>
                Mã hợp đồng: <strong>{projectMap.get(exactSnLookupAsset.supportProjectId) || exactSnLookupAsset.supportProjectId}</strong> | Vị trí: <strong>{exactSnLookupAsset.installationLocation || "Chưa cập nhật"}</strong> | Bảo hành: <strong>{formatDateDisplay(exactSnLookupAsset.warrantyEndAt)}</strong>
              </div>
            </div>
            <ActionButton
              variant="full"
              iconName="Sync"
              label="Đổi SN"
              onClick={() => openRmaModal(exactSnLookupAsset)}
            />
          </div>
        )}

        {/* DataTable */}
        <DataTable
          items={assetPagination.paginatedItems}
          columns={columns}
          loading={vm.isLoading}
          emptyTitle="Không tìm thấy thiết bị nào"
          emptyDescription="Chưa có thiết bị nào phù hợp với bộ lọc hoặc từ khóa tìm kiếm của bạn."
        />

        <PaginationControls
          currentPage={assetPagination.currentPage}
          totalPages={assetPagination.totalPages}
          pageSize={assetPagination.pageSize}
          totalItems={filteredAssets.length}
          pageSizeOptions={[10, 20, 50, 100]}
          onPageChange={assetPagination.setCurrentPage}
          onPageSizeChange={assetPagination.setPageSize}
          unit="thiết bị"
        />
      </div>

      {/* Lịch sử Thay thế Serial Number (RMA History Table) */}
      {rmaHistory.length > 0 && (
        <div
          style={{
            background: "#ffffff",
            padding: isMobile ? "14px" : "20px",
            borderRadius: "8px",
            border: "1px solid #e1dfdd",
            boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)",
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
            marginTop: "16px",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              justifyContent: "space-between",
              alignItems: isMobile ? "flex-start" : "center",
              marginBottom: "16px",
              gap: "8px",
            }}
          >
            <div>
              <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#323130" }}>
                Lịch sử Thay thế Serial Number / RMA ({filteredRmaHistory.length} / {rmaHistory.length})
              </h4>
              <span style={{ fontSize: "12px", color: "#605e5c" }}>
                Nhật ký ghi nhận lịch sử đổi Serial Number và liên kết Ticket hỗ trợ
              </span>
            </div>
          </div>

          {/* RMA Filter Toolbar */}
          <div
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "16px",
              alignItems: isMobile ? "stretch" : "flex-end",
              width: "100%",
              maxWidth: "100%",
              boxSizing: "border-box",
            }}
          >
            <div style={{ flex: isMobile ? "1 1 100%" : "1 1 280px", minWidth: isMobile ? "100%" : "260px" }}>
              <SearchBox
                value={rmaSearchTerm}
                onChange={setRmaSearchTerm}
                placeholder="Mã thiết bị, Serial cũ, Serial mới, mã RMA hoặc Ticket"
              />
            </div>
            <div style={{ flex: isMobile ? "1 1 100%" : "0 1 160px", minWidth: isMobile ? "100%" : "140px" }}>
              <DateField
                label="Từ ngày"
                value={rmaStartDate}
                onChange={setRmaStartDate}
              />
            </div>
            <div style={{ flex: isMobile ? "1 1 100%" : "0 1 160px", minWidth: isMobile ? "100%" : "140px" }}>
              <DateField
                label="Đến ngày"
                value={rmaEndDate}
                onChange={setRmaEndDate}
              />
            </div>
          </div>

          {/* RMA Active Filter Tags */}
          {(!!rmaSearchTerm.trim() || !!rmaStartDate || !!rmaEndDate) && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
                marginBottom: "16px",
                padding: "8px 12px",
                backgroundColor: "#faf9f8",
                borderRadius: "8px",
                border: "1px solid #f3f2f1",
                fontSize: "13px",
              }}
            >
              <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc RMA theo:</span>

              {rmaSearchTerm.trim() && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                  Từ khóa: <strong>"{rmaSearchTerm}"</strong>
                  <button onClick={() => setRmaSearchTerm("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ khóa">✕</button>
                </span>
              )}

              {rmaStartDate && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                  Từ ngày: <strong>{rmaStartDate}</strong>
                  <button onClick={() => setRmaStartDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ ngày">✕</button>
                </span>
              )}

              {rmaEndDate && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                  Đến ngày: <strong>{rmaEndDate}</strong>
                  <button onClick={() => setRmaEndDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa đến ngày">✕</button>
                </span>
              )}

              <button
                onClick={() => {
                  setRmaSearchTerm("");
                  setRmaStartDate("");
                  setRmaEndDate("");
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "4px 12px",
                  borderRadius: "16px",
                  border: "1px solid #fde7e9",
                  backgroundColor: "#fdf2f2",
                  color: "#d13438",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  marginLeft: "auto",
                }}
              >
                Xóa tất cả
              </button>
            </div>
          )}

          <DataTable
            items={rmaPagination.paginatedItems}
            columns={rmaColumns}
            emptyTitle="Không tìm thấy lịch sử RMA"
            emptyDescription="Chưa có lượt đổi Serial Number nào phù hợp với điều kiện tìm kiếm."
          />

          <PaginationControls
            currentPage={rmaPagination.currentPage}
            totalPages={rmaPagination.totalPages}
            pageSize={rmaPagination.pageSize}
            totalItems={filteredRmaHistory.length}
            pageSizeOptions={[10, 20, 50]}
            onPageChange={rmaPagination.setCurrentPage}
            onPageSizeChange={rmaPagination.setPageSize}
            unit="lượt thay thế"
          />
        </div>
      )}

      {/* Modal Dialog Popup cho Thêm / Sửa thiết bị */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingId ? "Cập nhật thông tin thiết bị" : "Thêm thiết bị mới"}
        size={isMobile ? "fullscreen" : isTablet ? "medium" : "large"}
        headerIcon={editingId ? "Edit" : "Add"}
        closeOnOverlayClick={false}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
            <ActionButton
              variant="full"
              iconName="Save"
              label={vm.isSaving ? "Đang lưu..." : editingId ? "Cập nhật" : "Tạo thiết bị"}
              disabled={vm.isSaving}
              buttonType="submit"
              onClick={() => {
                const form = document.getElementById("asset-catalog-modal-form") as HTMLFormElement;
                if (form) form.requestSubmit();
              }}
            />
          </div>
        }
      >
        {(formError || vm.error) && (
          <div style={{ marginBottom: "16px" }}>
            <InlineAlert type="error" message={formError || vm.error} />
          </div>
        )}

        <form id="asset-catalog-modal-form" onSubmit={(event) => { void submit(event); }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(3, 1fr)",
              gap: "16px",
              marginBottom: "16px",
            }}
          >
            <CustomTextField
              label="Mã Thiết bị"
              required
              value={draft.assetCode}
              placeholder="VD: ASSET-2026-001"
              onChange={(val) => setDraft((curr) => ({ ...curr, assetCode: val }))}
            />
            <CustomTextField
              label="Tên Thiết bị"
              required
              value={draft.assetName}
              placeholder="VD: Switch Cisco Catalyst 9300"
              onChange={(val) => setDraft((curr) => ({ ...curr, assetName: val }))}
            />
            <DropdownField2
              label="Dự án"
              className="required-dropdown"
              searchable
              value={String(draft.supportProjectId)}
              options={projectFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, supportProjectId: val ? Number(val) : "" }))}
            />
            <DropdownField2
              label="Loại"
              className="required-dropdown"
              searchable
              value={draft.assetType}
              options={typeFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, assetType: val }))}
            />
            <DropdownField2
              label="Nhóm công nghệ"
              searchable
              value={draft.techGroup}
              options={techGroupFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, techGroup: val }))}
            />
            <DropdownField2
              label="Hãng"
              className="required-dropdown"
              searchable
              value={draft.vendorName}
              options={vendorFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, vendorName: val }))}
            />
            <CustomTextField
              label="Part Number"
              required
              value={draft.partNumber}
              placeholder="VD: C9300-48U-A"
              onChange={(val) => setDraft((curr) => ({ ...curr, partNumber: val }))}
            />
            <CustomTextField
              label="Serial Number"
              required
              value={draft.serialNumber}
              placeholder="VD: FOC2438L0AA"
              onChange={(val) => setDraft((curr) => ({ ...curr, serialNumber: val }))}
            />
            <CustomTextField
              label="Vị trí thiết bị"
              value={draft.installationLocation}
              placeholder="VD: Đột đài Hà Nội - RACK 02"
              onChange={(val) => setDraft((curr) => ({ ...curr, installationLocation: val }))}
            />
            <DateField
              label="Ngày bắt đầu bảo hành"
              value={draft.warrantyStartAt}
              minDate={editingId ? undefined : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())}
              onChange={(val) => setDraft((curr) => ({ ...curr, warrantyStartAt: val }))}
            />
            <DateField
              label="Ngày hết hạn bảo hành"
              value={draft.warrantyEndAt}
              minDate={
                parseDateFilter(draft.warrantyStartAt) 
                  ? new Date(parseDateFilter(draft.warrantyStartAt)!.getTime() + 86400000) 
                  : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())
              }
              onChange={(val) => setDraft((curr) => ({ ...curr, warrantyEndAt: val }))}
            />
            <DropdownField2
              label="Trạng thái"
              className="required-dropdown"
              value={draft.status}
              options={statusFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, status: val as AssetStatus }))}
            />
          </div>
        </form>
      </Modal>

      {/* Modal: Đổi Serial Number (RMA Replacement) */}
      <Modal
        isOpen={isRmaModalOpen}
        onClose={() => setIsRmaModalOpen(false)}
        title="Thay thế Serial Number / RMA"
        size={isMobile ? "fullscreen" : "medium"}
        headerIcon="Refresh"
        closeOnOverlayClick={false}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
            <ActionButton
              variant="full"
              iconName="Save"
              label={rmaSaving ? "Đang lưu..." : "Xác nhận đổi S/N"}
              disabled={rmaSaving}
              buttonType="submit"
              onClick={() => {
                const form = document.getElementById("asset-rma-modal-form") as HTMLFormElement;
                if (form) form.requestSubmit();
              }}
            />
          </div>
        }
      >
        {rmaError && (
          <div style={{ marginBottom: "16px" }}>
            <InlineAlert type="error" message={rmaError} />
          </div>
        )}

        {rmaTargetAsset && (
          <form id="asset-rma-modal-form" onSubmit={(e) => { void handleRmaSubmit(e); }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ background: "#f3f2f1", padding: "12px", borderRadius: "4px" }}>
                <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>THÔNG TIN THIẾT BỊ CŨ (OldDeviceId)</div>
                <div style={{ fontWeight: 600, fontSize: "14px", marginTop: "2px" }}>{rmaTargetAsset.assetCode} - {rmaTargetAsset.assetName || "Thiết bị"}</div>
                <div style={{ fontSize: "13px", color: "#a80000", marginTop: "4px" }}>
                  Serial Number cũ: <strong>{rmaTargetAsset.serialNumber || "(Chưa có)"}</strong>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: "12px" }}>
                <CustomTextField
                  label="Serial Number mới (NewSerial)"
                  required
                  value={newSerial}
                  placeholder="Nhập S/N thiết bị thay thế mới..."
                  onChange={setNewSerial}
                />
                <DateField
                  label="Ngày thay thế"
                  required
                  value={replacementAt}
                  onChange={setReplacementAt}
                />
                <CustomTextField
                  label="Mã hồ sơ RMA (RmaCaseNo)"
                  required
                  value={rmaCaseNo}
                  placeholder="VD: RMA-2026-089"
                  onChange={setRmaCaseNo}
                />
                <div style={{ position: "relative" }}>
                  <DropdownField2
                    label="Mã Ticket liên quan (TicketId)"
                    required
                    searchable
                    value={ticketId}
                    options={ticketOptions}
                    placeholder="Chọn hoặc tìm mã Ticket..."
                    onChange={(val) => setTicketId(val)}
                  />
                </div>
              </div>

              <Textarea
                label="Ghi chú chi tiết (Note)"
                value={note}
                placeholder="VD: Thay thế do chập hỏng nguồn chính đài Hà Nội, bảo hành đổi mới từ hãng..."
                onChange={setNote}
                rows={3}
              />
            </div>
          </form>
        )}
      </Modal>
    </>
  );
};
