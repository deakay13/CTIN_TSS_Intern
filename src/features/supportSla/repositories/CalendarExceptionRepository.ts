import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_CALENDAR_EXCEPTIONS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  CALENDAR_EXCEPTION_DAY_TYPES,
  CALENDAR_EXCEPTION_STATUSES,
  type CalendarExceptionDayType,
  type CalendarExceptionStatus,
  type ICalendarException,
  type ICalendarExceptionRepository,
} from "../models/ICalendarException";
import { validateBusinessCalendarDateRange } from "../policies/BusinessCalendarDateRangePolicy";

interface ICalendarExceptionItem {
  Id?: number;
  Title?: string;
  ExceptionCode?: string;
  ExceptionName?: string;
  DayType?: unknown;
  Date?: string;
  EndDate?: string;
  ExceptionDateKey?: string;
  Status?: unknown;
  Description?: string;
}

const choiceText = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value.map(choiceText).find((item) => !!item) || "";
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return choiceText(
      record.Value ??
      record.value ??
      record.Label ??
      record.label ??
      record.Title ??
      record.results,
    );
  }
  return "";
};

const dateOnly = (value: string | undefined): string => value?.slice(0, 10) || "";

/** SharePoint adapter for the reusable TSS_CalendarExceptions catalog. */
export default class CalendarExceptionRepository
  extends ListRepository
  implements ICalendarExceptionRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(): Promise<readonly ICalendarException[]> {
    const items = await this.getAllItems<ICalendarExceptionItem>(this.listTitle(), {
      select: [
        "Id",
        "Title",
        "ExceptionCode",
        "ExceptionName",
        "DayType",
        "Date",
        "EndDate",
        "ExceptionDateKey",
        "Status",
        "Description",
      ],
      orderBy: [{ field: "Date" }],
      top: 500,
    });
    return items.reduce<ICalendarException[]>((result, item) => {
      try {
        result.push(this.map(item));
      } catch (caught) {
        console.warn("Ignoring invalid calendar exception item.", {
          id: item.Id,
          error: caught,
        });
      }
      return result;
    }, []);
  }

  public async save(exception: ICalendarException): Promise<ICalendarException> {
    const candidate = this.normalize(exception);
    this.validate(candidate);

    const duplicateCode = await this.getItems<{ Id?: number }>(this.listTitle(), {
      select: ["Id"],
      filter: `ExceptionCode eq '${this.escape(candidate.code)}'`,
      top: 2,
    });
    if (duplicateCode.items.some((item) => item.Id !== candidate.id)) {
      throw new Error(`Đã tồn tại ngày nghỉ/ngày làm bù có mã '${candidate.code}'.`);
    }

    const dateKey = this.exceptionDateKey(candidate);
    const duplicateDate = await this.getItems<{ Id?: number }>(this.listTitle(), {
      select: ["Id"],
      filter: `ExceptionDateKey eq '${this.escape(dateKey)}'`,
      top: 2,
    });
    if (duplicateDate.items.some((item) => item.Id !== candidate.id)) {
      throw new Error("Đã tồn tại bản ghi cùng loại ngày và cùng khoảng ngày.");
    }

    const values = {
      // Title is technical compatibility only. ExceptionName is the business name.
      Title: candidate.code,
      ExceptionCode: candidate.code,
      ExceptionName: candidate.name,
      DayType: candidate.dayType,
      Date: candidate.date,
      EndDate: candidate.endDate,
      ExceptionDateKey: dateKey,
      Status: candidate.status,
      Description: candidate.description || "",
    };

    if (candidate.id > 0) {
      await this.updateItem(this.listTitle(), candidate.id, values);
      return this.clone(candidate);
    }

    const created = await this.addItem<{ Id?: number }>(this.listTitle(), values);
    if (!created.Id) {
      throw new Error("SharePoint không trả về ID của ngày nghỉ/ngày làm bù.");
    }
    return this.clone({ ...candidate, id: created.Id });
  }

  private map(item: ICalendarExceptionItem): ICalendarException {
    const id = this.number(item.Id);
    if (!id) throw new Error("Calendar exception item is missing Id.");
    const code = item.ExceptionCode?.trim() || "";
    const name = item.ExceptionName?.trim() || "";
    const date = dateOnly(item.Date);
    const endDate = dateOnly(item.EndDate) || date;
    if (!code || !name || !date || !endDate) {
      throw new Error("Calendar exception is missing required business fields.");
    }
    const dayType = this.dayType(item.DayType);
    const status = this.status(item.Status);
    this.validate({ id, code, name, dayType, date, endDate, status });
    return {
      id,
      code,
      name,
      dayType,
      date,
      endDate,
      status,
      description: typeof item.Description === "string" ? item.Description : undefined,
    };
  }

  private normalize(exception: ICalendarException): ICalendarException {
    const date = dateOnly(exception.date);
    const endDate = dateOnly(exception.endDate) || date;
    return {
      ...exception,
      id: Number.isInteger(exception.id) && exception.id > 0 ? exception.id : 0,
      code: exception.code.trim().toUpperCase(),
      name: exception.name.trim(),
      date,
      endDate,
      description: exception.description?.trim() || undefined,
    };
  }

  private validate(exception: ICalendarException): void {
    if (!exception.code) throw new Error("Mã ngày nghỉ/ngày làm bù là bắt buộc.");
    if (!exception.name) throw new Error("Tên ngày nghỉ/ngày làm bù là bắt buộc.");
    if (!CALENDAR_EXCEPTION_DAY_TYPES.includes(exception.dayType)) {
      throw new Error("Loại ngày phải là Holiday hoặc SpecialWorkday.");
    }
    if (!CALENDAR_EXCEPTION_STATUSES.includes(exception.status)) {
      throw new Error("Trạng thái phải là Draft, Published hoặc Archived.");
    }
    const rangeError = validateBusinessCalendarDateRange(exception.date, exception.endDate);
    if (rangeError === "required") throw new Error("Ngày bắt đầu và ngày kết thúc là bắt buộc.");
    if (rangeError === "invalid") throw new Error("Khoảng ngày không hợp lệ.");
    if (rangeError === "reversed") throw new Error("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
  }

  private exceptionDateKey(exception: ICalendarException): string {
    return `${exception.dayType}|${exception.date}|${exception.endDate}`;
  }

  private dayType(value: unknown): CalendarExceptionDayType {
    const text = choiceText(value);
    if (text === "Holiday" || text === "SpecialWorkday") return text;
    throw new Error(`Calendar exception has invalid DayType '${text}'.`);
  }

  private status(value: unknown): CalendarExceptionStatus {
    const text = choiceText(value);
    if (text === "Draft" || text === "Published" || text === "Archived") return text;
    throw new Error(`Calendar exception has invalid Status '${text}'.`);
  }

  private number(value: unknown): number | undefined {
    return typeof value === "number" && Number.isInteger(value) && value > 0
      ? value
      : undefined;
  }

  private clone(exception: ICalendarException): ICalendarException {
    return { ...exception };
  }

  private escape(value: string): string {
    return value.replace(/'/g, "''");
  }

  private listTitle(): string {
    if (!ENV_TSS_CALENDAR_EXCEPTIONS_LIST_TITLE) {
      throw new Error("TSS_CALENDAR_EXCEPTIONS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_CALENDAR_EXCEPTIONS_LIST_TITLE;
  }
}
