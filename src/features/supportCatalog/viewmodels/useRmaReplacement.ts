import * as React from "react";
import { type IAsset } from "../models/IAsset";
import type { IAssetDraft } from "../models/ISupportCatalogManagement";

export interface IRmaReplacementRecord {
  id: number;
  oldDeviceId: number;
  assetCode: string;
  oldSerialNumber: string;
  newSerial: string;
  replacementAt: string;
  rmaCaseNo?: string;
  ticketId?: string;
  note?: string;
  owner?: string;
  rmaCreatedAt?: string;
  receivedAt?: string;
  defectReceivedAt?: string;
  defectReturnedAt?: string;
}

export const useRmaReplacement = (
  catalog: any,
  vm: any,
  addToast: (type: any, title: string, message: string) => void,
  replaceSerial: (draft: IAssetDraft, id: number) => Promise<IAsset>,
) => {
  const [isRmaModalOpen, setIsRmaModalOpen] = React.useState<boolean>(false);
  const [rmaTargetAsset, setRmaTargetAsset] = React.useState<IAsset | null>(null);
  const [newSerial, setNewSerial] = React.useState("");
  const [replacementAt, setReplacementAt] = React.useState(new Date().toISOString().slice(0, 10));
  const [rmaCaseNo, setRmaCaseNo] = React.useState("");
  const [ticketId, setTicketId] = React.useState("");
  const [note, setNote] = React.useState("");
  const [owner, setOwner] = React.useState("");
  const [rmaCreatedAt, setRmaCreatedAt] = React.useState(new Date().toISOString().slice(0, 10));
  const [receivedAt, setReceivedAt] = React.useState("");
  const [defectReceivedAt, setDefectReceivedAt] = React.useState("");
  const [defectReturnedAt, setDefectReturnedAt] = React.useState("");
  const [rmaError, setRmaError] = React.useState<string>();
  const [rmaSaving, setRmaSaving] = React.useState(false);
  const [rmaHistory, setRmaHistory] = React.useState<IRmaReplacementRecord[]>([]);
  const [ticketOptions, setTicketOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [employeeOptions, setEmployeeOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [ticketSearchInput, setTicketSearchInput] = React.useState("");
  const [isTicketDropdownOpen, setIsTicketDropdownOpen] = React.useState(false);

  React.useEffect(() => {
    let isMounted = true;
    if (typeof catalog?.listDeviceReplacements === "function") {
      catalog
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
                replacementAt: item.replacementAt,
                rmaCaseNo: item.rmaCaseNo,
                ticketId: item.ticketId,
                note: item.note,
                owner: item.owner,
                rmaCreatedAt: item.rmaCreatedAt,
                receivedAt: item.receivedAt,
                defectReceivedAt: item.defectReceivedAt,
                defectReturnedAt: item.defectReturnedAt,
              }))
            );
          }
        })
        .catch(() => {});
    }
    return () => { isMounted = false; };
  }, [catalog]);

  const filteredTicketSuggestions = React.useMemo(() => {
    if (!ticketSearchInput.trim()) return ticketOptions;
    const term = ticketSearchInput.toLowerCase().trim();
    return ticketOptions.filter(
      (opt) => opt.label.toLowerCase().includes(term) || opt.value.toLowerCase().includes(term)
    );
  }, [ticketOptions, ticketSearchInput]);

  const openRmaModal = (asset: IAsset): void => {
    setRmaTargetAsset(asset);
    setNewSerial("");
    setReplacementAt(new Date().toISOString().slice(0, 10));
    setRmaCaseNo("");
    setTicketId("");
    setTicketSearchInput("");
    setIsTicketDropdownOpen(false);
    setNote("");
    setOwner("");
    setRmaCreatedAt(new Date().toISOString().slice(0, 10));
    setReceivedAt("");
    setDefectReceivedAt("");
    setDefectReturnedAt("");
    setRmaError(undefined);
    if (typeof catalog?.getTicketOptions === "function") {
      catalog.getTicketOptions().then((opts: any[]) => {
        if (Array.isArray(opts)) {
          setTicketOptions([{ value: "", label: "-- Không chọn / Không có Ticket --" }, ...opts]);
        }
      }).catch(() => {});
    }
    if (typeof catalog?.getEmployeeOptions === "function") {
      catalog.getEmployeeOptions().then((opts: any[]) => {
        if (Array.isArray(opts)) {
          setEmployeeOptions([{ value: "", label: "-- Không chọn người giữ --" }, ...opts]);
        }
      }).catch(() => {});
    }
    setIsRmaModalOpen(true);
  };

  const handleRmaSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!rmaTargetAsset) return;
    const cleanNewSerial = newSerial.trim().toUpperCase();
    
    if (!cleanNewSerial) { setRmaError("Vui lòng nhập Số Serial mới."); return; }
    if (!/^[A-Z0-9_-]{3,50}$/i.test(cleanNewSerial)) {
      setRmaError("Số Serial mới chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 50 ký tự).");
      return;
    }
    if (rmaTargetAsset.serialNumber && cleanNewSerial === rmaTargetAsset.serialNumber.trim().toUpperCase()) {
      setRmaError("Số Serial mới không được trùng với Serial cũ hiện tại.");
      return;
    }
    
    const duplicateAsset = vm.records.find((a: any) => a.id !== rmaTargetAsset.id && a.serialNumber && a.serialNumber.trim().toUpperCase() === cleanNewSerial);
    if (duplicateAsset) {
      setRmaError(`Số Serial "${cleanNewSerial}" đã tồn tại cho thiết bị "${duplicateAsset.assetCode}" trên hệ thống!`);
      return;
    }

    if (!replacementAt.trim()) { setRmaError("Vui lòng chọn Ngày thay thế."); return; }
    const replaceDate = new Date(replacementAt);
    if (isNaN(replaceDate.getTime()) || replaceDate.getTime() > Date.now() + 86400000) {
      setRmaError("Ngày thay thế không hợp lệ hoặc là ngày tương lai.");
      return;
    }
    if (!rmaCaseNo.trim()) { setRmaError("Vui lòng nhập Mã hồ sơ RMA."); return; }
    if (!ticketId.trim()) { setRmaError("Vui lòng chọn Mã Ticket liên quan."); return; }
    
    setRmaError(undefined);
    setRmaSaving(true);
    
    try {
      const updated = await replaceSerial(
        { ...rmaTargetAsset, serialNumber: newSerial.trim(), status: "Replaced" },
        rmaTargetAsset.id
      );
      if (updated) {
        if (typeof catalog?.saveDeviceReplacement === "function") {
          await catalog.saveDeviceReplacement({
            oldDeviceId: rmaTargetAsset.id,
            oldSerialNumber: rmaTargetAsset.serialNumber,
            newSerial: newSerial.trim(),
            replacementAt: replaceDate.toISOString(),
            rmaCaseNo: rmaCaseNo.trim(),
            ticketId: ticketId.trim(),
            note: note.trim(),
            owner: owner.trim(),
            rmaCreatedAt: rmaCreatedAt || undefined,
            receivedAt: receivedAt || undefined,
            defectReceivedAt: defectReceivedAt || undefined,
            defectReturnedAt: defectReturnedAt || undefined,
          });
          const history = await catalog.listDeviceReplacements();
          if (Array.isArray(history)) {
            setRmaHistory(history);
          }
        }
        setIsRmaModalOpen(false);
        addToast("success", "RMA thành công", `Đã thay thế Serial cho thiết bị ${rmaTargetAsset.assetCode}.`);
      }
    } catch (err: any) {
      setRmaError(err.message || String(err));
    } finally {
      setRmaSaving(false);
    }
  };

  return {
    isRmaModalOpen, setIsRmaModalOpen,
    rmaTargetAsset, newSerial, setNewSerial,
    replacementAt, setReplacementAt, rmaCaseNo, setRmaCaseNo,
    ticketId, setTicketId, note, setNote,
    owner, setOwner, rmaCreatedAt, setRmaCreatedAt,
    receivedAt, setReceivedAt, defectReceivedAt, setDefectReceivedAt,
    defectReturnedAt, setDefectReturnedAt,
    rmaError, rmaSaving, rmaHistory,
    ticketOptions, employeeOptions, ticketSearchInput, setTicketSearchInput,
    isTicketDropdownOpen, setIsTicketDropdownOpen,
    filteredTicketSuggestions, openRmaModal, handleRmaSubmit
  };
};

