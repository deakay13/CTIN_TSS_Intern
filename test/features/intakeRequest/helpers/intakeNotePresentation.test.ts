import { getIntakeNoteDisplay } from "../../../../src/features/intakeRequest/helpers/intakeNotePresentation";

const encodeSharePointNote = (value: unknown): string => JSON.stringify(value)
  .replace(/\{/g, "&#123;")
  .replace(/\}/g, "&#125;")
  .replace(/"/g, "&quot;");

describe("getIntakeNoteDisplay", () => {
  it("keeps only the main business fields from an encoded TMS Bot note", () => {
    const note = encodeSharePointNote({
      source: "TMS Bot",
      eventId: "telegram:123",
      analysis: {
        title: "Thiết bị bị lỗi",
        summary: [
          "requester_name: Nguyễn Văn A",
          "customer_id: 79",
          "device_name: Switch Cisco",
          "symptom: Thiết bị nóng và bốc khói",
          "reproduction: Bật thiết bị trong 5 phút",
          "environment: Production",
          "impact_context: Dừng một máy chủ",
        ].join("\n"),
      },
    });

    expect(getIntakeNoteDisplay(note)).toBe([
      "Hiện tượng lỗi: Thiết bị nóng và bốc khói",
      "Tái hiện và kết quả: Bật thiết bị trong 5 phút",
      "Môi trường: Production",
      "Ảnh hưởng và xử lý tạm: Dừng một máy chủ",
    ].join("\n"));
    expect(getIntakeNoteDisplay(note)).not.toContain("customer_id");
    expect(getIntakeNoteDisplay(note)).not.toContain("TMS Bot");
  });

  it("keeps normal notes readable", () => {
    expect(getIntakeNoteDisplay("<p>Cần kiểm tra lại đường truyền.</p>")).toBe("Cần kiểm tra lại đường truyền.");
  });

  it("falls back to a natural-language summary", () => {
    const note = JSON.stringify({ analysis: { summary: "Khách hàng cần hỗ trợ kiểm tra kết nối." } });

    expect(getIntakeNoteDisplay(note)).toBe("Khách hàng cần hỗ trợ kiểm tra kết nối.");
  });
});
