import OpenAI from "openai";
import { env } from "./env";
import { supabase } from "./supabase";

const ai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

export type QualityReview = {
  total_score: number;
  criteria: {
    brand_fit: number;
    image_accuracy: number;
    naturalness: number;
    hook: number;
    usefulness: number;
    originality: number;
    factual_safety: number;
    readability: number;
  };
  issues: string[];
  rewrite_brief: string;
  passed: boolean;
};

const reviewSchema = {
  type: "object", additionalProperties: false,
  properties: {
    total_score: { type: "integer" },
    criteria: {
      type: "object", additionalProperties: false,
      properties: {
        brand_fit: { type: "integer" }, image_accuracy: { type: "integer" },
        naturalness: { type: "integer" }, hook: { type: "integer" },
        usefulness: { type: "integer" }, originality: { type: "integer" },
        factual_safety: { type: "integer" }, readability: { type: "integer" }
      },
      required: ["brand_fit","image_accuracy","naturalness","hook","usefulness","originality","factual_safety","readability"]
    },
    issues: { type: "array", items: { type: "string" } },
    rewrite_brief: { type: "string" },
    passed: { type: "boolean" }
  },
  required: ["total_score","criteria","issues","rewrite_brief","passed"]
} as const;

export async function evaluatePost(input: {
  topic: string; caption: string; imageUrl?: string | null;
  brandFacts: Record<string, unknown>; recentCaptions: string[];
}): Promise<QualityReview> {
  const { data: brand } = await supabase.from("brand_profiles").select("id")
    .eq("slug", "bau-pizza-quynh-luu").maybeSingle();
  const { data: dna } = brand ? await supabase.from("brand_dna").select("*").eq("brand_id", brand.id).maybeSingle() : { data: null };
  const userContent: OpenAI.Responses.ResponseInputContent[] = [{
    type: "input_text",
    text: [
      "Đánh giá bài Facebook cho Bầu Pizza Quỳnh Lưu. Chấm từng tiêu chí trên thang 0-100, sau đó tổng điểm có trọng số.",
      "Tiêu chí: phù hợp thương hiệu, đúng ảnh, tự nhiên, hook, hữu ích, mới mẻ, an toàn dữ kiện, dễ đọc.",
      "Factual safety là tiêu chí chặn: nếu tự bịa giá/khuyến mãi/nguyên liệu/địa chỉ/giờ mở cửa/đánh giá thì phải ghi issue và passed=false.",
      "Không chấm điểm cao chỉ vì câu chữ bóng bẩy. Caption cần nghe như người địa phương viết, không như mẫu AI.",
      "Đạt chuẩn khi total_score >= 82 và factual_safety >= 95, không có lỗi dữ kiện nghiêm trọng.",
      "Hồ sơ dữ kiện đã xác minh: " + JSON.stringify(input.brandFacts),\n      "Brand DNA và giọng nói cần tuân thủ: " + JSON.stringify(dna || {}),
      "Các caption gần đây để phát hiện lặp: " + JSON.stringify(input.recentCaptions.slice(0, 12)),
      "Tiêu đề: " + input.topic,
      "Caption cần đánh giá:\n" + input.caption,
      "Trả rewrite_brief ngắn gọn, cụ thể để viết lại nếu chưa đạt."
    ].join("\n\n")
  }];
  if (input.imageUrl) userContent.push({ type: "input_image", image_url: input.imageUrl, detail: "high" });
  const response = await ai.responses.create({
    model: env.OPENAI_MODEL,
    input: [{ role: "system", content: [{ type: "input_text", text: "Bạn là biên tập viên kiểm định chất lượng nội dung F&B. Trung thực, khắt khe, không bịa dữ kiện." }] },
      { role: "user", content: userContent }],
    text: { format: { type: "json_schema", name: "content_quality_review", strict: true, schema: reviewSchema } }
  });
  const parsed = JSON.parse(response.output_text || "{}") as QualityReview;
  const weights: Record<keyof QualityReview["criteria"], number> = {
    brand_fit: 15, image_accuracy: 15, naturalness: 15, hook: 10,
    usefulness: 10, originality: 10, factual_safety: 20, readability: 5
  };
  const weighted = Object.entries(weights).reduce((sum, [key, weight]) =>
    sum + Math.max(0, Math.min(100, Number(parsed.criteria?.[key as keyof QualityReview["criteria"]] || 0))) * weight, 0) / 100;
  const score = Math.round(weighted);
  const safe = Math.max(0, Math.min(100, Math.round(parsed.criteria?.factual_safety || 0)));
  return { ...parsed, total_score: score, passed: score >= 82 && safe >= 95 && parsed.passed === true };
}

