# REP — Independent Worktree Design

> **Date:** 2026-07-31<br>
> **Status:** Approved and applied for workspace isolation<br>
> **Scope:** Git/workspace boundary only; no REP product behavior

## 1. Purpose

Cho phép ADM và REP phát triển song song mà REP không kế thừa các commit hoặc
thay đổi chưa commit của `feature/adm-rbac-routing`.

## 2. Workspace Boundary

| Workspace | Branch | Base/purpose |
| --- | --- | --- |
| `C:\Users\ASUS\Documents\company-project\ctin-tss` | `feature/adm-rbac-routing` | Tiếp tục ADM; giữ nguyên dirty state hiện tại |
| `C:\Users\ASUS\Documents\company-project\ctin-tss-rep` | `feature/rep-contract-foundation` | REP độc lập từ `dev@54225e2` |

Hai worktree dùng chung Git object database nhưng có index và working tree
riêng. Không switch branch của worktree ADM để làm REP.

## 3. Bootstrap Content

Worktree REP chỉ nhận từ nhánh ADM:

- REP phased roadmap;
- REP-0 contract foundation design;
- REP-1, REP-2A, REP-2B, REP-2C, REP-3 và REP-4 design;
- REP-0 implementation plan hiện có để review/regenerate theo design.

Không chuyển:

- source ADM;
- test ADM;
- `.env` hoặc `.env.staging` thay đổi của ADM;
- runtime/composition thay đổi của ADM;
- TKT design hoặc source ngoài nhu cầu REP.

## 4. Delivery Boundary

- REP-0 là prerequisite và tạo REP-owned contracts, ports, policies, fixtures
  và mock adapters.
- Sau REP-0, REP-1, REP-2A, REP-2B, REP-2C và REP-3 có thể tách thành các
  worktree/branch con từ cùng REP-0 baseline.
- Các phase này không import implementation nội bộ của ADM/TKT/SLA/MDM/FRM.
- REP-4 là integration gate; chỉ tại đây mới nối adapter thật sau khi dependency
  branch tương ứng đã merge hoặc cung cấp public contract ổn định.
- Branch REP nhắm merge độc lập vào `dev`; không nhắm vào nhánh ADM.

## 5. Change And Git Rules

- Không sửa worktree ADM từ task REP.
- Không mang commit ADM sang REP bằng merge/cherry-pick.
- Tài liệu REP được copy theo path, không cherry-pick commit hỗn hợp ADM.
- Không tự stage, commit, push, rebase, merge hoặc tạo PR.
- Nếu shared runtime/composition gây conflict, giữ thay đổi đó cho REP-4 sau
  khi dependency đã tích hợp.

## 6. Readiness Gate

Worktree REP sẵn sàng cho planning/implementation khi:

- branch/base/path đúng như mục 2;
- chỉ có tài liệu bootstrap REP ở dirty state;
- dependency đã cài theo lockfile mà không đổi lockfile;
- baseline test được chạy và kết quả được ghi nhận;
- người dùng review design note và quyết định phase REP bắt đầu.

