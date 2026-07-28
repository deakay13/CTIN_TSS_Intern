# CTIN Ticket Support System (TSS/TMS) — SRS v2.0 hợp nhất cho AI

**Phiên bản tài liệu:** 2.0

**Ngày tổng hợp:** 2026-07-28

**Mục đích:** Nguồn ngữ cảnh chuẩn cho AI hỗ trợ phát triển và review code theo yêu cầu mục tiêu của TSS/TMS.

<a id="ai-reading-guide"></a>

## 0. Hướng dẫn đọc dành cho AI

Tài liệu này là bản hợp nhất đã biên tập từ tám SRS v2.0. Khi phân tích hoặc sinh code:

1. Xem phần Ngữ cảnh nhanh, Kiến trúc, Actor/RBAC và Vòng đời là nền chung.
2. Tra cứu hành vi chi tiết theo mã `FR`, ràng buộc theo mã `BR` và kịch bản theo mã `FL`.
3. Không suy ra rằng source code hiện tại đã triển khai đầy đủ tài liệu này.
4. `MUST` là yêu cầu bắt buộc; `SHOULD` là khuyến nghị mạnh; `MAY` là tùy chọn được phép.
5. Nội dung gắn nhãn `Suy ra` là điều kiện nghiệm thu được tổng hợp từ requirement/rule/flow, không phải yêu cầu mới.
6. SRS cấp hệ thống chi phối phạm vi, kiến trúc, interface và NFR; SRS cấp feature chi phối hành vi chi tiết trong module.
7. Khi hai nguồn mâu thuẫn, không tự chọn âm thầm; kiểm tra mục Xung đột nguồn.

### 0.1. Nguồn chuẩn

Thư mục nguồn: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS`

| Mức | Mã | Tài liệu nguồn | Phạm vi |
| --- | --- | --- | --- |
| System | TSS | `0.20260728-SL_SRS-TSS-v2.0.md` | Phạm vi, kiến trúc, actor, interface, NFR |
| Feature | ADM | `1.20260728-FL_SRS-ADM-v2.0.md` | Quản trị, nhóm hỗ trợ, routing, RBAC |
| Feature | MDM | `2.20260728-FL_SRS-MDM-v2.0.md` | Customer, Project, Device, Serial Number |
| Feature | SLA | `3.20260728-FL_SRS-SLA-v2.0.md` | SLA Definition, calendar, deadline, event |
| Feature | TKT | `4.20260728-FL_SRS-TKT-v2.0.md` | Vòng đời Ticket và Worklog |
| Feature | INT | `5.20260728-FL_SRS-INT-v2.0.md` | Email/Chat/Hotline Intake |
| Feature | FRM | `6.20260728-FL_SRS-FRM-v2.0.md` | Dynamic Form và notification template |
| Feature | REP | `7.20260728-FL_SRS-REP-v2.0.md` | Dashboard, KPI, báo cáo và export |

Metadata chuyển đổi Excel, merged-cell mapping, tọa độ ô và dòng trống không phải nội dung chuẩn.

### 0.2. Inventory yêu cầu

| Module | Functional Requirements | Business Rules | Business Flows |
| --- | ---: | ---: | ---: |
| ADM | 10 | 9 | 5 |
| MDM | 10 | 9 | 5 |
| SLA | 10 | 9 | 5 |
| FRM | 10 | 9 | 5 |
| TKT | 10 | 9 | 5 |
| INT | 10 | 9 | 5 |
| REP | 10 | 9 | 5 |
| **Tổng** | **70 FR** | **63 BR** | **35 Flow** |

### 0.3. Mục lục

- [1. Ngữ cảnh nhanh](#quick-context)
- [2. Tổng quan nghiệp vụ](#business-overview)
- [3. Kiến trúc và ranh giới hệ thống](#system-architecture)
- [4. Actor, RBAC và Data Scope](#actors-rbac)
- [5. Vòng đời nghiệp vụ xuyên suốt](#end-to-end-lifecycle)
- [6. ADM — Quản trị và RBAC](#module-adm)
- [7. MDM — Customer, Project và Device](#module-mdm)
- [8. SLA — Quản lý cam kết dịch vụ](#module-sla)
- [9. FRM — Dynamic Form và Template](#module-frm)
- [10. TKT — Vòng đời Ticket](#module-tkt)
- [11. INT — Email, Chat và Hotline Intake](#module-int)
- [12. REP — Dashboard và Báo cáo](#module-rep)
- [13. Mô hình dữ liệu hợp nhất](#unified-data-model)
- [14. Yêu cầu phi chức năng](#non-functional-requirements)
- [15. Truy vết và bản đồ nguồn](#traceability)

<a id="quick-context"></a>

## 1. Ngữ cảnh nhanh

<a id="business-overview"></a>

## 2. Tổng quan nghiệp vụ

<a id="system-architecture"></a>

## 3. Kiến trúc và ranh giới hệ thống

<a id="actors-rbac"></a>

## 4. Actor, RBAC và Data Scope

<a id="end-to-end-lifecycle"></a>

## 5. Vòng đời nghiệp vụ xuyên suốt

<a id="module-adm"></a>

## 6. ADM — Quản trị và RBAC

<a id="module-mdm"></a>

## 7. MDM — Customer, Project và Device

<a id="module-sla"></a>

## 8. SLA — Quản lý cam kết dịch vụ

<a id="module-frm"></a>

## 9. FRM — Dynamic Form và Template

<a id="module-tkt"></a>

## 10. TKT — Vòng đời Ticket

<a id="module-int"></a>

## 11. INT — Email, Chat và Hotline Intake

<a id="module-rep"></a>

## 12. REP — Dashboard và Báo cáo

<a id="unified-data-model"></a>

## 13. Mô hình dữ liệu hợp nhất

<a id="non-functional-requirements"></a>

## 14. Yêu cầu phi chức năng

<a id="traceability"></a>

## 15. Truy vết và bản đồ nguồn