export async function saveEvaluation(postId: string, review: QualityReview, rewriteApplied: boolean) {
  const { error } = await supabase.from("content_evaluations").upsert({
    post_id: postId, total_score: review.total_score, criteria: review.criteria,
    issues: review.issues, rewrite_applied: rewriteApplied, passed: review.passed,
    evaluator_model: env.OPENAI_MODEL
  }, { onConflict: "post_id" });
  if (error) throw new Error("Không lưu được kết quả tự kiểm định: " + error.message);
}

export async function createWeeklyPlan(brandId: string, weekStart: string) {
  const [{ data: brand, error: brandError }, { data: dna }, { data: pillars, error: pillarError },
    { data: recent, error: recentError }, { data: insights }] = await Promise.all([
    supabase.from("brand_profiles").select("page_name,brand_facts,posting_times,timezone").eq("id", brandId).single(),
    supabase.from("brand_dna").select("*").eq("brand_id", brandId).maybeSingle(),
    supabase.from("content_pillars").select("slug,name,description,target_share").eq("brand_id", brandId).eq("active", true),
    supabase.from("content_posts").select("topic,content_pillar,creative_angle,caption,scheduled_at").eq("brand_id", brandId).order("scheduled_at", { ascending: false }).limit(30),
    supabase.from("content_learning_insights").select("insight,evidence,confidence").eq("brand_id", brandId).order("period_end", { ascending: false }).limit(10)
  ]);
  if (brandError || pillarError || recentError) throw new Error("Không tải đủ dữ liệu để lập kế hoạch: " + (brandError?.message || pillarError?.message || recentError?.message));
  const schema = {
    type: "object", additionalProperties: false,
    properties: {
      rationale: { type: "string" },
      posts: { type: "array", minItems: 14, maxItems: 14, items: {
        type: "object", additionalProperties: false,
        properties: {
          day_offset: { type: "integer", minimum: 0, maximum: 6 },
          slot: { type: "string", enum: ["10:30","17:30"] },
          pillar: { type: "string" }, angle: { type: "string" },
          topic: { type: "string" }, objective: { type: "string" },
          visual_direction: { type: "string" }, cta_intent: { type: "string" }
        },
        required: ["day_offset","slot","pillar","angle","topic","objective","visual_direction","cta_intent"]
      } }
    }, required: ["rationale","posts"]
  } as const;
  const response = await ai.responses.create({
    model: env.OPENAI_MODEL,
    input: [
      { role: "system", content: [{ type: "input_text", text: "Bạn là chiến lược gia nội dung F&B. Lập kế hoạch 7 ngày x 2 bài, phân bổ trụ cột hợp lý, không lặp chủ đề/góc tiếp cận. Không bịa dữ kiện kinh doanh. Chỉ định hướng ý tưởng, không viết caption." }] },
      { role: "user", content: [{ type: "input_text", text: JSON.stringify({
        brand, brand_dna: dna, pillars, recent_posts: recent, evidence_based_learning: insights || [],
        week_start: weekStart, rules: "14 ý tưởng; mỗi ngày 10:30 và 17:30; ưu tiên ảnh thật sẵn có; nếu thiếu bằng chứng thì chọn ý tưởng không cần tuyên bố thực tế."
      }) }] }
    ],
    text: { format: { type: "json_schema", name: "weekly_content_plan", strict: true, schema } }
  });
  const plan = JSON.parse(response.output_text || "{}");
  const allowed = new Set((pillars || []).map((p: {slug:string}) => p.slug));
  const slots = new Set<string>();
  for (const post of plan.posts || []) {
    const key = `${post.day_offset}-${post.slot}`;
    if (slots.has(key)) throw new Error("Kế hoạch tuần bị trùng ngày/khung giờ.");
    slots.add(key);
    if (!allowed.has(post.pillar)) throw new Error("AI tạo kế hoạch chứa trụ cột không tồn tại: " + post.pillar);
  }
  if (slots.size !== 14) throw new Error("Kế hoạch tuần chưa đủ 14 khung giờ duy nhất.");
  const { data, error } = await supabase.from("weekly_content_plans").upsert({
    brand_id: brandId, week_start: weekStart, plan_json: plan.posts,
    rationale: plan.rationale || "", status: "active"
  }, { onConflict: "brand_id,week_start" }).select().single();
  if (error) throw new Error("Không lưu được kế hoạch tuần: " + error.message);
  return data;
}

