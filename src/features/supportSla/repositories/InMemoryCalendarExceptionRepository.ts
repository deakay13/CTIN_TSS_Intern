import {
  CALENDAR_EXCEPTION_DAY_TYPES,
  CALENDAR_EXCEPTION_STATUSES,
  type ICalendarException,
  type ICalendarExceptionRepository,
} from "../models/ICalendarException";
import { validateBusinessCalendarDateRange } from "../policies/BusinessCalendarDateRangePolicy";

export default class InMemoryCalendarExceptionRepository
implements ICalendarExceptionRepository {
  private readonly records = new Map<number, ICalendarException>();
  private nextId = 1;

  public constructor(seed: readonly ICalendarException[] = []) {
    seed.forEach((exception) => {
      const saved = this.clone(exception);
      this.records.set(saved.id, saved);
      this.nextId = Math.max(this.nextId, saved.id + 1);
    });
  }

  public async getAll(): Promise<readonly ICalendarException[]> {
    return Array.from(this.records.values())
      .map((exception) => this.clone(exception))
      .sort((left, right) => left.date.localeCompare(right.date) || left.name.localeCompare(right.name));
  }

  public async save(exception: ICalendarException): Promise<ICalendarException> {
    const saved = this.clone({
      ...exception,
      id: exception.id > 0 ? exception.id : this.nextId++,
      code: exception.code.trim().toUpperCase(),
      name: exception.name.trim(),
      date: exception.date.slice(0, 10),
      endDate: (exception.endDate || exception.date).slice(0, 10),
      description: exception.description?.trim() || undefined,
    });
    this.validate(saved);
    const duplicate = Array.from(this.records.values()).find((item) =>
      item.id !== saved.id &&
      (item.code === saved.code || this.dateKey(item) === this.dateKey(saved)));
    if (duplicate) throw new Error("Đã tồn tại ngày nghỉ/ngày làm bù trùng mã hoặc khoảng ngày.");
    this.records.set(saved.id, saved);
    return this.clone(saved);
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
    const error = validateBusinessCalendarDateRange(exception.date, exception.endDate);
    if (error) throw new Error(`Khoảng ngày không hợp lệ: ${error}.`);
  }

  private dateKey(exception: ICalendarException): string {
    return `${exception.dayType}|${exception.date}|${exception.endDate}`;
  }

  private clone(exception: ICalendarException): ICalendarException {
    return { ...exception };
  }
}
