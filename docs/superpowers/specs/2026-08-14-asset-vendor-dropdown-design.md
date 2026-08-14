# Thiết kế sửa lỗi dropdown Hãng khi thêm thiết bị

## Vấn đề

Form thêm thiết bị có thể chỉ hiển thị option placeholder “Chọn Hãng sản xuất”. Nguyên nhân là kết quả tải hãng từ `getVendorOptions()` được đưa thẳng vào UI; khi kết quả rỗng hoặc chứa option không hợp lệ, fallback không đủ tin cậy và interface quản lý catalog cũng không mô tả method này.

## Phạm vi sửa

- Bổ sung `getVendorOptions?` vào `ISupportCatalogManagement` để hợp đồng dữ liệu phản ánh API hiện có mà không phá mock/consumer khác.
- Chuẩn hóa option hãng tại `AssetCatalogManager`: chỉ nhận option có `value` và `label` hợp lệ, loại trùng, rồi thêm placeholder một lần.
- Nếu không có option hợp lệ từ SharePoint hoặc từ dữ liệu thiết bị hiện có, dùng fallback tối thiểu `Cisco` và `Juniper` để form không bị kẹt.
- Không thay đổi schema SharePoint, payload create/update, hoặc hành vi các dropdown khác.

## Luồng dữ liệu

`catalog.getVendorOptions()` → chuẩn hóa tại `AssetCatalogManager` → `AssetFormModal` → `DropdownField2`.

## Kiểm tra thành công

1. Dropdown Hãng hiển thị các hãng hợp lệ từ SharePoint.
2. Khi API lỗi/rỗng hoặc trả item không hợp lệ, dropdown vẫn có fallback chọn được.
3. Option không bị trùng và chỉ có một placeholder.
4. Kiểm tra TypeScript/build hoặc test liên quan supportCatalog không phát sinh lỗi.

## Rủi ro

Nếu list SharePoint dùng tên/cột khác với `TSS_Vendor`/`VendorName`, danh sách động vẫn không tải được; fallback giúp thao tác không bị chặn nhưng cần cấu hình đúng list để hiển thị đầy đủ dữ liệu thật.
