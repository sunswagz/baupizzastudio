import { env } from './env';
export function authorized(request: Request) {
  return request.headers.get('authorization') === `Bearer ${env.CRON_SECRET}`;
}
