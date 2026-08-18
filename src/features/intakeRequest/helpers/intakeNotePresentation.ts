interface IAnalysisPayload {
  summary?: unknown;
  title?: unknown;
}

const SUMMARY_FIELD_LABELS: Record<string, string> = {
  symptom: "Hiện tượng lỗi",
  reproduction: "Tái hiện và kết quả",
  environment: "Môi trường",
  impact_context: "Ảnh hưởng và xử lý tạm",
  current_state: "Hiện trạng",
  desired_change: "Thay đổi mong muốn",
  business_value: "Giá trị nghiệp vụ",
  constraints: "Ràng buộc",
  desired_outcome: "Kết quả mong muốn",
  target_date: "Thời hạn",
};

const SUMMARY_FIELD_ORDER = [
  "symptom",
  "reproduction",
  "environment",
  "impact_context",
  "current_state",
  "desired_change",
  "business_value",
  "constraints",
  "desired_outcome",
  "target_date",
];

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === "object" && value !== null && !Array.isArray(value)
);

const decodeBasicHtmlEntities = (value: string): string => value
  .replace(/&quot;|&#34;|&#x22;/gi, '"')
  .replace(/&#123;|&#x7b;/gi, "{")
  .replace(/&#125;|&#x7d;/gi, "}")
  .replace(/&#39;|&#x27;/gi, "'")
  .replace(/&nbsp;/gi, " ")
  .replace(/&amp;/gi, "&")
  .replace(/&lt;/gi, "<")
  .replace(/&gt;/gi, ">");

const decodeHtmlEntities = (value: string): string => {
  let decoded = value;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    let next = decoded;

    if (typeof document !== "undefined") {
      const textarea = document.createElement("textarea");
      textarea.innerHTML = decoded;
      next = typeof textarea.value === "string" ? textarea.value : decodeBasicHtmlEntities(decoded);
    } else {
      next = decodeBasicHtmlEntities(decoded);
    }

    if (next === decoded) return next;
    decoded = next;
  }

  return decoded;
};

const normalizeText = (value?: string): string => (value || "")
  .replace(/<[^>]*>/g, " ")
  .replace(/\\r?\\n/g, "\n")
  .replace(/\r\n/g, "\n")
  .replace(/[ \t]+\n/g, "\n")
  .replace(/\n[ \t]+/g, "\n")
  .replace(/[ \t]{2,}/g, " ")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

const getMainSummary = (summary: string): string => {
  const normalizedSummary = normalizeText(summary);
  const values: Record<string, string> = {};

  normalizedSummary.split("\n").forEach((line) => {
    const match = line.match(/^\s*([a-z][a-z0-9_]*)\s*:\s*(.*?)\s*$/i);
    if (!match) return;

    const key = match[1].toLowerCase();
    if (SUMMARY_FIELD_LABELS[key]) {
      values[key] = normalizeText(match[2]);
    }
  });

  const mainLines = SUMMARY_FIELD_ORDER
    .filter((key) => values[key])
    .map((key) => `${SUMMARY_FIELD_LABELS[key]}: ${values[key]}`);

  return mainLines.length > 0 ? mainLines.join("\n") : normalizedSummary;
};

/**
 * Returns the business-facing part of an intake note without changing the
 * original value used by edit and persistence flows.
 */
export const getIntakeNoteDisplay = (note?: unknown): string => {
  if (note === null || note === undefined) return "";

  const decodedNote = decodeHtmlEntities(String(note));
  if (!decodedNote.trim()) return "";

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodedNote);
  } catch {
    return normalizeText(decodedNote);
  }

  if (!isRecord(parsed) || !isRecord(parsed.analysis)) {
    return normalizeText(decodedNote);
  }

  const analysis = parsed.analysis as IAnalysisPayload;
  const summary = typeof analysis.summary === "string" ? getMainSummary(analysis.summary) : "";
  if (summary) return summary;

  return typeof analysis.title === "string" ? normalizeText(analysis.title) : "";
};
