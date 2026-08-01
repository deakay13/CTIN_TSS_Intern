import {
  EMAIL_VARIABLE_WHITELIST,
  type EmailVariableValues,
} from "../../models/emailTemplate";
import type { IFrmFinding } from "../../models/frmFinding";
import { assertSafePlainText } from "./safeContentPolicy";

const ALLOWED_VARIABLES: Readonly<Record<string, boolean>> =
  EMAIL_VARIABLE_WHITELIST.reduce<Record<string, boolean>>((result, variable) => {
    result[variable] = true;
    return result;
  }, {});

const VARIABLE_PATTERN = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;

export const getEmailVariableFindings = (
  subject: string,
  body: string,
): readonly IFrmFinding[] => {
  const findings: IFrmFinding[] = [];
  const parts = [
    { content: subject, fieldCode: "Subject" },
    { content: body, fieldCode: "Body" },
  ];
  parts.forEach(({ content, fieldCode }) => {
    VARIABLE_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null = VARIABLE_PATTERN.exec(content);
    while (match) {
      if (!ALLOWED_VARIABLES[match[1]]) {
        findings.push({
          code: "EMAIL_VARIABLE_NOT_ALLOWED",
          severity: "blocking",
          message: `Biến '${match[1]}' không được phép sử dụng.`,
          fieldCode,
        });
      }
      match = VARIABLE_PATTERN.exec(content);
    }
    try {
      assertSafePlainText(content);
    } catch (error) {
      findings.push({
        code: "EMAIL_UNSAFE_CONTENT",
        severity: "blocking",
        message: error instanceof Error
          ? error.message
          : "Nội dung email không an toàn.",
        fieldCode,
      });
    }
  });
  return findings;
};

export const renderEmailVariables = (
  content: string,
  values: EmailVariableValues,
): { value: string; findings: readonly IFrmFinding[] } => {
  const findings: IFrmFinding[] = [];
  const value = content.replace(
    VARIABLE_PATTERN,
    (_placeholder, variable: string) => {
      if (!ALLOWED_VARIABLES[variable]) {
        findings.push({
          code: "EMAIL_VARIABLE_NOT_ALLOWED",
          severity: "blocking",
          message: `Biến '${variable}' không được phép sử dụng.`,
        });
        return "";
      }
      const resolved = values[variable];
      if (resolved === undefined || resolved === "") {
        findings.push({
          code: "EMAIL_SAMPLE_VALUE_MISSING",
          severity: "warning",
          message: `Biến '${variable}' chưa có giá trị trong dữ liệu xem trước.`,
        });
        return "";
      }
      return resolved;
    },
  );
  return { value, findings };
};
