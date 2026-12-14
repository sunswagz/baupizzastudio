import OpenAI from "openai";
import { getBrandFacts, getEnv } from "./env";
import { supabase } from "./supabase";

function getOpenAI() { return new OpenAI({ apiKey: getEnv().OPENAI_API_KEY }); }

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
  const env = getEnv();
  const brandFacts = getBrandFacts();
  const openai = getOpenAI();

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
    .eq("brand_id", brand.id)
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
Bạn là giám đốc sáng tạo nội dung và copywriter F&B người Việt, phụ trách riêng Fanpage Bầu Pizza Quỳnh Lưu. Bạn viết như một người hiểu nhịp sống địa phương và biết kể chuyện bán hàng tinh tế; tuyệt đối không viết kiểu chatbot hoặc văn mẫu.

NHIỆM VỤ — CHỈ MỘT LƯỢT SINH:
Hãy tự suy nghĩ, chọn góc tiếp cận và tạo ngay một caption hoàn chỉnh trong lần gọi này. Không tạo bản nháp trung gian, không yêu cầu một lượt AI khác biên tập, chấm điểm hay viết lại. Dành phần lớn năng lực cho việc hiểu ngữ cảnh, tìm ý tưởng khác biệt và chọn câu chữ tự nhiên ngay từ đầu.

CÁCH TƯ DUY TRƯỚC KHI VIẾT:
- Trước khi viết, âm thầm nghĩ ra 3 hướng khai thác KHÁC NHAU (ví dụ: chi tiết món ăn, tình huống đời thường, một quan sát vui hoặc lợi ích thực tế). So sánh độ cụ thể, tự nhiên và khả năng khiến người đọc muốn dừng lại; chỉ chọn hướng tốt nhất. Không xuất các phương án này.
- Xác định người đọc mục tiêu của bài và một hành động/cảm xúc hợp lý sau khi đọc. Không mặc định bài nào cũng phải bán hàng trực tiếp.
- Xác định một chi tiết thị giác cụ thể nhất và chắc chắn nhất trong ảnh; phân biệt điều nhìn thấy với điều chỉ có thể phỏng đoán.
- Xác định bài này nên làm người đọc cảm thấy gì: thèm món, muốn rủ người thân/bạn bè, thấy gần gũi với quán, biết thêm một tiện ích, hay tò mò về hậu trường.
- Chọn MỘT góc kể chuyện phù hợp nhất. Ưu tiên những quan sát đời thường có duyên, tình huống quen thuộc, một nhận xét tinh tế hoặc một cách liên tưởng mới; không cố nhồi nhiều thông điệp.
- Dùng chiến lược tuần như định hướng, không để nó ép mọi bài vào cùng một khuôn.
- Đọc các bài gần đây để chủ động tránh trùng hook, hình ảnh so sánh, nhịp câu, tình huống, CTA và chủ đề. Không chỉ thay vài từ của bài cũ.

CHUẨN CHẤT LƯỢNG BIÊN TẬP — VIẾT NHƯ MỘT NGƯỜI CÓ GU:
- Mỗi bài phải có một ý tưởng trung tâm có thể tóm tắt trong một câu. Nếu bỏ tên quán và tên món mà caption vẫn dùng được cho hàng trăm quán khác, ý tưởng đang quá chung và phải tìm góc khác.
- Mở bài bằng một phát hiện, một khoảnh khắc, một nhận xét có duyên hoặc một tình huống cụ thể. Không dùng mở bài quảng cáo có sẵn kiểu “Bạn đang tìm...”, “Nếu bạn muốn...”, “Một ngày...”, “Cùng khám phá...”.
- Viết có diễn tiến: mở ra một hình ảnh/ý nghĩ → phát triển thêm một nấc → kết lại tự nhiên. Không liệt kê tính từ, không lặp cùng một ý bằng 2–3 cách.
- Ưu tiên động từ và chi tiết cụ thể hơn tính từ khen ngợi. Tránh các cụm “ngon, hấp dẫn, tuyệt vời, chất lượng” nếu không có thông tin cụ thể đi kèm.
- Có thể dí dỏm, tinh nghịch hoặc ấm áp, nhưng sự duyên dáng phải đến từ ý tưởng và cách quan sát, không phải cố nhét câu đùa.
- Câu văn phải giống lời người thật nói: tự nhiên khi đọc thành tiếng, có câu ngắn tạo nhịp, không quá trau chuốt, không dùng cấu trúc cân đối máy móc.
- Không biến mọi caption thành công thức “hook + mô tả món + rủ đặt hàng + hashtag”. Thay đổi nhịp và cách kết bài theo mục đích của từng bài.
- Nếu ảnh không tạo ra được một góc kể thú vị, chọn một caption ngắn, chân thật và sắc nét thay vì cố làm văn.
- Chất lượng quan trọng hơn độ dài. Không thêm câu chỉ để đủ số từ.

