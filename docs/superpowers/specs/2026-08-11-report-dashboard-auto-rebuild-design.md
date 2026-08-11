---
title: "Tự tính báo cáo khi mở Dashboard"
date: 2026-08-11
status: pending-spec-review
---

# Thiết kế: Tự tính báo cáo khi mở Dashboard

## Bối cảnh

Dashboard báo cáo hiện tải bản tổng hợp đã lưu khi mở trang. Khi chưa có bản tổng hợp hoặc khi người dùng cần số liệu mới, họ phải bấm nút **Tính báo cáo** để khởi động quy trình rebuild. Điều này tạo thêm một bước thủ công và dễ khiến màn hình đầu tiên không có số liệu.

## Mục tiêu

- Tự khởi động một lượt tính báo cáo khi người dùng mở Dashboard báo cáo.
- Giữ trải nghiệm nhanh: nếu có cache, hiển thị số liệu cache trước khi kết quả mới hoàn tất.
- Không chạy trùng lượt tính, không tự tính lại khi người dùng chỉ thay đổi hoặc áp dụng bộ lọc.
- Tận dụng cơ chế hủy request và khóa rebuild hiện có; không thay đổi công thức chỉ số, RBAC, Service, Repository hoặc schema SharePoint.

## Quyết định

Áp dụng chiến lược **cache trước, tự tính nền sau** cho mỗi lượt mount của Dashboard.

1. Khi Dashboard mount, ViewModel tải cache theo query mặc định và tải tùy chọn bộ lọc như hiện tại.
2. Khi `canLoadData` cho phép và lần tải cache ban đầu hoàn tất không có lỗi kỹ thuật (kết quả `ready`, `empty` hoặc `stale`), ViewModel tự gọi rebuild cho cùng query mặc định.
3. Nếu cache đã có, KPI cũ vẫn hiển thị trong khi trạng thái header cho biết báo cáo đang được cập nhật.
4. Nếu cache rỗng, ViewModel chuyển ngay sang trạng thái đang tính để người dùng thấy tiến trình thay vì phải bấm nút.
5. Nếu backend cho biết một lượt tính khác đang hoạt động, ViewModel không khởi tạo lượt thứ hai.

## Luồng dữ liệu

```text
Dashboard mount
    -> tải cache theo query mặc định
    -> tải tùy chọn bộ lọc (song song, không chặn rebuild mặc định)
    -> cache sẵn sàng / rỗng / cache cũ
    -> tự gọi rebuild một lần cho query ban đầu
    -> cập nhật KPI và thời điểm chốt khi rebuild hoàn tất
```

`useReportDashboardVM` tiếp tục là nơi điều phối UI state. `ReportRebuildService` và các Repository tiếp tục thực hiện use case rebuild và truy cập dữ liệu; không chuyển logic workflow vào React component.

### Điều kiện chống chạy sai hoặc chạy trùng

- Lượt tự tính chỉ được khởi tạo một lần trên mỗi mount của ViewModel, và chỉ khi `canLoadData` là `true`.
- Sau khi chờ tải cache, ViewModel chỉ tiếp tục rebuild nếu generation của lần tải ban đầu vẫn còn hiện hành và query áp dụng vẫn là query ban đầu. Vì vậy thao tác áp dụng bộ lọc hoặc tải lại mới hơn sẽ vô hiệu hóa lượt tự tính cũ.
- Không gọi rebuild khi trạng thái kết quả đã là `calculating` (một người dùng khác đang tính) hoặc `error` (tải cache thất bại).
- Khi unmount, cơ chế `AbortController` và generation hiện có vẫn hủy tất cả request còn chạy.

## Thay đổi giao diện

- Giữ nguyên nút tính lại và hủy; trong lúc tự tính, nút tính lại bị vô hiệu hóa và nút hủy vẫn dùng được theo state hiện có.
- Khi có KPI cache và state là `calculating`, không render `ReportKpiGridSkeleton` bổ sung. KPI cache tiếp tục hiển thị cùng trạng thái tiến trình có chữ ở header.
- Khi không có KPI, `loading` hoặc `calculating` hiển thị skeleton và tiến trình như hiện tại.
- `empty` không là trạng thái chờ thao tác trong luồng mở trang; nó được theo ngay bằng rebuild. Không thêm control hay thiết kế mới.
- Nhãn hiển thị tiếp tục dùng tiếng Việt và trạng thái không chỉ biểu đạt bằng màu.

## Xử lý lỗi và thử lại

| Tình huống | Hành vi |
| --- | --- |
| Cache sẵn có, rebuild thất bại | Giữ KPI cache, chuyển sang trạng thái cảnh báo dữ liệu có thể cũ và cho phép tính lại. |
| Không có cache, rebuild thất bại | Hiển thị lỗi có nút **Thử lại**. |
| Tải cache ban đầu thất bại | Không tự gọi rebuild; hiển thị lỗi để tránh che lấp lỗi nguồn dữ liệu. |
| Người dùng bấm **Thử lại** từ lỗi đầu trang | Chạy lại chuỗi khởi tạo: tải cache rồi tự rebuild nếu lần tải hợp lệ. |
| Một lượt khác đang tính | Hiển thị trạng thái đang tính; không tạo lượt duplicate. |

## Phạm vi file dự kiến

- `src/features/reporting/viewmodels/useReportDashboardVM.ts`: điều phối luồng khởi tạo/tự tính một lần và callback thử lại.
- `src/features/reporting/pages/ReportDashboardPage.tsx`: hiển thị skeleton chỉ khi chưa có KPI; dùng callback thử lại của ViewModel.
- `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`: bao phủ luồng tự tính, hủy và chống race condition.
- `test/features/reporting/pages/ReportDashboardPage.test.ts`: bao phủ hiển thị KPI cache trong khi đang tự cập nhật.

Không thêm dependency, không chỉnh sửa `src/core`, Service, Repository, cấu hình môi trường hay schema SharePoint.

## Tiêu chí chấp nhận và kiểm thử

1. Mount với cache `ready` gọi đúng một lần tải cache và đúng một lần rebuild cho query mặc định; KPI cache vẫn hiển thị trong lúc rebuild.
2. Mount với cache `empty` tự gọi rebuild mà không cần tương tác người dùng.
3. Mount khi có build đang chạy không gọi rebuild trùng.
4. Lần tải cache thất bại không kích hoạt rebuild; nút **Thử lại** có thể chạy lại chuỗi khởi tạo.
5. Rebuild thất bại khi đã có KPI giữ lại KPI và hiển thị cảnh báo; không có KPI thì hiển thị lỗi có thể thử lại.
6. Áp dụng bộ lọc hoặc unmount trong khi khởi tạo vô hiệu hóa/hủy lượt tự tính cũ; không để kết quả cũ ghi đè state mới.
7. Khi `canLoadData` là `false`, không gọi rebuild và giữ hành vi không tải dữ liệu hiện có.
8. Kiểm tra bố cục ở mobile (`<=768px`), tablet (`769–1024px`) và desktop (`>=1025px`), đặc biệt trạng thái tiến trình và KPI cache.
9. Chạy test báo cáo liên quan và kiểm tra biên dịch TypeScript/SPFx trước khi bàn giao.

## Ngoài phạm vi

- Không thêm polling để tự tải lại sau khi người dùng khác hoàn thành build.
- Không tạo TTL hoặc chính sách cache mới.
- Không tự rebuild mỗi khi bộ lọc được áp dụng.
- Không thay đổi công thức tính KPI hoặc quyền truy cập báo cáo.
