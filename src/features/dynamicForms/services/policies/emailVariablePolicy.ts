import type { EmailVariableValues } from "../../models/emailTemplate";
import { assertSafePlainText } from "./safeContentPolicy";

export const EMAIL_VARIABLE_WHITELIST = [
  "TicketNumber",
  "Summary",
  "Status",
  "SeverityCode",
  "RequesterEmail",
  "AssigneeEmail",
  "ResolutionSummary",
  "ClosureEvidence",
  "EscalationLevel",
  "EscalationReason",
] as const;

const ALLOWED_VARIABLES: Readonly<Record<string, boolean>> =
  EMAIL_VARIABLE_WHITELIST.reduce<Record<string, boolean>>((result, variable) => {
    result[variable] = true;
    return result;
  }, {});

const VARIABLE_PATTERN = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;

export const getEmailVariableFindings = (
  subject: string,
  body: string,
): readonly string[] => {
  const findings: string[] = [];
  const content = `${subject}\n${body}`;
  let match: RegExpExecArray | null = VARIABLE_PATTERN.exec(content);
  while (match) {
    if (!ALLOWED_VARIABLES[match[1]]) {
      findings.push(`Biến '${match[1]}' không được phép sử dụng.`);
    }
    match = VARIABLE_PATTERN.exec(content);
  }
  try {
    assertSafePlainText(content);
  } catch (error) {
    findings.push(error instanceof Error ? error.message : "Nội dung email không an toàn.");
  }
  return findings;
};

export const renderEmailVariables = (
  content: string,
  values: EmailVariableValues,
): { value: string; findings: readonly string[] } => {
  const findings: string[] = [];
  const value = content.replace(
    VARIABLE_PATTERN,
    (_placeholder, variable: string) => {
      if (!ALLOWED_VARIABLES[variable]) {
        findings.push(`Biến '${variable}' không được phép sử dụng.`);
        return "";
      }
      const resolved = values[variable];
      if (resolved === undefined || resolved === "") {
        findings.push(`Biến '${variable}' chưa có giá trị mẫu.`);
        return "";
      }
      return resolved;
    },
  );
  return { value, findings };
};
