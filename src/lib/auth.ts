import { getEnv } from "./env";

export function authorized(request: Request) {
  const secret = getEnv().CRON_SECRET;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}