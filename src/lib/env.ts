import { z } from "zod";

/**
 * Environment variables are validated lazily. Next.js imports route modules while
 * collecting build metadata; importing this module must never require production
 * secrets to be present. Call getEnv() from request handlers / runtime services.
 */
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_MODEL: z.string().default("gpt-4.1-mini"),
  META_GRAPH_VERSION: z.string().default("v27.0"),
  META_PAGE_ID: z.string().min(1),
  META_PAGE_ACCESS_TOKEN: z.string().min(1),
  CRON_SECRET: z.string().min(24),
  AUTO_PUBLISH: z.enum(["true", "false"]).default("false"),
  BRAND_FACTS: z.string().default("{}"),
});

export type AppEnv = z.infer<typeof schema>;

let cachedEnv: AppEnv | undefined;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    // Defaults only apply to non-secret switches. Never synthesize credentials.
    const runtimeInput = {
      ...process.env,
      AUTO_PUBLISH: process.env.AUTO_PUBLISH || "false",
      OPENAI_MODEL: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      META_GRAPH_VERSION: process.env.META_GRAPH_VERSION || "v27.0",
      BRAND_FACTS: process.env.BRAND_FACTS || "{}",
    };
    const parsed = schema.safeParse(runtimeInput);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
      throw new Error(`Cấu hình ứng dụng chưa đầy đủ hoặc không hợp lệ: ${details}`);
    }
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

/** Runtime accessor retained for existing route/service code. */
export const env = new Proxy({} as AppEnv, {
  get(_target, property: keyof AppEnv) {
    return getEnv()[property];
  },
  set(_target, property: keyof AppEnv, value) {
    // Re-validate after runtime writes (e.g. changing AUTO_PUBLISH in settings).
    process.env[property as string] = String(value);
    cachedEnv = undefined;
    return true;
  },
});

export function getBrandFacts(): Record<string, unknown> {
  const raw = getEnv().BRAND_FACTS;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    throw new Error("BRAND_FACTS phải là JSON object hợp lệ.");
  }
}

/** Kept as a lazy proxy so existing brandFacts reads remain runtime-only. */
export const brandFacts = new Proxy({} as Record<string, unknown>, {
  get(_target, property) {
    return getBrandFacts()[String(property)];
  },
  ownKeys() {
    return Reflect.ownKeys(getBrandFacts());
  },
  getOwnPropertyDescriptor(_target, property) {
    const facts = getBrandFacts();
    if (!(property in facts)) return undefined;
    return { configurable: true, enumerable: true, value: facts[property as string] };
  },
});
