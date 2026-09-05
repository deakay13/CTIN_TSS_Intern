import * as React from "react";
import { DefaultButton, Icon } from "@fluentui/react";

import type { ITicketCommunicationThread } from "../contracts/TicketCommunicationContracts";
import styles from "../styles/TicketCommunication.module.scss";

export interface ICommunicationThreadListProps {
  readonly threads: readonly ITicketCommunicationThread[];
  readonly selectedId?: number;
  readonly onSelect: (thread: ITicketCommunicationThread) => void;
}

export const CommunicationThreadList: React.FC<ICommunicationThreadListProps> = ({ threads, selectedId, onSelect }) => (
  <div className={styles.threadList} role="list" aria-label="Danh sách luồng email hãng">
    {threads.map((thread) => (
      <div role="listitem" key={thread.id}>
        <DefaultButton
          className={thread.id === selectedId ? styles.threadButtonSelected : styles.threadButton}
          onClick={() => onSelect(thread)}
          aria-current={thread.id === selectedId ? "true" : undefined}
        >
          <span className={styles.threadButtonContent}>
            <span><Icon iconName="Mail" aria-hidden="true" /> {thread.vendorSrNumber || thread.threadKey}</span>
            <span className={styles.meta}>{thread.status}{thread.hasNewInbound ? " · Có phản hồi mới" : ""}</span>
          </span>
        </DefaultButton>
      </div>
    ))}
  </div>
);
