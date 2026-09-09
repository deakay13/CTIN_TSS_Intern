import * as React from "react";

import type { IVendorCommunicationProfile } from "../contracts/TicketCommunicationContracts";
import type { IVendorCommunicationProfileUiService } from "../contracts/TicketCommunicationUiRuntime";

export const useVendorCommunicationProfileVM = (
  service: IVendorCommunicationProfileUiService,
  actorEmail: string,
  ticketScope: Parameters<IVendorCommunicationProfileUiService["save"]>[0]["ticketScope"],
) => {
  const [saving, setSaving] = React.useState(false);
  const [loadingMailboxes, setLoadingMailboxes] = React.useState(true);
  const [approvedMailboxes, setApprovedMailboxes] = React.useState<Awaited<ReturnType<IVendorCommunicationProfileUiService["listApprovedMailboxes"]>>>([]);
  const [error, setError] = React.useState<string>();
  const [readiness, setReadiness] = React.useState<{ readonly ready: boolean; readonly reasons: readonly string[] }>();
  const loadMailboxes = React.useCallback(async () => {
    setLoadingMailboxes(true);
    setError(undefined);
    try { setApprovedMailboxes(await service.listApprovedMailboxes({ actorEmail, ticketScope })); }
    catch (caught) { setApprovedMailboxes([]); setError(caught instanceof Error ? caught.message : "Không thể tải danh sách mailbox đã duyệt."); }
    finally { setLoadingMailboxes(false); }
  }, [actorEmail, service, ticketScope]);
  React.useEffect(() => { void loadMailboxes(); }, [loadMailboxes]);
  const save = React.useCallback(async (profile: Omit<IVendorCommunicationProfile, "id" | "version"> & { readonly id?: number; readonly expectedVersion?: string }) => {
    setSaving(true);
    setError(undefined);
    try {
      const result = await service.save({ actorEmail, ticketScope, profile });
      setReadiness(result.readiness);
      return result;
    }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Không thể lưu cấu hình email hãng."); throw caught; }
    finally { setSaving(false); }
  }, [actorEmail, service, ticketScope]);
  return { saving, loadingMailboxes, approvedMailboxes, readiness, error, loadMailboxes, save };
};
