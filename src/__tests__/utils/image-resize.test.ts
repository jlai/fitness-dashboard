import { fitWithin } from "@/utils/image-resize";

describe("fitWithin", () => {
  it("downscales the larger side to the maximum", () => {
    expect(fitWithin(4320, 2160, 2160)).toEqual({ width: 2160, height: 1080 });
    expect(fitWithin(1000, 4000, 2160)).toEqual({ width: 540, height: 2160 });
  });

  it("never upscales", () => {
    expect(fitWithin(800, 600, 2160)).toEqual({ width: 800, height: 600 });
  });
});
