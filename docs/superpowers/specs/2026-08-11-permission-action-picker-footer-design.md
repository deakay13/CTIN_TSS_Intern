# Permission Action Picker Footer Design

## Problem

The “Gán Mã Hành động” side panel changes the parent permission-set draft immediately but exposes no confirmation or cancellation actions. The only persistence button is hidden behind the panel, so users cannot tell whether closing the panel keeps, saves, or discards their checkbox changes.

## Approved design

- Extract the action picker from the oversized `PermissionCatalogModal` into a focused `PermissionActionPickerPanel` component.
- The picker owns a local draft initialized from the parent permission-set selection whenever it opens.
- Checkbox and category “Chọn tất cả” actions update only the local draft.
- A fixed footer contains `Hủy thay đổi` and `Áp dụng lựa chọn`.
- `Hủy thay đổi`, the header close button, Escape, and overlay dismissal close the picker without changing the parent form.
- `Áp dụng lựa chọn` sends a unique, order-preserving action-code array to the parent and closes the picker.
- The existing outer `Cập nhật Tập quyền` / `Lưu Tập quyền` action remains the only operation that calls the repository and persists to SharePoint.
- Preserve category order, checkbox labels, select-all behavior, fullscreen support, empty state, and mobile behavior.

## Considered approaches

1. **Local picker draft with explicit Apply/Cancel (selected):** makes dismissal safe, keeps persistence ordering intact, and creates a testable boundary.
2. **Add footer buttons while continuing to mutate parent state immediately:** smaller diff but “Hủy” would require snapshot/rollback logic in the already oversized modal and remains easy to regress.
3. **Persist directly from the side panel:** reduces one click but bypasses validation of the permission-set form and creates a second repository mutation path.

## Verification

- Component tests prove Apply publishes the draft and Cancel/X do not publish it.
- Component tests prove existing values initialize correctly and category select-all remains available.
- Run focused support-access tests, production build, change inspector, and diff checks.
- Run desktop/tablet/mobile visual smoke tests when Workbench browser access is available.

