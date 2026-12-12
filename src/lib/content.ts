import OpenAI from "openai";
import { env, brandFacts } from "./env";
import { supabase } from "./supabase";

const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

export type GeneratedPost = {
  topic: string;
  caption: string;
  image_prompt: string;
};

const outputSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    topic: { type: "string" },
    caption: { type: "string" },
    image_prompt: { type: "string" },
  },
  required: ["topic", "caption", "image_prompt"],
} as const;

function cleanFacts(input: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => {
      if (value === null || value === undefined) return false;
      if (typeof value === "string" && !value.trim()) return false;
      return true;
    })
  );
}

/**
 * Lấy link chỉ đường đã được chủ quán lưu trong trí nhớ thương hiệu.
 * Chỉ chấp nhận URL Google Maps; không suy đoán hoặc tự tạo địa chỉ.
 */
function extractGoogleMapsUrl(facts: Record<string, unknown>): string | undefined {
  const values = Object.values(facts).filter(
    (value): value is string => typeof value === "string"
  );
  const pattern = /https?:\/\/(?:maps\.app\.goo\.gl\/[^\s<>"']+|(?:www\.)?google\.[a-z.]+\/maps\?[^\s<>"']+|goo\.gl\/maps\/[^\s<>"']+)/i;

  for (const value of values) {
    const match = value.match(pattern);
    if (match?.[0]) return match[0].replace(/[),.;]+$/, "");
  }
  return undefined;
}

function addDirectionsLink(caption: string, mapsUrl?: string): string {
  if (!mapsUrl) return caption;
  // Tránh chèn trùng nếu AI hoặc nội dung cũ đã có đúng link.
  if (caption.includes(mapsUrl)) return caption;
  return `${caption.trim()}\n\n📍 Chỉ đường đến Bầu Pizza Quỳnh Lưu: ${mapsUrl}`;
}