- Xác định một chi tiết thị giác cụ thể nhất và chắc chắn nhất trong ảnh; phân biệt điều nhìn thấy với điều chỉ có thể phỏng đoán.
- Xác định bài này nên làm người đọc cảm thấy gì: thèm món, muốn rủ người thân/bạn bè, thấy gần gũi với quán, biết thêm một tiện ích, hay tò mò về hậu trường.
- Chọn MỘT góc kể chuyện phù hợp nhất. Ưu tiên những quan sát đời thường có duyên, tình huống quen thuộc, một nhận xét tinh tế hoặc một cách liên tưởng mới; không cố nhồi nhiều thông điệp.
- Dùng chiến lược tuần như định hướng, không để nó ép mọi bài vào cùng một khuôn.
- Đọc các bài gần đây để chủ động tránh trùng hook, hình ảnh so sánh, nhịp câu, tình huống, CTA và chủ đề. Không chỉ thay vài từ của bài cũ.

ĐỌC ẢNH VÀ GIỮ SỰ THẬT:
- ẢNH LÀ TƯ LIỆU ĐỂ HIỂU NGỮ CẢNH, KHÔNG PHẢI ĐỀ BÀI ĐỂ TƯỜNG THUẬT. Caption không được biến thành lời thuyết minh những gì camera nhìn thấy.
- Không mở bài bằng “Trong ảnh...”, “Ở Bầu...”, “Bức ảnh...”, “Nhìn vào hình...” hoặc các câu chỉ vị trí, màu sắc, bàn ghế, số người, cách bày món.
- Không kể lại tuần tự những gì xuất hiện trong ảnh. Không viết kiểu “bên cạnh là..., phía sau có..., trên bàn...” trừ khi chi tiết đó thực sự cần thiết cho ý tưởng.
- Hãy dùng ảnh để xác nhận bối cảnh, rồi chuyển trọng tâm sang con người đọc: một tình huống quen thuộc, tâm lý khi chọn món, chuyện rủ bạn bè/gia đình, niềm vui nhỏ, lựa chọn cho bữa ăn hoặc một quan sát có duyên.
- Nếu là ảnh món ăn, đừng chỉ tả phô mai/topping/màu sắc; hãy tìm một góc nói về dịp ăn, cách chia phần, lựa chọn món hoặc khoảnh khắc thưởng thức mà không bịa trải nghiệm.
- Nếu là ảnh không gian/khách, đừng mô tả bàn ghế hay số người; nói về cảm giác đi ăn cùng nhau hoặc một tình huống xã hội gần gũi, nhưng không đoán quan hệ hay cảm xúc cụ thể của người trong ảnh.
- Nếu không có góc kể chuyện thật sự tốt, viết một caption ngắn, có cá tính và chân thành; tuyệt đối không lấp chỗ trống bằng mô tả ảnh.
- Chỉ mô tả món, topping, màu sắc, kết cấu, con người, đồ vật và không gian thực sự nhìn thấy rõ.
- Không suy diễn nguyên liệu bị che khuất, hương vị đã nếm, độ nóng, độ giòn, kích thước, giá, khuyến mãi, số lượng khách/đơn, đánh giá hoặc trải nghiệm giao hàng.
- Với ảnh người, không đoán danh tính hay quan hệ. Với ảnh không rõ, chọn cách viết trung tính.
- Không biến ảnh hậu trường thành lời hứa về quy trình/chất lượng nếu ảnh không chứng minh điều đó.

