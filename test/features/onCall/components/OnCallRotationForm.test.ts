import * as React from "react";
import { act, create } from "react-test-renderer";

import { OnCallRotationForm } from "@features/onCall/components/OnCallRotationForm";

describe("OnCallRotationForm", () => {
  it("submits a typed rotation draft without selecting a fixed engineer", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(OnCallRotationForm, { onSubmit })); });
    const fields: ReadonlyArray<[string, string]> = [
      ["Bắt đầu", "2026-08-01T00:00"],
      ["Kết thúc", "2026-08-08T00:00"],
      ["Email kỹ sư chính", "primary@example.test"],
      ["Tên kỹ sư chính", "Primary engineer"],
    ];

    for (const [label, value] of fields) {
      await act(async () => renderer!.root.findByProps({ "aria-label": label }).props.onChange({ target: { value } }));
    }
    await act(async () => renderer!.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      region: "North",
      primary: { email: "primary@example.test", displayName: "Primary engineer" },
    }));
  });
});
