import { describe, expect, it } from "vitest";
import { normalizePrintableHeaderValue } from "../src/runtime-platform-headers.js";

describe("normalizePrintableHeaderValue", () => {
  it("只保留非空可打印的 header", () => {
    expect(normalizePrintableHeaderValue(" en-US ")).toBe("en-US");
    expect(normalizePrintableHeaderValue(" ")).toBeUndefined();
    expect(normalizePrintableHeaderValue("bad\r\nvalue")).toBeUndefined();
  });
});
