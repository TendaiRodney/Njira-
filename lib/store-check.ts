// Compile-time check that the Postgres store offers every function of the JSON store with compatible types.
import type * as json from "./store-json.ts";
import type * as pg from "./store-pg.ts";
type Fns<T> = { [K in keyof T as T[K] extends (...a: any[]) => any ? K : never]: T[K] };
type PgMatchesJson = { [K in keyof Fns<typeof json>]: K extends keyof typeof pg ? ((typeof pg)[K] extends (typeof json)[K] ? true : K) : K };
export const storeCheck: Record<keyof Fns<typeof json>, true> = null as unknown as PgMatchesJson;
