import { isDarkColor, isHexColor } from "@/utils/colors";

describe("colors", () => {
  it("accepts only #rrggbb values", () => {
    expect(isHexColor("#a1B2c3")).toBe(true);
    expect(isHexColor("#fff")).toBe(false);
    expect(isHexColor("red")).toBe(false);
    expect(isHexColor("#12345g")).toBe(false);
    expect(isHexColor(undefined)).toBe(false);
  });

  it("detects dark colors", () => {
    expect(isDarkColor("#000000")).toBe(true);
    expect(isDarkColor("#14213d")).toBe(true);
    expect(isDarkColor("#ffffff")).toBe(false);
    expect(isDarkColor("#fff8e1")).toBe(false);
  });
});
