import * as React from "react";
import styles from "./TerminalConsole.module.scss";

export interface ITerminalConsoleProps {
  logs: string[];
}

export const TerminalConsole: React.FC<ITerminalConsoleProps> = ({ logs }) => {
  const consoleEndRef = React.useRef<HTMLDivElement>(null);

  // Tự động cuộn terminal logs xuống cuối
  React.useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs]);

  const getLogLineClass = (line: string): string => {
    if (line.includes("[Lỗi]")) return `${styles.logLine} ${styles.error}`;
    if (line.includes("[Sync] Lỗi")) return `${styles.logLine} ${styles.error}`;
    if (line.includes("[Lỗi hệ thống]")) return `${styles.logLine} ${styles.error}`;
    if (line.includes("hoàn thành") || line.includes("thành công")) return `${styles.logLine} ${styles.success}`;
    if (line.startsWith("  -")) return `${styles.logLine} ${styles.detail}`;
    if (line.includes("[Parser]") || line.includes("[Sync]")) return `${styles.logLine} ${styles.info}`;
    return styles.logLine;
  };

  return (
    <div className={styles.consoleWrapper}>
      <div className={styles.consoleHeader}>
        <span>TERMINAL MONITOR</span>
        <div className={styles.dotContainer}>
          <div className={`${styles.dot} ${styles.red}`}></div>
          <div className={`${styles.dot} ${styles.yellow}`}></div>
          <div className={`${styles.dot} ${styles.green}`}></div>
        </div>
      </div>
      <div className={styles.consoleBody}>
        {logs.length === 0 ? (
          <div className={styles.emptyLogs}>
            Chưa có tiến trình hoạt động. Hãy chọn file Excel và click "Phân tích file" để bắt đầu.
          </div>
        ) : (
          logs.map((line, idx) => (
            <div key={idx} className={getLogLineClass(line)}>
              {line}
            </div>
          ))
        )}
        <div ref={consoleEndRef} />
      </div>
    </div>
  );
};

export default TerminalConsole;
