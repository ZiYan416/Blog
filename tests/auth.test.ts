import { describe, expect, it } from "vitest";
import { buildAuthCallbackUrl, getSafeRedirectPath, studioDestination } from "../src/lib/auth";
import { getLoginRedirect } from "../src/lib/admin-data";

describe("getSafeRedirectPath", () => {
  it("accepts local paths and preserves query strings", () => {
    expect(getSafeRedirectPath("/post?page=2")).toBe("/post?page=2");
  });

  it.each([
    "https://example.com",
    "//example.com",
    "/post/..//example.com",
    "javascript:alert(1)",
    "/auth/callback?next=/dashboard",
    "/auth/success",
  ])("rejects unsafe redirect %s", (value) => {
    expect(getSafeRedirectPath(value)).toBe("/dashboard");
  });
});

describe("studio sign-in", () => {
  it("keeps editorial deep links through login and the provider callback", () => {
    const next = "/admin/sections?kind=gallery&id=new";
    const origin = "https://blog.suzijay.com";
    const login = new URL(getLoginRedirect(next), origin);
    expect(login.pathname).toBe("/auth/login");
    const callback = new URL(buildAuthCallbackUrl(origin, studioDestination(login.searchParams.get("next"))));
    expect(callback.origin).toBe(origin);
    expect(callback.pathname).toBe("/auth/callback");
    expect(callback.searchParams.get("next")).toBe(next);
    expect(studioDestination("/dashboard/posts?view=history")).toBe("/dashboard/posts?view=history");
  });

  it("keeps visitor sign-in separate and limits studio links to management pages", () => {
    expect(getLoginRedirect("/profile")).toBe("/?next=%2Fprofile");
    for (const target of ["/post", "/profile", "/administer", "/dashboard-old", "/auth/login", "//example.com"]) {
      expect(studioDestination(target)).toBe("/dashboard");
    }
  });
});
