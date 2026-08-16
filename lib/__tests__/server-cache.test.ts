import { describe, expect, it, vi } from "vitest";

const cacheCalls = vi.hoisted(() => [] as Array<{ keyParts: string[]; tags?: string[] }>);
vi.mock("next/cache", () => ({
  unstable_cache: (loader: () => Promise<string>, keyParts: string[], options?: { tags?: string[] }) => {
    cacheCalls.push({ keyParts, tags: options?.tags });
    return loader;
  },
}));

import { CACHE_TAGS, cachedJson, ownerCacheTag } from "../server-cache";

describe("owner-keyed server cache tags", () => {
  it("produces separate invalidation tags for different users", () => {
    expect(ownerCacheTag(CACHE_TAGS.academic, "user-a")).not.toBe(ownerCacheTag(CACHE_TAGS.academic, "user-b"));
    expect(ownerCacheTag(CACHE_TAGS.userData, "user-a")).toBe("vbottom-user-data:user-a");
  });

  it("includes the owner in both cache identity and invalidation tags", async () => {
    cacheCalls.length = 0;
    const load = cachedJson("dashboard", [CACHE_TAGS.academic], async (userId: string) => ({ userId }));
    await load("user-a");
    await load("user-b");
    expect(cacheCalls).toHaveLength(2);
    expect(cacheCalls[0].keyParts).not.toEqual(cacheCalls[1].keyParts);
    expect(cacheCalls[0].tags).toEqual([ownerCacheTag(CACHE_TAGS.academic, "user-a")]);
    expect(cacheCalls[1].tags).toEqual([ownerCacheTag(CACHE_TAGS.academic, "user-b")]);
  });
});
