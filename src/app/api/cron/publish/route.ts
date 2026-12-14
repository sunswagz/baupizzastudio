import { NextResponse } from "next/server";
import { authorized } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { publishPhotoPost } from "@/lib/meta";
import { getEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (getEnv().AUTO_PUBLISH !== "true") {
    return NextResponse.json({ ok: true, paused: true, message: "AUTO_PUBLISH is false; no posts published." });
  }

  const { data: posts, error } = await supabase.from("content_posts").select("*")
    .eq("status", "queued").eq("quality_passed", true)
    .lte("scheduled_at", new Date().toISOString()).not("image_url", "is", null)
    .order("scheduled_at", { ascending: true }).limit(3);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const results = [];
  for (const post of posts || []) {
    const nextAttempt = Number(post.attempts || 0) + 1;
    const { data: claimed, error: claimError } = await supabase.from("content_posts")
      .update({ status: "publishing", attempts: nextAttempt })
      .eq("id", post.id).eq("status", "queued").select("id").maybeSingle();
    if (claimError) {
      results.push({ id: post.id, success: false, error: claimError.message });
      continue;
    }
    if (!claimed) continue;

    try {
      const meta = await publishPhotoPost({ caption: post.caption, imageUrl: post.image_url });
      const { error: updateError } = await supabase.from("content_posts").update({
        status: "published", meta_post_id: meta.post_id || meta.id || null,
        published_at: new Date().toISOString(), error_message: null
      }).eq("id", post.id);
      if (updateError) {
        // Meta may already have accepted the post. Do not blindly retry and create duplicates.
        await supabase.from("publish_logs").insert({
          post_id: post.id, action: "publish_db_update_failed", success: false,
          response: { meta, dbError: updateError.message }
        });
        results.push({ id: post.id, success: false, uncertain: true, error: updateError.message });
        continue;
      }
      await supabase.from("publish_logs").insert({ post_id: post.id, action: "publish_photo", success: true, response: meta });
      results.push({ id: post.id, success: true, meta });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown publishing error";
      await supabase.from("content_posts").update({
        status: nextAttempt >= 3 ? "failed" : "queued", error_message: message
      }).eq("id", post.id).eq("status", "publishing");
      await supabase.from("publish_logs").insert({
        post_id: post.id, action: "publish_photo", success: false, response: { error: message }
      });
      results.push({ id: post.id, success: false, error: message });
    }
  }
  return NextResponse.json({ ok: true, results });
}