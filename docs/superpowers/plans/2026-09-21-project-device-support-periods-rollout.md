# Rollout khoảng hỗ trợ thiết bị

Ngày: 21/09/2026. Phạm vi hiện tại: triển khai và kiểm thử local. Chưa migration, deploy hoặc import lên tenant trong lượt triển khai này.

## Thay đổi đã triển khai

- `TSS_ProjectPODevices` lưu Project, PO optional và hai ngày hỗ trợ. Không tạo PO giả.
- Có PO: khóa PO–Device giữ nguyên, chỉ cập nhật ngày Excel không trống, dùng ETag khi patch.
- Không PO: khóa Project–Device–cặp ngày; giữ riêng các khoảng, không ghép hai dòng thiếu một đầu ngày.
- Import kiểm tra schema trước ghi; không gửi ngày hỗ trợ vào Device. Đếm khoảng tạo/cập nhật/đã tồn tại trong file tổng hợp import.
- Preview/đối soát lấy ngày liên kết, báo cáo tách các khoảng; không dùng khác ngày toàn cục theo serial làm xung đột.
- Project hiển thị tất cả khoảng. Nếu một Device chưa có quan hệ trong Project mới hiển thị ngày cũ với nhãn nguồn; quan hệ có ngày null không fallback.
- Ticket form nhận tập khoảng qua gateway/adapter. Không chọn ngày đầu tiên/max làm hạn đại diện. Danh mục Device giữ dữ liệu cũ và có nhãn cảnh báo nguồn.

Các file chính nằm dưới `src/features/supportImport`, `src/features/supportCatalog`, và các contract/gateway/adapter/form của `src/features/tickets`. Không sửa `src/core` trong công việc này.

## Kiểm tra dữ liệu nguồn

Đọc `C:/Users/ASUS/Downloads/Only-Project-DB 4.xlsx`, sheet `Tổng hợp`, 48.477 dòng, không chỉnh sửa workbook.

- 44.834 serial duy nhất; 20 dòng không có định danh Device đủ điều kiện (trống hoặc chứa khoảng trắng).
- 37.815 khóa khoảng không PO; 10.642 khóa PO–Device theo nguồn. Đây là số khóa dự kiến trước các validation khác, không phải số đã nhập SharePoint.
- Không thấy cùng Project–PO–serial có nhiều cặp ngày hỗ trợ trong file này.
- 44 dòng có ngày bắt đầu hỗ trợ sau ngày kết thúc. Giữ lỗi validation, không tự đảo ngày. Không khẳng định toàn bộ 3.298 dòng lỗi cũ đã đủ điều kiện.
- Dòng 13100/13101/13104, ba serial của TUEPCTS21010 đều PO trống và khoảng 15/05/2022–14/05/2024. Sẽ lưu lịch sử, không ghi đè ngày Device toàn cục.

Script phân tích chỉ đọc và kết quả thao tác nằm trong `.docs/spreadsheets/tasks/2026-09-21-support-period-validation/work/`.

## Rà soát consumer

| Consumer | Nguồn sau thay đổi | Giới hạn |
| --- | --- | --- |
| Import Device repository | Không ghi ngày Device | Các trường định danh/Vendor giữ hành vi hiện có |
| Preview/Audit | Quan hệ theo Project/PO/Device hoặc khóa lịch sử | Chỉ đọc; không tự sửa tenant |
| Project detail | Tất cả khoảng theo Project, nguồn cũ chỉ khi Device không có quan hệ | Chưa kiểm chứng payload trên tenant |
| Ticket catalog adapter/form | Tập khoảng theo Project và Device | Nhiều khoảng chỉ hiển thị, không suy diễn điều kiện hỗ trợ |
| Ticket project/service-window policy | Ngày dịch vụ Project hiện hành | Không thay đổi SLA, RBAC hoặc quy tắc chọn Project trong phạm vi này |
| AssetMapper/AssetRepository/ReadOnlyAssets | Ngày Device cũ, có cảnh báo nguồn trên danh mục | Thống kê này không đại diện các khoảng theo Project/PO |

