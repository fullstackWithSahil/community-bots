import { describe, it, expect } from "vitest";
import { add, greet } from "../src/index";

describe("Utility functions", () => {
  it("should add two numbers", () => {
    expect(add(2, 3)).toBe(5);
  });

  it("should greet a user", () => {
    expect(greet("Sahil")).toBe("Hello, Sahil!");
  });

  it("should handle negative numbers", () => {
    expect(add(-5, 3)).toBe(-2);
  });
});