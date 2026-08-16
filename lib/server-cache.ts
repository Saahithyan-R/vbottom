import "server-only";
import { unstable_cache } from "next/cache";

const CACHE_SCHEMA_VERSION = "v2";

export const CACHE_TAGS = {
  academic: "vbottom-academic-data",
  calendar: "vbottom-calendar-data",
  userData: "vbottom-user-data",
} as const;

export function ownerCacheTag(tag: string, userId: string) {
  return `${tag}:${userId}`;
}

const isoInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

function reviveDates(_key: string, value: unknown) {
  return typeof value === "string" && isoInstant.test(value) ? new Date(value) : value;
}

function cacheKeyPart(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (value === undefined) return "undefined";
  return JSON.stringify(value);
}

export function cachedJson<Args extends [string, ...unknown[]], Result>(
  key: string,
  tags: string[],
  loader: (...args: Args) => Promise<Result>,
) {
  return async (...args: Args): Promise<Result> => {
    const [userId] = args;
    const cached = unstable_cache(
      async () => JSON.stringify(await loader(...args)),
      [CACHE_SCHEMA_VERSION, key, ...args.map(cacheKeyPart)],
      { tags: tags.map((tag) => ownerCacheTag(tag, userId)), revalidate: false },
    );
    return JSON.parse(await cached(), reviveDates) as Result;
  };
}
