---
title: "Tự tính lại báo cáo khi áp dụng bộ lọc thay đổi"
date: 2026-08-13
status: pending-spec-review
---

# Thiết kế: Tự tính lại báo cáo khi áp dụng bộ lọc thay đổi

## Mục tiêu

Khi người dùng chọn khoảng thời gian hoặc điều kiện lọc mới rồi bấm **Áp dụng**, Dashboard sẽ tự tính lại báo cáo theo truy vấn đó. Người dùng không cần bấm tiếp nút **Làm mới**.

Nút **Làm mới** vẫn được giữ để người dùng chủ động cập nhật số liệu nguồn khi đang xem cùng một bộ lọc.

## Phạm vi và quyết định

- Chỉ kích hoạt lượt tính tự động khi truy vấn chuẩn hóa khác với `appliedQuery` hiện tại.
- Nếu người dùng bấm **Áp dụng** mà không thay đổi bộ lọc, đóng panel như hiện tại; không tải cache và không tính lại.
- Với truy vấn mới, ViewModel xác thực các lựa chọn bộ lọc như hiện tại, cập nhật `draftQuery` và `appliedQuery`, sau đó gọi use case rebuild đang có.
- Không thay đổi công thức KPI, RBAC, Service, Repository, cache schema, hoặc SharePoint query.
- Không chỉnh sửa `src/core` và không bổ sung dependency.

## Luồng dữ liệu

```text
Người dùng bấm "Áp dụng"
    -> chuẩn hóa và xác thực bộ lọc
    -> truy vấn không đổi: đóng panel, không gọi dữ liệu
    -> truy vấn thay đổi: cập nhật truy vấn áp dụng
        -> hủy lượt tải/tính cũ nếu có
        -> tính lại báo cáo theo truy vấn mới
        -> hiển thị tiến trình, sau đó KPI mới hoặc lỗi/cảnh báo hiện có
```

`useReportDashboardVM` tiếp tục là nơi điều phối state và workflow. `ReportFilterPanel` chỉ gọi lệnh `apply()` rồi đóng panel, không đưa logic tính toán vào React component.

## Trải nghiệm và trạng thái

- Trong lúc tính lại, nút **Áp dụng** bị vô hiệu hóa theo `isApplying`; Dashboard dùng trạng thái tiến trình hiện có.
- Nếu có KPI cũ, chúng vẫn hiển thị trong lúc lượt tính mới chạy; khi hoàn tất, chúng được thay bởi KPI của bộ lọc mới.
- Nếu tính lại thất bại, giữ cách hiển thị lỗi/cảnh báo hiện có của Dashboard.
- Các nhãn UI vẫn dùng tiếng Việt; trạng thái có văn bản mô tả, không chỉ dựa vào màu sắc.

## Thay đổi dự kiến

- `src/features/reporting/viewmodels/useReportDashboardVM.ts`: nhận biết truy vấn thay đổi và điều phối rebuild sau khi áp dụng thành công.
- `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`: kiểm tra một lượt rebuild cho truy vấn thay đổi, không rebuild khi truy vấn không đổi, và bảo toàn an toàn race/cancel.
- Có thể cập nhật test component nếu interface hoặc trạng thái nút cần được phản ánh; không dự kiến thay đổi UI markup.

## Tiêu chí chấp nhận

1. Áp dụng một bộ lọc hoặc khoảng ngày khác gọi đúng một lượt rebuild với truy vấn mới.
2. Áp dụng lại truy vấn không đổi không gọi `dashboard.load` hoặc `rebuild`.
3. Trong khi tự tính, request cũ không được ghi đè kết quả của truy vấn mới.
4. Lỗi và hủy vẫn giữ KPI trước đó hoặc trạng thái lỗi hiện có một cách nhất quán.
5. Nút **Làm mới** vẫn tính lại `appliedQuery` hiện tại khi người dùng chủ động bấm.
6. Các test ViewModel báo cáo liên quan và kiểm tra TypeScript/bundle đều chạy thành công.

## Kiểm thử

- Chạy test tập trung cho `useReportDashboardVM`.
- Chạy test trang Dashboard nếu fixture trạng thái bị ảnh hưởng.
- Chạy `npx gulp bundle`, `git diff --check`, và kiểm tra worktree, không stage hay commit.
- Smoke test ở mobile, tablet và desktop để xác nhận panel đóng và trạng thái tiến trình vẫn đọc được.

## Ngoài phạm vi

- Không bỏ nút **Làm mới**.
- Không tự động tính lại theo từng thay đổi input khi panel còn mở.
- Không thêm polling, TTL cache, hoặc thay đổi dữ liệu lưu trữ.
