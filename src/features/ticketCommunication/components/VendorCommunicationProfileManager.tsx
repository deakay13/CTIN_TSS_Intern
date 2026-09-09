import * as React from "react";
import { DefaultButton, MessageBar, MessageBarType, Spinner, SpinnerSize } from "@fluentui/react";

import type {
  ITicketCommunicationTicketSnapshot,
  IVendorCommunicationProfile,
} from "../contracts/TicketCommunicationContracts";
import type { IVendorCommunicationProfileUiService } from "../contracts/TicketCommunicationUiRuntime";
import { useVendorCommunicationProfileVM } from "../viewmodels/useVendorCommunicationProfileVM";
import { VendorCommunicationProfileDrawer } from "./VendorCommunicationProfileDrawer";
import styles from "../styles/TicketCommunication.module.scss";

export interface IVendorCommunicationProfileManagerProps {
  readonly service: IVendorCommunicationProfileUiService;
  readonly actorEmail: string;
  readonly ticketScope: ITicketCommunicationTicketSnapshot;
  readonly profiles: readonly IVendorCommunicationProfile[];
  readonly selectedProfileId?: number;
  readonly onReloadOverview: () => Promise<void>;
  readonly onProfileSaved?: (profileId: number) => void;
  readonly disabled?: boolean;
}

export const VendorCommunicationProfileManager: React.FC<IVendorCommunicationProfileManagerProps> = ({
  service,
  actorEmail,
  ticketScope,
  profiles,
  selectedProfileId,
  onReloadOverview,
  onProfileSaved,
  disabled = false,
}) => {
  const profileVM = useVendorCommunicationProfileVM(service, actorEmail, ticketScope);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingProfile, setEditingProfile] = React.useState<IVendorCommunicationProfile | undefined>(undefined);

  const selectedProfile = React.useMemo(
    () => profiles.find((item) => item.id === selectedProfileId),
    [profiles, selectedProfileId],
  );

  const handleOpenCreate = React.useCallback(() => {
    setEditingProfile(undefined);
    setDrawerOpen(true);
  }, []);

  const handleOpenEdit = React.useCallback(() => {
    if (!selectedProfile) return;
    setEditingProfile(selectedProfile);
    setDrawerOpen(true);
  }, [selectedProfile]);

  const handleDismiss = React.useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const handleSave = React.useCallback(
    async (
      profileInput: Omit<IVendorCommunicationProfile, "id" | "version"> & {
        readonly id?: number;
        readonly expectedVersion?: string;
      },
    ) => {
      const result = await profileVM.save(profileInput);
      setDrawerOpen(false);
      await onReloadOverview();
      if (result?.profile?.id && onProfileSaved) {
        onProfileSaved(result.profile.id);
      }
    },
    [onProfileSaved, onReloadOverview, profileVM],
  );

  const isActionDisabled = disabled || profileVM.loadingMailboxes || profileVM.saving;

  return (
    <div className={styles.profileManagerBar} data-testid="vendor-profile-manager">
      {profileVM.loadingMailboxes && (
        <Spinner size={SpinnerSize.small} label="Đang tải danh sách mailbox đã duyệt..." />
      )}

      <div className={styles.profileActions}>
        <DefaultButton
          iconProps={{ iconName: "Add" }}
          text="Thêm cấu hình"
          onClick={handleOpenCreate}
          disabled={isActionDisabled}
          className={styles.profileActionButton}
        />
        <DefaultButton
          iconProps={{ iconName: "Edit" }}
          text="Sửa cấu hình"
          onClick={handleOpenEdit}
          disabled={isActionDisabled || !selectedProfile}
          className={styles.profileActionButton}
        />
      </div>

      {!profileVM.loadingMailboxes && profileVM.approvedMailboxes.length === 0 && (
        <MessageBar messageBarType={MessageBarType.warning}>
          Chưa có mailbox nào được phê duyệt cho cấu hình email hãng.
        </MessageBar>
      )}

      {profileVM.readiness && !profileVM.readiness.ready && profileVM.readiness.reasons.length > 0 && (
        <MessageBar messageBarType={MessageBarType.warning}>
          Cấu hình vừa lưu chưa sẵn sàng kích hoạt: {profileVM.readiness.reasons.join("; ")}
        </MessageBar>
      )}

      {profileVM.error && (
        <MessageBar messageBarType={MessageBarType.error}>
          {profileVM.error}
        </MessageBar>
      )}

      <VendorCommunicationProfileDrawer
        open={drawerOpen}
        profile={editingProfile}
        approvedMailboxes={profileVM.approvedMailboxes}
        saving={profileVM.saving}
        error={profileVM.error}
        readiness={profileVM.readiness}
        onDismiss={handleDismiss}
        onSave={handleSave}
      />
    </div>
  );
};
