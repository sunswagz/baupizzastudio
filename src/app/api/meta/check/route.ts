import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function localOnly(req: Request) {
  const host = req.headers.get("host") || "";
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
}

async function persistMetaConfig(pageId: string, pageToken: string) {
  const configPath = process.env.BAU_CONFIG_PATH || path.join(process.cwd(), ".env.local");
  let raw = "";
  try { raw = await fs.readFile(configPath, "utf8"); } catch { raw = ""; }
  const updates: Record<string, string> = {
    META_PAGE_ID: pageId,
    META_PAGE_ACCESS_TOKEN: pageToken
  };
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  for (const [key, value] of Object.entries(updates)) {
    const escaped = value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "");
    const re = new RegExp("^\\s*(?:export\\s+)?" + key + "\\s*=.*$");
    const index = lines.findIndex(line => re.test(line));
    if (index >= 0) lines[index] = key + "=" + escaped;
    else lines.push(key + "=" + escaped);
  }
  await fs.mkdir(path.dirname(configPath), { recursive: true });
  await fs.writeFile(configPath, lines.join("\n").replace(/\n*$/, "\n"), { encoding: "utf8", mode: 0o600 });
  const env = getEnv();
  env.META_PAGE_ID = pageId;
  env.META_PAGE_ACCESS_TOKEN = pageToken;
  process.env.META_PAGE_ID = pageId;
  process.env.META_PAGE_ACCESS_TOKEN = pageToken;
}

export async function POST(req: Request) {
  if (!localOnly(req)) return NextResponse.json({ error: "Chỉ cho phép kiểm tra Meta từ ứng dụng Desktop trên máy này." }, { status: 403 });
  try {
    const env = getEnv();
    const { pageId, pageToken } = await req.json();
    if (!/^\d{5,30}$/.test(String(pageId || "")) || typeof pageToken !== "string" || pageToken.length < 20) {
      return NextResponse.json({ error: "Page ID hoặc Page Access Token không hợp lệ." }, { status: 400 });
    }
    const url = new URL(`https://graph.facebook.com/${env.META_GRAPH_VERSION}/${encodeURIComponent(pageId)}`);
    url.searchParams.set("fields", "id,name");
    url.searchParams.set("access_token", pageToken);
    const response = await fetch(url, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || data.error) return NextResponse.json({ error: data.error?.message || "Meta từ chối token/Page ID." }, { status: 400 });
    if (String(data.id) !== String(pageId)) return NextResponse.json({ error: "Token không truy cập đúng Fanpage đã nhập." }, { status: 400 });
    await persistMetaConfig(String(pageId), pageToken);
    return NextResponse.json({ ok: true, saved: true, page: { id: data.id, name: data.name }, message: "Token đã được xác minh và lưu vào cấu hình Desktop. Các lần đăng tiếp theo sẽ dùng token này." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Không thể lưu cấu hình Meta." }, { status: 500 });
  }
}
