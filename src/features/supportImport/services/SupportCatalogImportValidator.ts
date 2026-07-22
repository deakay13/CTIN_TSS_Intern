import type { IImportReferenceResolver } from "../models/ISupportCatalogImportDependencies";
import type { IImportValidation } from "../models/IImportValidation";
import type {
  IImportSchema,
  IParsedImport,
  IParsedImportRecord,
} from "../models/IImportSchema";

export default class SupportCatalogImportValidator {
  public constructor(private readonly referenceResolver: IImportReferenceResolver) {}

  public async validate(
    parsed: IParsedImport,
    schema: IImportSchema,
  ): Promise<IImportValidation[]> {
    const validations = this.validateMappings(parsed, schema)
      .concat(this.validateRequiredValues(parsed.records, schema))
      .concat(this.validateBusinessKeys(parsed.records));
    const referenceValidations = await this.validateForeignReferences(parsed.records, schema);
    return validations.concat(referenceValidations);
  }

  private validateMappings(parsed: IParsedImport, schema: IImportSchema): IImportValidation[] {
    return parsed.missingSourceColumns.map(field => ({
      code: "MissingSourceColumn",
      field,
    }));
  }

  private validateRequiredValues(
    records: readonly IParsedImportRecord[],
    schema: IImportSchema,
  ): IImportValidation[] {
    return records.reduce<IImportValidation[]>((validations, record) => {
      schema.columns
        .filter(mapping => mapping.required && !record.values[mapping.targetField])
        .forEach(mapping => {
          validations.push({
            code: "MissingRequiredValue",
            sourceRow: record.sourceRow,
            field: mapping.targetField,
          });
        });
      return validations;
    }, []);
  }

  private validateBusinessKeys(records: readonly IParsedImportRecord[]): IImportValidation[] {
    const validations: IImportValidation[] = [];
    const recordsByBusinessKey = records.reduce<Record<string, IParsedImportRecord[]>>(
      (groups, record) => {
        if (!record.businessKey) {
          validations.push({ code: "MissingBusinessKey", sourceRow: record.sourceRow });
          return groups;
        }
        const group = groups[record.businessKey] || [];
        group.push(record);
        groups[record.businessKey] = group;
        return groups;
      },
      {},
    );
    Object.keys(recordsByBusinessKey).forEach(businessKey => {
      const duplicateRecords = recordsByBusinessKey[businessKey];
      if (duplicateRecords.length > 1) {
        duplicateRecords.forEach(record => {
          validations.push({
            code: "DuplicateBusinessKey",
            sourceRow: record.sourceRow,
            value: businessKey,
          });
        });
      }
    });
    return validations;
  }

  private async validateForeignReferences(
    records: readonly IParsedImportRecord[],
    schema: IImportSchema,
  ): Promise<IImportValidation[]> {
    const validations: IImportValidation[] = [];
    const cache: Record<string, boolean> = {};
    for (const record of records) {
      for (const reference of schema.foreignReferences) {
        const value = record.values[reference.field] || "";
        if (!value) continue;
        const cacheKey = `${reference.referenceType}|${value}`;
        const exists = await this.resolveReference(cache, cacheKey, reference.referenceType, value);
        if (!exists) {
          validations.push({
            code: "InvalidForeignReference",
            sourceRow: record.sourceRow,
            field: reference.field,
            value,
          });
        }
      }
    }
    return validations;
  }

  private async resolveReference(
    cache: Record<string, boolean>,
    cacheKey: string,
    referenceType: string,
    value: string,
  ): Promise<boolean> {
    if (cache[cacheKey] !== undefined) return cache[cacheKey];
    try {
      cache[cacheKey] = await this.referenceResolver.exists(referenceType, value);
    } catch (_error) {
      cache[cacheKey] = false;
    }
    return cache[cacheKey];
  }
}
