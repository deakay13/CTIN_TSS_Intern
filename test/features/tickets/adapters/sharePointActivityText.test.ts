import { toPlainActivityText } from "@features/tickets/adapters/sharepointAdapter/sharePointActivityText";

describe("SharePoint activity rich text", () => {
  it("removes the generated ExternalClass wrapper and decodes entities", () => {
    expect(toPlainActivityText(
      '<div class="ExternalClass45D778D526F0437CA7342458D3AC8BF">TKT DONE&#58; hoàn tất &amp; xác nhận</div>',
    )).toBe("TKT DONE: hoàn tất & xác nhận");
  });

  it("preserves readable line breaks without exposing HTML tags", () => {
    expect(toPlainActivityText("<div>Dòng 1<br>Dòng 2</div>"))
      .toBe("Dòng 1\nDòng 2");
  });
});