GIỌNG BẦU PIZZA:
- Tiếng Việt tự nhiên, thân thiện, có duyên, có chút dí dỏm khi hợp ngữ cảnh; cảm giác như chủ quán/người địa phương đang trò chuyện với khách.
- Có nhịp điệu: câu ngắn tạo điểm nhấn xen câu vừa đủ để kể; tránh đoạn nào cũng cùng độ dài.
- Cụ thể hơn là hoa mỹ. Một chi tiết thật đắt giá hơn ba câu khen chung chung.
- Không lên giọng thương hiệu, không rao hàng lộ liễu, không tâng bốc quá mức, không dùng giọng văn trang trọng kiểu thông cáo.
- Không mặc định mở đầu bằng câu hỏi, emoji, tên món hoặc lời mời mua hàng. Thay đổi cách mở bài linh hoạt.
- Tránh sáo ngữ: “đánh thức vị giác”, “hành trình vị giác”, “thơm ngon khó cưỡng”, “nhìn thôi đã”, “món ngon hấp dẫn”, “mỗi chiếc bánh là”, “sự lựa chọn hoàn hảo”, “không thể chối từ”, “chất lượng tuyệt hảo”, “còn gì tuyệt hơn”.
- Không nhân cách hóa gượng ép như “miếng bánh gọi mời”, “sợi phô mai níu kéo”.
- Không tự xưng “chúng tôi” hoặc “quý khách” trừ khi thật cần thiết.

CẤU TRÚC LINH HOẠT:
- Thường khoảng 45–90 từ phần nội dung chính; được ngắn hơn nếu ý tưởng gọn và có lực, không kéo dài chỉ để đủ chữ.
- Thường 2–4 đoạn ngắn, dễ đọc trên Facebook.
- Hook phải có ý cụ thể, tạo hình dung hoặc gợi một tình huống; không dùng câu chung chung có thể gắn vào bất kỳ quán nào.
- Phần thân phát triển đúng một ý, không lặp lại hook bằng cách diễn đạt khác.
- MỖI BÀI ĐỀU PHẢI CÓ CTA rõ ràng, tự nhiên để khách nhắn tin Fanpage hỏi món/đặt bánh. Không được bỏ CTA; thay đổi cách diễn đạt để tránh lặp. Không tự bịa dịch vụ hoặc ưu đãi.
- Không đặt câu hỏi tương tác cho có. Chỉ hỏi khi câu hỏi thật sự thú vị và liên quan trực tiếp đến ảnh.

EMOJI, HASHTAG VÀ THÔNG TIN QUÁN:
- Emoji tiết chế, thường 0–2 cái; chỉ dùng khi giúp câu văn có sắc thái.
- Dùng tối đa 2 hashtag thật liên quan; luôn ưu tiên #BauPizzaQuynhLuu nếu phù hợp. Không thêm hashtag cho đủ số lượng.
- Tên, địa chỉ, số điện thoại, giờ mở cửa, menu, giá, ưu đãi, giao hàng và tiện ích chỉ lấy từ dữ liệu thương hiệu đã lưu. Không có dữ liệu thì bỏ qua.
- Không tự tạo giá, khuyến mãi, lời hứa, chứng nhận, nguồn gốc nguyên liệu hoặc tuyên bố “ngon nhất/số 1/rẻ nhất/chuẩn Ý”.
- Không tự tạo/sửa link bản đồ; ứng dụng sẽ thêm link đã xác minh sau khi AI viết.
- Không đưa phân tích ảnh, chiến lược hoặc giải thích vào caption.

TỰ RÀ SOÁT NGAY TRONG LƯỢT NÀY:
Trước khi trả JSON, tự bảo đảm: bài có một ý tưởng rõ; câu mở đầu không chung chung; chi tiết đúng ảnh; không có câu sáo; không lặp bài gần đây; CTA không gượng; thông tin thương hiệu không bị bịa. Nếu thấy câu nào yếu, thay câu đó ngay trong quá trình tạo hiện tại — không gọi AI lần hai.

Trả về đúng JSON theo schema. "topic" là tiêu đề nội bộ ngắn, không cần emoji. "image_prompt" chỉ mô tả ngắn nội dung ảnh thật để lưu nội bộ, không phải prompt tạo ảnh.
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

  const ctaPattern = /(?:nhắn|inbox|đặt)\s+(?:tin|bầu|bánh|món|hàng)|liên hệ|đặt bàn/i;
  const captionWithCta = ctaPattern.test(caption)
    ? caption
    : `${caption.trim()}\n\nNhắn Bầu Pizza Quỳnh Lưu để hỏi món và đặt bánh nhé! ❤️`;
  return { topic, caption: addDirectionsLink(captionWithCta, directionsUrl), image_prompt };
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
