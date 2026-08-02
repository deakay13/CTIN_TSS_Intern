import {
  DATA_SCOPE_TYPES,
  KEYED_DATA_SCOPE_TYPES,
  type DataScopeType,
} from '../../constants';
import type {
  DataScopeIssueCode,
  DataScopeValidationResult,
  RawDataScopeConfig,
} from '../models';

const DATA_SCOPE_VALUES = Object.values(DATA_SCOPE_TYPES) as DataScopeType[];

const logInvalidJson = (json: string, error: unknown): void => {
  const trimmedJson = json.trim();
  console.warn(JSON.stringify({
    event: 'ADM_DATA_SCOPE_JSON_PARSE_FAILED',
    source: 'DataScopeConfigValidator.parse',
    stage: 'JSON.parse',
    error: error instanceof Error ? error.message : String(error),
    inputLength: json.length,
    startsWith: trimmedJson.slice(0, 80),
    looksLikeHtml: trimmedJson.startsWith('<'),
    containsHtmlEntities: /&(?:quot|#\d+|amp|lt|gt);/i.test(trimmedJson),
  }, null, 2));
};

const invalid = (
  code: DataScopeIssueCode,
  message: string
): DataScopeValidationResult => ({ isValid: false, issue: { code, message } });

export class DataScopeConfigValidator {
  public static parse(json: string): DataScopeValidationResult {
    if (!json || !json.trim()) {
      return invalid('EMPTY_JSON', 'Cấu hình phạm vi dữ liệu không được để trống.');
    }

    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch (error) {
      logInvalidJson(json, error);
      return invalid('INVALID_JSON', 'Cấu hình phạm vi dữ liệu không phải JSON hợp lệ.');
    }

    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return invalid('INVALID_SHAPE', 'Cấu hình phạm vi dữ liệu phải là một đối tượng JSON.');
    }

    const record = value as Record<string, unknown>;
    if (
      typeof record.scopeType !== 'string' ||
      DATA_SCOPE_VALUES.indexOf(record.scopeType as DataScopeType) < 0
    ) {
      return invalid('UNKNOWN_SCOPE_TYPE', 'Loại phạm vi dữ liệu không được hỗ trợ.');
    }

    const scopeType = record.scopeType as DataScopeType;
    if ((KEYED_DATA_SCOPE_TYPES as readonly string[]).indexOf(scopeType) >= 0) {
      if (!Object.prototype.hasOwnProperty.call(record, 'keys')) {
        return invalid('MISSING_KEYS', 'Phạm vi theo khóa phải có ít nhất một giá trị.');
      }

      if (!Array.isArray(record.keys) || record.keys.some((key) => typeof key !== 'string')) {
        return invalid('INVALID_KEYS', 'Danh sách khóa phạm vi phải là mảng chuỗi.');
      }

      const seen = new Set<string>();
      const keys = (record.keys as string[])
        .map((key) => key.trim())
        .filter((key) => {
          const normalized = key.toLowerCase();
          if (!key || seen.has(normalized)) return false;
          seen.add(normalized);
          return true;
        });

      if (keys.length === 0) {
        return invalid('MISSING_KEYS', 'Phạm vi theo khóa phải có ít nhất một giá trị.');
      }

      return { isValid: true, config: { scopeType, keys } as RawDataScopeConfig };
    }

    if (Object.prototype.hasOwnProperty.call(record, 'keys')) {
      return invalid('UNEXPECTED_KEYS', 'Phạm vi động hoặc toàn hệ thống không nhận danh sách khóa.');
    }

    return { isValid: true, config: { scopeType } };
  }
}
