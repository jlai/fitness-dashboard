import { parseBackgroundImages } from "@/config/background-images";

describe("parseBackgroundImages", () => {
  it("keeps valid entries and defaults tags", () => {
    expect(
      parseBackgroundImages([
        {
          id: "forest",
          url: "https://example.com/forest.jpg",
          tags: ["nature"],
        },
        { id: "city", url: "/images/city.jpg" },
      ]),
    ).toEqual([
      expect.objectContaining({ id: "forest", tags: ["nature"] }),
      expect.objectContaining({
        id: "city",
        url: "/images/city.jpg",
        tags: [],
      }),
    ]);
  });

  it("drops invalid ids, unsafe urls and duplicates", () => {
    const images = parseBackgroundImages([
      { id: "Bad Id", url: "https://example.com/a.jpg" },
      { id: "js", url: "javascript:alert(1)" },
      { id: "data", url: "data:image/png;base64,AAAA" },
      { id: "proto-relative", url: "//evil.example.com/a.jpg" },
      { id: "ok", url: "https://example.com/ok.jpg" },
      { id: "ok", url: "https://example.com/dupe.jpg" },
    ]);

    expect(images.map((image) => image.id)).toEqual(["ok"]);
    expect(images[0].url).toBe("https://example.com/ok.jpg");
  });

  it("returns an empty list for non-array input", () => {
    expect(parseBackgroundImages({ id: "x" })).toEqual([]);
  });
});

describe("reserved custom id", () => {
  it("rejects a remote image using the custom id", () => {
    expect(
      parseBackgroundImages([{ id: "custom", url: "/a.jpg", tags: [] }]),
    ).toEqual([]);
  });
});