## Thứ tự trên TestSite

1. Tạm ngừng import bằng client cũ. Với site đã chạy migration giai đoạn 1, không cần chạy lại script cũ. Site mới cần script giai đoạn 1 trước, rồi luôn chạy nâng cấp khoảng hỗ trợ bên dưới.
2. Mở trang SharePoint TestSite. Paste toàn bộ [script nâng cấp](../../../scripts/sharepoint/migrate-project-device-support-periods.js) vào Chrome Console.
3. Chạy chỉ đọc:

```js
var supportPeriodCheck = await migrateProjectDeviceSupportPeriods({
  siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
  apply: false
});
downloadProjectDeviceSupportPeriodSnapshot(supportPeriodCheck);
```

4. Kiểm tra `siteUrl`, `blockers`, `plan`. Lưu file JSON tải xuống vào thư mục sao lưu được quản lý. Không tiếp tục nếu có orphan, Project mismatch, khóa trùng hoặc field sai kiểu. Snapshot có dữ liệu nội bộ, không đưa lên dịch vụ công khai.
5. Chỉ sau khi được phép ghi TestSite:

```js
var supportPeriodApplied = await migrateProjectDeviceSupportPeriods({
  siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
  apply: true
});
```

6. Kết quả `verification.blockers` và `verification.plan` đều phải trống. Nếu lỗi giữa chừng, giữ `error.completed` và `error.snapshot`; chạy dry-run mới để tiếp tục, không xóa list hay hàng đã tạo.
7. Deploy bản mới có cả reader/writer sau khi schema đạt. Kiểm tra trình duyệt đã tải bản mới, rồi nhập fixture: hai khoảng thiếu PO, hai PO cùng Device, ngày null, cập nhật ngày PO, thêm PO sau lịch sử. Nhập lại cùng fixture và đổi thứ tự dòng; Item ID/tổng số khoảng không tăng.
8. Kiểm tra giao diện thật tại 600/900/1280px, loading/error/retry/empty, keyboard; test render local không thay thế bước này.
9. Đối soát file thật và xử lý riêng 44 dòng ngày đảo, lỗi CustomerWarning cùng lỗi khác còn lại. Không áp dụng toàn bộ file chỉ vì migration đã đạt.

## Production

Chưa đủ điều kiện xác nhận production hoàn tất. Chỉ tiến hành sau khi TestSite đạt và có chấp thuận site đích. Dùng đúng quy trình trên với `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`, tạo snapshot riêng, không dùng snapshot TestSite.

Thứ tự: ngừng writer cũ → snapshot/preflight → migration → deploy reader/writer mới → xác minh client → import đã duyệt → đối soát.

Không rollback bằng cách xóa hàng loạt, bỏ field hoặc bật lại required PO. Khi có lịch sử không PO, không hạ writer cũ. Khôi phục từng Item ID từ snapshot chỉ sau đối chiếu thay đổi phát sinh và có phê duyệt.

## Bằng chứng và việc cần xác minh tiếp

- SPFx `gulp build` đạt, TypeScript đạt trong lượt triển khai.
- Bộ regression mục tiêu lưu tại `.docs/support-period-focused-results.json`; xem số test cuối cùng trong bàn giao.
- Kiểm thử mở rộng Ticket còn ba failure ở assignment eligibility/participant, không thuộc thay đổi ngày; chưa sửa hoặc tuyên bố toàn bộ Ticket suite xanh.
- Chưa có bằng chứng TestSite/live-browser, payload SharePoint thực, migration apply gián đoạn trên tenant, throttling trên tenant hoặc import file thật hai lần. Đây là các cổng bắt buộc trước production.
- Giữ thay đổi trong worktree; không stage/commit/push/deploy.
