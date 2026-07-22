import * as React from "react";
import { createPortal } from "react-dom";
import { Icon } from "@fluentui/react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import FeedbackRepository from "@core/repositories/FeedbackRepository";
import styles from "./FeedbackButton.module.scss";

export interface IFeedbackButtonProps {
  context?: WebPartContext;
  label?: string;
  visible?: boolean;
}

export interface IFeedbackData {
  content: string;
  star: number;
  files: File[];
}

type PanelPhase = "idle" | "open" | "closing" | "success";

export const FeedbackButton: React.FC<IFeedbackButtonProps> = ({
  context,
  label = "Góp ý",
  visible = true,
}) => {

  const [phase, setPhase] = React.useState<PanelPhase>("idle");
  const [content, setContent] = React.useState("");
  const [star, setStar] = React.useState(0);
  const [hoverStar, setHoverStar] = React.useState(0);
  const [files, setFiles] = React.useState<File[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [portalContainer, setPortalContainer] =
    React.useState<HTMLDivElement | null>(null);

  const repositoryRef = React.useRef<FeedbackRepository | null>(null);
  if (!repositoryRef.current && context) {
    repositoryRef.current = new FeedbackRepository(context);
  }

  React.useEffect(() => {
    const div = document.createElement("div");
    div.id = "tss-feedback-portal";
    document.body.appendChild(div);
    setPortalContainer(div);
    return () => {
      if (div.parentNode) div.parentNode.removeChild(div);
    };
  }, []);

  const openPanel = () => {
    setPhase("open");
  };

  const closePanel = () => {
    setPhase("closing");
    setTimeout(() => {
      setPhase("idle");
      resetForm();
    }, 200);
  };

  const resetForm = () => {
    setContent("");
    setStar(0);
    setHoverStar(0);
    setFiles([]);
    setSubmitting(false);
  };

  const handleSubmit = async () => {
    if (submitting || !repositoryRef.current) return;
    setSubmitting(true);
    try {
      await repositoryRef.current.submitFeedback({ content, star, files });
      setPhase("success");
      setTimeout(() => {
        setPhase("closing");
        setTimeout(() => {
          setPhase("idle");
          resetForm();
        }, 200);
      }, 2200);
    } catch (error) {
      console.error("Gửi góp ý thất bại:", error);
      setSubmitting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    setFiles((prev) => [...prev, ...picked]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const isOpen = phase === "open" || phase === "closing" || phase === "success";
  const canSubmit = content.trim().length > 0 && !submitting;

  if (!visible) return null;

  const panelContent = isOpen ? (
    <div
      className={`${styles.panel} ${phase === "closing" ? styles.closing : ""}`}
    >
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <div className={styles.panelHeaderIcon}>
            <Icon iconName="Feedback" />
          </div>
          <div>
            <p className={styles.panelTitle}>Góp ý</p>
            <p className={styles.panelSubtitle}>
              Ý kiến của bạn giúp chúng tôi cải thiện
            </p>
          </div>
        </div>
      </div>

      {phase === "success" ? (
        <div className={styles.successState}>
          <div className={styles.successIcon}>
            <Icon iconName="CheckMark" />
          </div>
          <p className={styles.successTitle}>Cảm ơn bạn! 🎉</p>
          <p className={styles.successMsg}>
            Góp ý của bạn đã được gửi thành công.
            <br />
            Chúng tôi sẽ xem xét và cải thiện hệ thống.
          </p>
        </div>
      ) : (
        <>
          <div className={styles.panelBody}>
            <div className={styles.ratingSection}>
              <span className={styles.ratingLabel}>Đánh giá trải nghiệm</span>
              <div className={styles.ratingStars}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`${styles.starBtn} ${value <= (hoverStar || star) ? styles.starActive : ""}`}
                    onClick={() => setStar(value)}
                    onMouseEnter={() => setHoverStar(value)}
                    onMouseLeave={() => setHoverStar(0)}
                    aria-label={`${value} sao`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.textareaWrapper}>
              <label htmlFor="feedback-content">Nội dung</label>
              <textarea
                id="feedback-content"
                className={styles.textarea}
                placeholder="Nhập nội dung góp ý của bạn..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={4}
                maxLength={2000}
              />
            </div>

            <div className={styles.attachmentRow}>
              <button
                type="button"
                className={styles.attachBtn}
                onClick={() => fileInputRef.current?.click()}
              >
                <Icon iconName="Attach" />
                Đính kèm tệp
              </button>
              {files.map((file, idx) => (
                <span key={idx} className={styles.fileChip}>
                  <Icon iconName="Document" />
                  <span className={styles.fileChipName} title={file.name}>
                    {file.name}
                  </span>
                  <button
                    type="button"
                    className={styles.fileChipRemove}
                    onClick={() => removeFile(idx)}
                    aria-label={`Xóa ${file.name}`}
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              ))}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              className={styles.hiddenInput}
              onChange={handleFileChange}
            />
          </div>

          <div className={styles.panelFooter}>
            <button
              type="button"
              className={styles.btnSubmit}
              onClick={handleSubmit}
              disabled={!canSubmit}
            >
              {submitting ? (
                <>
                  <Icon iconName="Sync" />
                  Đang gửi...
                </>
              ) : (
                <>
                  <Icon iconName="Send" />
                  Gửi góp ý
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  ) : null;

  return (
    <>
      <button
        id="tss-feedback-fab"
        type="button"
        className={`${styles.fab} ${isOpen ? styles.fabOpen : ""}`}
        onClick={isOpen ? closePanel : openPanel}
        aria-label={isOpen ? "Đóng góp ý" : "Mở góp ý"}
      >
        <span className={styles.fabIcon}>
          <Icon iconName={isOpen ? "Cancel" : "Feedback"} />
        </span>
        <span className={styles.fabLabel}>{isOpen ? "Đóng" : label}</span>
      </button>

      {portalContainer && panelContent
        ? createPortal(panelContent, portalContainer)
        : null}
    </>
  );
};

export default FeedbackButton;