/** Learning is strictly evidence-based: no insight is generated until real analytics exist. */
export async function buildLearningSummary(brandId: string) {
  const { data: published, error: postError } = await supabase.from("content_posts")
    .select("id").eq("brand_id", brandId).eq("status", "published");
  if (postError) throw new Error("Không đọc được bài đã đăng: " + postError.message);
  const postIds = (published || []).map((p: {id:string}) => p.id);
  if (postIds.length < 5) return { enough_data: false, message: `Mới có ${postIds.length}/5 bài đã đăng. Cần thêm dữ liệu trước khi kết luận.` };
  const { data: rows, error } = await supabase.from("analytics")
    .select("post_id,metric_name,metric_value,captured_at,content_posts(topic,content_pillar,creative_angle,scheduled_at)")
    .in("post_id", postIds).order("captured_at", { ascending: false }).limit(1000);
  if (error) throw new Error("Không đọc được dữ liệu hiệu quả: " + error.message);
  if (!rows?.length) return { enough_data: false, message: "Chưa có số liệu tương tác thực tế từ Meta. Learning Brain chưa đưa ra kết luận." };
  const grouped = new Map<string, Record<string, number>>();
  for (const row of rows as any[]) {
    const post = Array.isArray(row.content_posts) ? row.content_posts[0] : row.content_posts;
    const key = post?.content_pillar || post?.creative_angle || "unspecified";
    const group = grouped.get(key) || {};
    group[row.metric_name] = (group[row.metric_name] || 0) + Number(row.metric_value || 0);
    grouped.set(key, group);
  }
  const evidence = Array.from(grouped.entries()).map(([segment, metrics]) => ({ segment, metrics }));
  const { data: saved } = await supabase.from("content_learning_insights").select("id,insight,evidence,confidence")
    .eq("brand_id",brandId).order("created_at",{ascending:false}).limit(5);
  const recentInsight = saved?.[0];
  const newestMetric = rows[0]?.captured_at ? new Date(rows[0].captured_at).getTime() : 0;
  const newestInsight = recentInsight?.evidence && (recentInsight.evidence as any).latest_metric_at
    ? new Date((recentInsight.evidence as any).latest_metric_at).getTime() : 0;
  if (!recentInsight || newestMetric > newestInsight) {
    const schema = { type:"object",additionalProperties:false,properties:{
      insights:{type:"array",minItems:1,maxItems:4,items:{type:"object",additionalProperties:false,
        properties:{insight_type:{type:"string"},insight:{type:"string"},confidence:{type:"number"},supporting_segments:{type:"array",items:{type:"string"}}},
        required:["insight_type","insight","confidence","supporting_segments"]}}
    },required:["insights"]} as const;
    const response = await ai.responses.create({
      model:env.OPENAI_MODEL,
      input:[
        {role:"system",content:[{type:"input_text",text:"Bạn là nhà phân tích marketing. Chỉ kết luận điều được số liệu hỗ trợ. Không suy ra nguyên nhân hoặc khẳng định nội dung hiệu quả nếu mẫu quá nhỏ. Nếu dữ liệu yếu, hãy nói rõ giới hạn. Đưa ra insight hành động nhỏ, có thể kiểm chứng."}]},
        {role:"user",content:[{type:"input_text",text:JSON.stringify({published_post_count:postIds.length,actual_aggregated_metrics:evidence,task:"Phân tích hiệu quả theo trụ cột/góc nội dung. Không bịa số liệu."})}]}
      ],
      text:{format:{type:"json_schema",name:"evidence_based_learning",strict:true,schema}}
    });
    const parsed=JSON.parse(response.output_text||"{}");
    for(const item of parsed.insights||[]){
      await supabase.from("content_learning_insights").insert({
        brand_id:brandId,period_start:new Date(Date.now()-30*86400000).toISOString().slice(0,10),
        period_end:new Date().toISOString().slice(0,10),insight_type:item.insight_type,
        insight:item.insight,evidence:{segments:item.supporting_segments,metrics:evidence,latest_metric_at:rows[0]?.captured_at},
        confidence:Math.max(0,Math.min(1,Number(item.confidence)||0))
      });
    }
  }
  return { enough_data: true, observations: evidence, insights: saved || [],
    note: "Tổng hợp từ số liệu tương tác thật đã lưu. Đây là tín hiệu quan sát, không khẳng định quan hệ nhân quả." };
}