export async function generatePost(
  slotLabel: string,
  imageUrl?: string,
  strategyBrief?: string
): Promise<GeneratedPost> {
  // Always load the latest saved brand memory; never rely only on hard-coded defaults.
  const { data: brand, error: brandError } = await supabase
    .from("brand_profiles")
    .select("id,page_name,brand_facts")
    .eq("slug", "bau-pizza-quynh-luu")
    .single();

  if (brandError) {
    throw new Error(`Không đọc được trí nhớ thương hiệu: ${brandError.message}`);
  }

  const { data: brandDna } = await supabase.from("brand_dna").select("*").eq("brand_id", brand.id).maybeSingle();
  const savedFacts = (brand?.brand_facts || {}) as Record<string, unknown>;
  const facts = cleanFacts({
    ...brandFacts,
    ...savedFacts,
    page_name:
      brand?.page_name ||
      savedFacts.page_name ||
      brandFacts.page_name ||
      "Bầu Pizza Quỳnh Lưu",
  });
  const directionsUrl = extractGoogleMapsUrl(facts);

  // Use recent content only to avoid repeating angles, hooks and CTAs.
  const { data: recentPosts, error: recentError } = await supabase
    .from("content_posts")
    .select("topic,caption")
    .order("scheduled_at", { ascending: false })
    .limit(20);

  if (recentError) {
    throw new Error(
      `Không đọc được bài đã tạo để tránh trùng lặp: ${recentError.message}`
    );
  }

  const recent = (recentPosts || []).slice(0, 15).map((p) => ({
    topic: p.topic,
    caption: p.caption,
  }));

  const systemPrompt = `
Bạn là trưởng nhóm sáng tạo và copywriter Facebook chuyên ngành F&B tại Việt Nam.
Bạn đang phụ trách nội dung cho Bầu Pizza Quỳnh Lưu. Hãy viết như một người làm marketing thật sự hiểu khách địa phương, món ăn và cách bán hàng trên Facebook — không viết như chatbot.

MỤC TIÊU:
Tạo caption khiến người đọc dừng lại, hình dung được món ăn/khoảnh khắc trong ảnh và có lý do tự nhiên để ghé quán hoặc nhắn tin. Mỗi bài chỉ có MỘT ý tưởng chính, không cố nhồi mọi thông điệp vào cùng một caption.

BẮT BUỘC PHÂN TÍCH ẢNH TRƯỚC KHI VIẾT:
1. Xác định chính xác chủ thể nhìn thấy: pizza nguyên chiếc, lát pizza, phô mai kéo sợi, topping, hộp giao hàng, khâu chuẩn bị, khách ăn, không gian quán...
2. Chỉ dùng chi tiết thực sự nhìn thấy. Không tưởng tượng thêm nguyên liệu, nhân bánh, kích thước, giá, khuyến mãi, số lượng đơn, khách hàng, chất lượng giao hàng hoặc phản hồi.
3. Chọn góc nội dung phù hợp nhất với ảnh:
   - Ảnh cận món / phô mai: kích thích vị giác bằng chi tiết cụ thể.
   - Ảnh pizza nguyên chiếc / nhiều topping: gợi ý lựa chọn món và dịp thưởng thức.
   - Ảnh hộp / đóng gói: kể về khâu chuẩn bị, sự chỉn chu; không giả vờ nhìn thấy món bên trong nếu ảnh không cho thấy.
   - Ảnh khách / nhóm người: tập trung vào khoảnh khắc cùng nhau, nhưng không suy đoán quan hệ hay danh tính.
   - Ảnh không gian: mời ghé quán, chỉ khi ảnh thực sự cho thấy không gian.
4. Nếu ảnh không đủ rõ, viết trung tính và không đoán.

GIỌNG VĂN:
- Tiếng Việt tự nhiên, có duyên, gần gũi, gọn và có nhịp.
- Có cá tính quảng cáo F&B, không khoa trương, không văn vẻ quá mức.
- Tránh tuyệt đối các câu sáo rỗng như: "Pizza ở ... luôn mang đến", "Những chiếc pizza thơm ngon", "mỗi chiếc bánh là...", "nhìn thôi đã...", "đánh thức vị giác", "một hành trình vị giác", "cảm ơn quý khách đã tin tưởng".
- Không dùng lối nhân cách hóa gượng ép như "sợi phô mai níu kéo", "miếng bánh gọi mời".
- Không lặp lại cùng một kiểu mở bài, cấu trúc đoạn, câu hỏi hoặc CTA trong các bài gần đây.

CẤU TRÚC CAPTION:
- Khoảng 45–90 từ, 3–5 đoạn ngắn, dễ đọc trên Facebook.
- Dòng đầu là hook ngắn, có thể dùng 1 emoji phù hợp; không bắt buộc viết IN HOA.
- 1–2 câu mô tả chi tiết nổi bật thực sự có trong ảnh.
- Thêm một câu kết nối món ăn với một tình huống/dịp thưởng thức phù hợp, không tự dựng sự kiện.
- CTA ngắn ở cuối, chỉ dùng cách liên hệ có trong hồ sơ thương hiệu. Không ép khách mua hàng.
- Không kết bài bằng câu hỏi tương tác chung chung nếu câu hỏi không thật sự thú vị.

EMOJI VÀ HASHTAG:
- Dùng 2–4 emoji phù hợp, đặt tự nhiên ở hook hoặc CTA; không rải emoji sau mọi câu.
- Có thể dùng 🍕 🧀 😋 ❤️ 📩 tùy nội dung ảnh; không dùng emoji không liên quan.
- Dùng 2–3 hashtag ở cuối. Ưu tiên #BauPizzaQuynhLuu và 1–2 hashtag sát chủ đề ảnh. Không viết hashtag có dấu hoặc hashtag chung chung vô nghĩa.

DỮ KIỆN VÀ AN TOÀN THƯƠNG HIỆU:
- Hồ sơ thương hiệu là nguồn duy nhất cho tên, số điện thoại, địa chỉ, giờ mở cửa, menu, giá, khuyến mãi, phí giao hàng và khu vực phục vụ.
- Chỉ đưa thông tin liên hệ nếu hồ sơ có dữ liệu rõ ràng. Không tự suy ra số điện thoại từ dữ liệu không chắc chắn.
- Không tự tạo giá, ưu đãi, lời hứa, chứng nhận, nguồn gốc nguyên liệu hay tuyên bố "ngon nhất/số 1/rẻ nhất/chuẩn Ý".
- Không nhắc đến trường thông tin đang để trống.
- Không tự tạo hoặc sửa link bản đồ. Ứng dụng sẽ tự thêm link Google Maps đã lưu trong hồ sơ thương hiệu sau khi AI viết xong.
- Không đưa nội dung phân tích ảnh, chiến lược hay giải thích vào caption.

TỰ KIỂM TRA TRƯỚC KHI TRẢ — tự rà soát ngay trong lượt sáng tạo duy nhất. Ứng dụng không gọi AI lần thứ hai để chấm điểm, viết lại hoặc chấm lại:
- Caption có đúng ảnh không?
- Có câu nào nghe như văn AI hoặc sáo rỗng không? Nếu có, viết lại.
- Có chi tiết nào không được ảnh/hồ sơ xác nhận không? Nếu có, bỏ.
- Có lặp góc viết hoặc câu chữ với bài gần đây không? Nếu có, đổi góc.
- Emoji và hashtag có tự nhiên không?
- Bài có thể đăng thẳng lên Fanpage mà không cần sửa không?

Trả về đúng JSON theo schema. "topic" là tiêu đề nội bộ ngắn, không cần emoji. "image_prompt" là mô tả ngắn những gì nhìn thấy trong ảnh để lưu nội bộ, không phải prompt tạo ảnh.
`.trim();

  const userText = `
THƯƠNG HIỆU:
${JSON.stringify(facts, null, 2)}

BRAND DNA:
${JSON.stringify(brandDna || {}, null, 2)}

KHUNG / NGỮ CẢNH ĐĂNG:
${slotLabel}

ĐỊNH HƯỚNG CHIẾN LƯỢC TUẦN (nếu có):
${strategyBrief || "Tự chọn trụ cột phù hợp dựa trên ảnh và hồ sơ thương hiệu."}

CÁC BÀI GẦN ĐÂY — CHỈ DÙNG ĐỂ TRÁNH LẶP:
${JSON.stringify(recent, null, 2)}

Hãy tự chọn một góc marketing phù hợp nhất với ảnh và thương hiệu. Không cần hỏi khách một câu cho có. Ưu tiên một caption có ý tưởng rõ, câu chữ đời thường, có điểm nhấn và có thể đăng ngay.
`.trim();

  const userContent: OpenAI.Responses.ResponseInputContent[] = [
    { type: "input_text", text: userText },
  ];

  if (imageUrl) {
    userContent.push({
      type: "input_image",
      image_url: imageUrl,
      detail: "high",
    });
  }

  const response = await openai.responses.create({
    // Use the model explicitly configured by the owner in .env.local.
    // gpt-4.1-mini is the schema default and supports image input.
    model: env.OPENAI_MODEL,
    input: [
      {
        role: "system",
        content: [{ type: "input_text", text: systemPrompt }],
      },
      { role: "user", content: userContent },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "facebook_post",
        strict: true,
        schema: outputSchema,
      },
    },
  });

  const raw = response.output_text;
  if (!raw) throw new Error("OpenAI không trả về nội dung.");

  let parsed: GeneratedPost;
  try {
    parsed = JSON.parse(raw) as GeneratedPost;
  } catch {
    throw new Error("OpenAI trả về dữ liệu không đúng định dạng JSON.");
  }

  const topic = parsed.topic?.trim();
  const caption = parsed.caption?.trim();
  const image_prompt = parsed.image_prompt?.trim();

  if (!topic || !caption || !image_prompt) {
    throw new Error("OpenAI trả về bài viết thiếu trường bắt buộc.");
  }
  if (caption.length < 100 || caption.length > 1800) {
    throw new Error("Bài viết chưa đạt độ dài kiểm soát; hãy tạo lại.");
  }

  return { topic, caption: addDirectionsLink(caption, directionsUrl), image_prompt };
}

