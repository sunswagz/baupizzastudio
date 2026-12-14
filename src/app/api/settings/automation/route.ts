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

async function writeSetting(key: string, value: string) {
  const configPath = process.env.BAU_CONFIG_PATH || path.join(process.cwd(), ".env.local");
  let raw = "";
  try { raw = await fs.readFile(configPath, "utf8"); } catch { raw = ""; }
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const escaped = value.replace(/[\r\n]/g, "");
  const re = new RegExp("^\\s*(?:export\\s+)?" + key + "\\s*=.*$");
  const index = lines.findIndex(line => re.test(line));
  if (index >= 0) lines[index] = key + "=" + escaped;
  else lines.push(key + "=" + escaped);
  await fs.mkdir(path.dirname(configPath), { recursive: true });
  await fs.writeFile(configPath, lines.join("\n").replace(/\n*$/, "\n"), { encoding: "utf8", mode: 0o600 });
}

export async function GET(req: Request) {
  if (!localOnly(req)) return NextResponse.json({ error: "Local desktop only." }, { status: 403 });
  try {
    const env = getEnv();
    return NextResponse.json({ enabled: env.AUTO_PUBLISH === "true", tokenConfigured: !!env.META_PAGE_ACCESS_TOKEN });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Cấu hình chưa đầy đủ." }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!localOnly(req)) return NextResponse.json({ error: "Local desktop only." }, { status: 403 });
  try {
    const body = await req.json();
    const env = getEnv();
    const enabled = body?.enabled === true;
    if (enabled) {
      if (!env.META_PAGE_ID || !env.META_PAGE_ACCESS_TOKEN) {
        return NextResponse.json({ error: "Hãy xác minh và lưu Page Access Token trong phần Kết nối Fanpage trước." }, { status: 400 });
      }
      const url = new URL(`https://graph.facebook.com/${env.META_GRAPH_VERSION}/${encodeURIComponent(env.META_PAGE_ID)}`);
      url.searchParams.set("fields", "id,name");
      url.searchParams.set("access_token", env.META_PAGE_ACCESS_TOKEN);
      const response = await fetch(url, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || data.error || String(data.id) !== env.META_PAGE_ID) {
        return NextResponse.json({ error: data.error?.message || "Meta không xác minh được Page token hiện tại. Chưa bật tự động." }, { status: 400 });
      }
    }
    await writeSetting("AUTO_PUBLISH", enabled ? "true" : "false");
    env.AUTO_PUBLISH = enabled ? "true" : "false";
    process.env.AUTO_PUBLISH = env.AUTO_PUBLISH;
    return NextResponse.json({ ok: true, enabled, message: enabled ? "Đã bật đăng tự động." : "Đã tạm dừng đăng tự động." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Không lưu được chế độ tự động." }, { status: 500 });
  }
}
