import * as React from "react";

import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "./TicketForm.module.scss";

/** Visible capability boundary until the attachment storage contract is available. */
export const TicketAttachmentNotice: React.FC = () => (
  <section className={styles.attachmentNotice} aria-label="Tệp đính kèm">
    <InlineAlert
      type="info"
      message="Tệp đính kèm sẽ được kết nối khi Document Library hoặc AttachmentLinks được xác nhận. Hiện chưa thể tải tệp lên."
    />
  </section>
);
