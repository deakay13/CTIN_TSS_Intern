
/**
 * Chuyển số bytes sang định dạng đọc được (B, KB, MB)
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Lấy Icon name của Fluent UI dựa trên đuôi file
 */
export function getFileIcon(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "pdf":
      return "PDF";
    case "doc":
    case "docx":
      return "WordDocument";
    case "xls":
    case "xlsx":
      return "ExcelDocument";
    default:
      return "Page";
  }
}
