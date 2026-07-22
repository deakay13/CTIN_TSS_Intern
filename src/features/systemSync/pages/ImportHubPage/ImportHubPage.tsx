import * as React from "react";
import { WebPartContext } from "@microsoft/sp-webpart-base";
import { Icon } from "@fluentui/react/lib/Icon";
import { useImportHubVM } from "../../viewmodels/useImportHubVM";
import styles from "./ImportHubPage.module.scss";
import { TerminalConsole } from "../../components/TerminalConsole/TerminalConsole";

import { TSSRole } from "@core/repositories/DepartmentRepository";
import { ICurrentUser } from "@core/models";
import { AccessDenied } from "@core/ui";

interface IImportHubPageProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

export const ImportHubPage: React.FC<IImportHubPageProps> = ({ context, currentUser }) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const {
    role,
    loadingRole,
    selectedFiles,
    parsing,
    syncing,
    exporting,
    parseResults,
    syncSummary,
    progressPercent,
    progressMessage,
    logs,
    totalParsedProjects,
    totalParsedWorklogs,
    hasParseErrors,
    handleFilesSelected,
    parseFiles,
    runSync,
    exportBackup,
    removeFile,
    clear,
  } = useImportHubVM(context, currentUser.email);

  if (loadingRole) {
    return (
      <div className={styles.loadingWrapper}>
        <span>Đang kiểm tra quyền truy cập...</span>
      </div>
    );
  }

  if (role !== TSSRole.Manager) {
    return (
      <AccessDenied message="Bạn không có quyền truy cập chức năng Import Hub. Chức năng này chỉ dành riêng cho Ban giám đốc (Manager)." />
    );
  }

  const onDragOver = (e: React.DragEvent): void => {
    e.preventDefault();
  };

  const onDrop = (e: React.DragEvent): void => {
    e.preventDefault();
    if (parsing || syncing) return;
    if (e.dataTransfer.files) {
      handleFilesSelected(e.dataTransfer.files);
    }
  };

  const selectFiles = (): void => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    if (e.target.files) {
      handleFilesSelected(e.target.files);
    }
  };



  const formatSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1>
          <Icon iconName="ExcelDocument" /> TSS Centralized Import Hub
        </h1>
        <p>Đồng bộ dữ liệu lịch sử của team từ báo cáo tuần dạng Excel (3 dòng/dự án) lên SharePoint</p>
      </div>

      <div className={styles.mainGrid}>
        {/* CỘT TRÁI: ĐĂNG KÝ FILE & TIẾN TRÌNH */}
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>
            <Icon iconName="Upload" /> Chọn File Báo Cáo Tuần
          </h2>

          <div
            className={styles.dropzone}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onClick={selectFiles}
          >
            <input
              type="file"
              multiple
              accept=".xlsx, .xls"
              ref={fileInputRef}
              onChange={handleFileChange}
              disabled={parsing || syncing}
            />
            <Icon iconName="CloudUpload" className={styles.uploadIcon} />
            <div className={styles.dropzoneText}>
              <h3>Kéo & thả file Excel báo cáo tuần vào đây</h3>
              <p>Hoặc click để chọn file từ máy tính của bạn</p>
            </div>
          </div>

          {selectedFiles.length > 0 && (
            <div className={styles.fileList}>
              {selectedFiles.map((file, idx) => (
                <div key={idx} className={styles.fileItem}>
                  <div className={styles.fileInfo}>
                    <Icon iconName="ExcelDocument" className={styles.excelIcon} />
                    <span>{file.name}</span>
                    <span className={styles.fileSize}>({formatSize(file.size)})</span>
                  </div>
                  {!parsing && !syncing && (
                    <button
                      className={styles.removeBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(idx);
                      }}
                    >
                      <Icon iconName="Delete" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className={styles.actionContainer}>
            {selectedFiles.length > 0 && !parsing && !syncing && !exporting && (
              <button className={styles.btnSecondary} onClick={clear}>
                <Icon iconName="Clear" /> Xoá tất cả
              </button>
            )}
            
            <button
              className={styles.btnPrimary}
              onClick={parseFiles}
              disabled={selectedFiles.length === 0 || parsing || syncing || exporting}
            >
              {parsing ? (
                <>
                  <Icon iconName="ProgressLoop" className="spin" /> Đang phân tích...
                </>
              ) : (
                <>
                  <Icon iconName="DocumentSearch" /> Phân tích file
                </>
              )}
            </button>

            <button
              className={styles.btnSuccess}
              onClick={runSync}
              disabled={parseResults.length === 0 || parsing || syncing || exporting || (hasParseErrors && !syncSummary)}
            >
              {syncing ? (
                <>
                  <Icon iconName="Sync" className="spin" /> Đang đồng bộ...
                </>
              ) : (
                <>
                  <Icon iconName="DatabaseSync" /> Đồng bộ SharePoint
                </>
              )}
            </button>

            <button
              className={`${styles.btnSecondary} ${styles.btnBackup}`}
              onClick={exportBackup}
              disabled={parsing || syncing || exporting}
            >
              {exporting ? (
                <>
                  <Icon iconName="ProgressLoop" className="spin" /> Đang xuất...
                </>
              ) : (
                <>
                  <Icon iconName="Download" /> Xuất dữ liệu dự phòng
                </>
              )}
            </button>
          </div>

          {/* HIỂN THỊ TIẾN TRÌNH */}
          {(parsing || syncing || exporting || progressPercent > 0) && (
            <div className={styles.progressWrapper}>
              <div className={styles.progressLabel}>
                <span>
                  <span className={styles.pulseGlow}></span>
                  {progressMessage}
                </span>
                <span>{progressPercent}%</span>
              </div>
              <div className={styles.progressBarContainer}>
                <div
                  className={styles.progressBarFill}
                  style={{ width: `${progressPercent}%` }}
                ></div>
              </div>
            </div>
          )}
        </div>

        {/* CỘT PHẢI: KẾT QUẢ & CONSOLE LOG */}
        <div className={`${styles.card} ${styles.glass}`}>
          <h2 className={styles.cardTitle}>
            <Icon iconName="PowerShellWindow" /> Trạng Thái & Log Tiến Trình
          </h2>

          {/* BẢNG THỐNG KÊ KẾT QUẢ */}
          {parseResults.length > 0 && (
            <div className={styles.summaryGrid}>
              <div className={styles.summaryStatItem}>
                <span className={styles.statVal}>{totalParsedProjects}</span>
                <span className={styles.statName}>Dự án bóc tách</span>
              </div>
              <div className={styles.summaryStatItem}>
                <span className={styles.statVal}>{totalParsedWorklogs}</span>
                <span className={styles.statName}>Nhật ký bóc tách</span>
              </div>

              {syncSummary ? (
                <>
                  <div className={`${styles.summaryStatItem} ${styles.successStat}`}>
                    <span className={styles.statVal}>{syncSummary.worklogsInserted}</span>
                    <span className={styles.statName}>Nhật ký đã ghi</span>
                  </div>
                  <div className={`${styles.summaryStatItem} ${syncSummary.errors.length > 0 ? styles.errorStat : styles.successStat}`}>
                    <span className={styles.statVal}>{syncSummary.errors.length}</span>
                    <span className={styles.statName}>Cảnh báo/Lỗi</span>
                  </div>
                </>
              ) : (
                <>
                  <div className={styles.summaryStatItem}>
                    <span className={styles.statVal}>Chờ</span>
                    <span className={styles.statName}>Đồng bộ</span>
                  </div>
                  <div className={styles.summaryStatItem}>
                    <span className={styles.statVal}>-</span>
                    <span className={styles.statName}>Trạng thái</span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TERMINAL CONSOLE */}
          <TerminalConsole logs={logs} />
        </div>
      </div>
    </div>
  );
};

export default ImportHubPage;