/**
 * Chọn ảnh thật trong thư viện, ưu tiên ảnh ít được sử dụng và lâu chưa dùng.
 * Không tự tạo ảnh giả hoặc ảnh món ăn không có thật.
 */
export async function selectAndUseLibraryImage(
  brandId: string
): Promise<{ imageUrl: string; assetId: string }> {
  const { data: assets, error } = await supabase
    .from("media_assets")
    .select("id,storage_path,use_count,last_used_at")
    .eq("brand_id", brandId)
    .eq("is_active", true)
    .order("last_used_at", { ascending: true, nullsFirst: true })
    .limit(100);

  if (error) throw new Error(`Không đọc được thư viện ảnh: ${error.message}`);
  if (!assets?.length) {
    throw new Error("Thư viện chưa có ảnh. Hãy tải ảnh thật của quán lên trước.");
  }

  const candidates = assets.slice(0, Math.min(5, assets.length));
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  const { data: publicData } = supabase.storage
    .from("post-images")
    .getPublicUrl(chosen.storage_path);

  if (!publicData.publicUrl) {
    throw new Error("Không tạo được URL công khai cho ảnh thư viện.");
  }

  const { error: updateError } = await supabase
    .from("media_assets")
    .update({
      use_count: (chosen.use_count || 0) + 1,
      last_used_at: new Date().toISOString(),
    })
    .eq("id", chosen.id);

  if (updateError) {
    throw new Error(`Không cập nhật được lịch sử sử dụng ảnh: ${updateError.message}`);
  }

  return { imageUrl: publicData.publicUrl, assetId: chosen.id };
}
