import type { IEmailNotificationPayload } from "@core/services";

export interface IEmailContentHighlight {
  readonly label: string;
  readonly text: string;
}

export interface IHighlightedEmailNotificationPayload extends IEmailNotificationPayload {
  readonly contentHighlight?: IEmailContentHighlight;
  readonly portalAction?: string;
}

export interface IStandardEmailDetailRow {
  readonly label: string;
  readonly value: string;
}

export interface IStandardEmailCtaButton {
  readonly label: string;
  readonly url: string;
}

export interface IStandardEmailModel {
  /** Optional preheader or brand text (e.g., "CTIN - TSS") */
  readonly brandName?: string;
  /** Optional top banner title in header (e.g., "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS") */
  readonly headerTitle?: string;
  /** Main email title (centered prominently in header) */
  readonly title: string;
  /** Greeting line to recipient (e.g., "Kính gửi Anh/Chị Nguyễn Văn Minh,") */
  readonly greeting?: string;
  /** Short intro description paragraph explaining the context */
  readonly intro?: string;
  /** Structured key-value detail rows rendered in a 2-column table */
  readonly details?: readonly IStandardEmailDetailRow[];
  /** Optional free-form narrative text or template body paragraphs */
  readonly contentText?: string;
  /** A plain-text excerpt rendered once in a separate bordered panel. */
  readonly contentHighlight?: IEmailContentHighlight;
  /** Optional call-to-action button (URL must be http:// or https://) */
  readonly cta?: IStandardEmailCtaButton;
  /** Optional custom footer note; defaults to standard automated notification disclaimer */
  readonly footerNote?: string;
}
