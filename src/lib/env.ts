import { z } from 'zod';

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_MODEL: z.string().default('gpt-4.1-mini'),
  META_GRAPH_VERSION: z.string().default('v27.0'),
  META_PAGE_ID: z.string().min(1),
  META_PAGE_ACCESS_TOKEN: z.string().min(1),
  CRON_SECRET: z.string().min(24),
  AUTO_PUBLISH: z.enum(['true','false']).default('false'),
  BRAND_FACTS: z.string().default('{}')
});
export const env = schema.parse(process.env);
export const brandFacts = JSON.parse(env.BRAND_FACTS) as Record<string, unknown>;
