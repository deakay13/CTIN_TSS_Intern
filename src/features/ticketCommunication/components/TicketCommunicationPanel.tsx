import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  Icon,
  MessageBar,
  MessageBarType,
  Pivot,
  PivotItem,
  Spinner,
} from "@fluentui/react";

import type { ITicketCommunicationUiRuntime } from "../contracts/TicketCommunicationUiRuntime";
import { formatSupportDataAccessMessage } from "@features/supportCore";
import { useTicketCommunicationVM } from "../viewmodels/useTicketCommunicationVM";
import { CommunicationComposeForm, type ICommunicationComposeDraft } from "./CommunicationComposeForm";
import { CommunicationThreadList } from "./CommunicationThreadList";
import { CommunicationThreadView } from "./CommunicationThreadView";
import { VendorCommunicationProfileManager } from "./VendorCommunicationProfileManager";
import styles from "../styles/TicketCommunication.module.scss";

export interface ITicketCommunicationPanelProps {
  readonly ticketId: number;
  readonly requesterEmail?: string;
  readonly runtime: ITicketCommunicationUiRuntime;
}

export const TicketCommunicationPanel: React.FC<ITicketCommunicationPanelProps> = ({ ticketId, requesterEmail, runtime }) => {
  const vm = useTicketCommunicationVM(ticketId, runtime);
  const [profileId, setProfileId] = React.useState<number>();
  const [drafts, setDrafts] = React.useState<Record<string, ICommunicationComposeDraft>>({});

  if (vm.state === "loading") return <section className={styles.surface}><Spinner label="Đang tải trao đổi email..." /></section>;
  if (vm.state === "forbidden") return <section className={styles.surface}><MessageBar messageBarType={MessageBarType.blocked}>{formatSupportDataAccessMessage("Phiếu hỗ trợ kỹ thuật")}</MessageBar></section>;
  if (vm.state === "unavailable") return <section className={styles.surface}><MessageBar messageBarType={MessageBarType.info}>{vm.error || "Chức năng trao đổi email chưa được cấu hình."}</MessageBar></section>;
  if (vm.state === "error") return <section className={styles.surface}><MessageBar messageBarType={MessageBarType.error} actions={<DefaultButton text="Thử lại" onClick={() => void vm.reload()} />}>{vm.error || "Không thể tải trao đổi email."}</MessageBar></section>;

  const profile = vm.selectedThread?.audience === "Vendor"
    ? vm.profiles.find((item) => item.id === vm.selectedThread?.mailboxProfileId)
    : undefined;
  const canSend = vm.selectedThread?.audience === "Customer" ? vm.permissions.canSendCustomer : vm.permissions.canSendVendor;

  return (
    <section className={styles.surface} aria-label="Trao đổi email">
      <div className={styles.header}>
        <div><h3><Icon iconName="Mail" aria-hidden="true" /> Trao đổi email</h3><p>Email Khách hàng và Hãng được tách thành các luồng riêng.</p></div>
      </div>
      <Pivot selectedKey={vm.audience} onLinkClick={(item) => vm.switchAudience(item?.props.itemKey === "Vendor" ? "Vendor" : "Customer")}>
        <PivotItem headerText="Khách hàng" itemKey="Customer" />
        <PivotItem headerText="Hãng" itemKey="Vendor" />
      </Pivot>

      {vm.audience === "Customer" && !vm.customerThread && (
        <div className={styles.emptyState}>
          <p>Chưa có luồng trao đổi với khách hàng.</p>
          {vm.permissions.canOpenCustomer && <DefaultButton iconProps={{ iconName: "Add" }} text="Mở luồng Khách hàng" onClick={() => void vm.openCustomer()} disabled={vm.sending} />}
        </div>
      )}

      {vm.audience === "Vendor" && (
        <>
          <div className={styles.vendorOpenBar}>
            <Dropdown
              label="Cấu hình email hãng"
              placeholder="Chọn cấu hình đã duyệt"
              selectedKey={profileId}
              options={vm.profiles.map((item) => ({ key: item.id, text: `${item.profileName} · ${item.senderMailbox}` }))}
              onChange={(_, option) => setProfileId(option ? Number(option.key) : undefined)}
              disabled={!vm.permissions.canOpenVendor || vm.sending}
            />
            {vm.permissions.canOpenVendor && <DefaultButton iconProps={{ iconName: "Add" }} text="Mở luồng Hãng" onClick={() => profileId && void vm.openVendor(profileId)} disabled={!profileId || vm.sending} />}
          </div>
          {vm.permissions.canConfigureProfile && runtime.profileService && vm.ticketScope && (
            <VendorCommunicationProfileManager
              service={runtime.profileService}
              actorEmail={runtime.actorEmail}
              ticketScope={vm.ticketScope}
              profiles={vm.profiles}
              selectedProfileId={profileId ?? (vm.selectedThread?.audience === "Vendor" ? vm.selectedThread.mailboxProfileId : undefined)}
              onProfileSaved={(newId) => setProfileId(newId)}
              onReloadOverview={vm.reload}
              disabled={vm.sending}
            />
          )}
        </>
      )}

      <div className={styles.workspace}>
        {vm.audience === "Vendor" && (
          <aside className={styles.listPane}>
            {vm.vendorThreads.length
              ? <CommunicationThreadList threads={vm.vendorThreads} selectedId={vm.selectedThread?.id} onSelect={(thread) => void vm.selectThread(thread)} />
              : <div className={styles.emptyState}>Chưa có luồng trao đổi với Hãng.</div>}
          </aside>
        )}
        <div className={styles.detailPane}>
          {vm.reconciliationNotice && <MessageBar messageBarType={MessageBarType.info}>{vm.reconciliationNotice}</MessageBar>}
          {vm.reconciliationError && <MessageBar messageBarType={MessageBarType.error}>{vm.reconciliationError}</MessageBar>}
          <CommunicationThreadView
            thread={vm.audience === "Customer" ? vm.customerThread : vm.selectedThread}
            messages={vm.messages}
            loading={vm.messagesLoading}
            error={vm.messagesError}
            onRetry={() => void vm.selectThread(vm.selectedThread)}
            canRetryMessage={canSend}
            retryingMessageKey={vm.retryingMessageKey}
            onRetryMessage={(messageKey) => void vm.retry(messageKey)}
            reconcilableMessageKeys={vm.reconcilableMessageKeys}
            reconcilingMessageKey={vm.reconcilingMessageKey}
            onReconcileMessage={(messageKey) => void vm.reconcile(messageKey)}
          />
          {vm.selectedThread && canSend && (
            <CommunicationComposeForm
              thread={vm.selectedThread}
              profile={profile}
              requesterEmail={requesterEmail}
              sending={vm.sending}
              notice={vm.sendNotice}
              draft={drafts[vm.selectedThread.threadKey]}
              onDraftChange={(draft) => setDrafts((current) => ({ ...current, [vm.selectedThread!.threadKey]: draft }))}
              onSend={vm.send}
            />
          )}
        </div>
      </div>
    </section>
  );
};
