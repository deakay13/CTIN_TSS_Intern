import CustomerImportParser from "@features/supportImport/services/CustomerImportParser";

describe("CustomerImportParser", () => {
  it("parses Vietnamese CSV headers, quoted values and normalizes customer codes", async () => {
    const file = {
      name: "khach-hang.csv",
      size: 200,
      text: async () => [
        "Mã khách hàng,Tên khách hàng,Số điện thoại,Email,Khu vực,Nhóm dịch vụ",
        ' kh001 ,"Công ty A, miền Bắc",0901,a@example.com,Miền Bắc,Bảo hành',
      ].join("\r\n"),
    } as File;

    await expect(CustomerImportParser.parse(file)).resolves.toEqual([
      {
        sourceRow: 2,
        code: "KH001",
        name: "Công ty A, miền Bắc",
        phone: "0901",
        email: "a@example.com",
        region: "Miền Bắc",
        serviceGroup: "Bảo hành",
      },
    ]);
  });

  it("rejects a file without CustomerCode", async () => {
    const file = {
      name: "khach-hang.csv",
      size: 20,
      text: async () => "CustomerName\r\nCông ty A",
    } as File;

    await expect(CustomerImportParser.parse(file)).rejects.toThrow('CustomerCode');
  });
});
