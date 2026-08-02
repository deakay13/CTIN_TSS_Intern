# Checklist rollout — Xem trước Phân quyền RBAC

## Điều kiện trước khi bật cho người dùng

- [ ] Xác minh internal field name của `TSS_PermissionActions`, `TSS_PermissionSetActions`, `TSS_PermissionAssignments`, `TSS_Employees` và `TSS_TeamMembers` tại site đích.
- [ ] Tạo và kích hoạt action `adm.permission.view` trong `TSS_PermissionActions`.
- [ ] Map `adm.permission.view` cho `ADM_SYS_ADMIN` và các Permission Set được phê duyệt để tra cứu quyền.
- [ ] Xác nhận có ít nhất một assignment đang hoạt động cho `ADM_SYS_ADMIN` trước khi ngừng dựa vào Site Collection Admin bootstrap.
- [ ] Xác minh `TSS_Employees.FullName` và `Email`; `FullName` phải được đồng bộ từ `LST_Employees.Title` của HRM.
- [ ] Xác minh `TSS_TeamMembers.EmployeeId` là Person/Lookup đúng internal field và query `EmployeeId/EMail` cho kết quả mong đợi.

## Giới hạn chấp nhận được

- [ ] Chấp nhận M365 Group hiển thị cảnh báo “chưa thể xác minh” và action có assignment M365 liên quan là `Không xác định`.
- [ ] Không cấu hình Graph permission, tenant consent, secret hoặc token trong rollout này.
- [ ] Không có Ticket/Project/Customer entity adapter trong production registry.

## Nghiệm thu thủ công

| Kích thước | Trình duyệt | User trực tiếp | SupportTeam | M365 warning | Viewer bị từ chối | Kết quả |
| --- | --- | --- | --- | --- | --- | --- |
| 375px |  |  |  |  |  |  |
| 900px |  |  |  |  |  |  |
| 1440px |  |  |  |  |  |  |

Kiểm tra thêm: target inactive vẫn được audit kèm cảnh báo; source drawer hiển thị principal, Permission Set, scope và issue thực; đóng drawer trả focus về nút đã mở.