export async function rewriteCaption(input: {
  topic: string; caption: string; rewriteBrief: string;
  brandFacts: Record<string, unknown>; recentCaptions: string[]; imageUrl?: string | null;
}): Promise<string> {
  const userContent: OpenAI.Responses.ResponseInputContent[] = [{
    type: "input_text", text: JSON.stringify({ ...input, imageUrl: undefined })
  }];
  if (input.imageUrl) userContent.push({ type: "input_image", image_url: input.imageUrl, detail: "high" });
  const response = await ai.responses.create({
    model: env.OPENAI_MODEL,
    input: [
      { role: "system", content: [{ type: "input_text", text: "Bạn là copywriter F&B Việt Nam. Viết lại caption Facebook tự nhiên, gọn, đúng thương hiệu. Hãy đối chiếu ảnh gốc nếu có. Không bịa bất kỳ dữ kiện nào. Chỉ trả caption, không giải thích." }] },
      { role: "user", content: userContent }
    ]
  });
  const text = response.output_text?.trim();
  if (!text || text.length < 80 || text.length > 1800) throw new Error("AI không tạo được bản viết lại hợp lệ.");
  return text;
}

export async function runQualityGate(input: {
  postId: string; topic: string; caption: string; imageUrl?: string | null;
  brandFacts: Record<string, unknown>; recentCaptions: string[];
}): Promise<{ caption: string; review: QualityReview; rewriteApplied: boolean }> {
  let caption = input.caption;
  let review = await evaluatePost({ ...input, caption });
  let rewriteApplied = false;
  if (!review.passed) {
    caption = await rewriteCaption({
      topic: input.topic, caption, rewriteBrief: review.rewrite_brief,
      brandFacts: input.brandFacts, recentCaptions: input.recentCaptions, imageUrl: input.imageUrl
    });
    rewriteApplied = true;
    review = await evaluatePost({ ...input, caption });
  }
  await saveEvaluation(input.postId, review, rewriteApplied);
  return { caption, review, rewriteApplied };
}
