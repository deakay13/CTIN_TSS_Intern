import {
  FRM_RESPONSIVE_CHECKPOINTS,
  FRM_RESPONSIVE_QUERIES,
} from "@features/dynamicForms/components/responsiveContract";

describe("FRM responsive contract", () => {
  it("defines the approved mobile, tablet, and desktop boundaries", () => {
    expect(FRM_RESPONSIVE_QUERIES).toEqual({
      mobile: "(max-width: 768px)",
      tablet: "(min-width: 769px) and (max-width: 1024px)",
      desktop: "(min-width: 1025px)",
    });
  });

  it("includes the required verification widths", () => {
    expect(FRM_RESPONSIVE_CHECKPOINTS.mobile).toEqual([320, 768]);
    expect(FRM_RESPONSIVE_CHECKPOINTS.tablet).toEqual([769, 1024]);
    expect(FRM_RESPONSIVE_CHECKPOINTS.desktop).toEqual([1025, 1440]);
  });
});
