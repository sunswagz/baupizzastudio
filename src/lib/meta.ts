import { getEnv } from "./env";

export async function publishPhotoPost(input: { caption: string; imageUrl: string }) {
  const env = getEnv();
  const endpoint = `https://graph.facebook.com/${env.META_GRAPH_VERSION}/${env.META_PAGE_ID}/photos`;
  const body = new URLSearchParams({
    url: input.imageUrl,
    caption: input.caption,
    access_token: env.META_PAGE_ACCESS_TOKEN,
  });
  const response = await fetch(endpoint, { method: "POST", body, cache: "no-store" });
  const data = await response.json();
  if (!response.ok || data.error) {
    throw new Error(data.error?.message || `Meta API error (${response.status})`);
  }
  return data as { id?: string; post_id?: string };
}