import { describe, it, expect } from "vitest";
import { isAuthorized } from "../src/auth";

const req = (auth?: string) =>
  new Request("https://x.test/", { headers: auth ? { Authorization: auth } : {} });

describe("isAuthorized", () => {
  it("accepts the correct password", () => {
    expect(isAuthorized(req("Bearer secret"), "secret")).toBe(true);
  });
  it("rejects a wrong password", () => {
    expect(isAuthorized(req("Bearer nope"), "secret")).toBe(false);
  });
  it("rejects a missing header", () => {
    expect(isAuthorized(req(), "secret")).toBe(false);
  });
  it("rejects when configured password is empty", () => {
    expect(isAuthorized(req("Bearer "), "")).toBe(false);
    expect(isAuthorized(req(), "")).toBe(false);
  });
});
