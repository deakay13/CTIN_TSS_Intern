export class SupportProjectConcurrencyError extends Error {
  public constructor() {
    super("Dự án đã được người khác cập nhật. Vui lòng tải lại dữ liệu rồi thực hiện lại thay đổi.");
    this.name = "SupportProjectConcurrencyError";
    Object.setPrototypeOf(this, SupportProjectConcurrencyError.prototype);
  }
}
