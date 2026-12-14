/** Deterministic quality gate: ZERO OpenAI calls. */
export type QualityCheck = { score: number; passed: boolean; issues: string[] };

function normalize(value: string): string[] {
  return value.toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/https?:\/\/\S+/g, " ").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((word) => word.length > 2);
}

function similarity(a: string, b: string): number {
  const left = new Set(normalize(a)); const right = new Set(normalize(b));
  if (!left.size || !right.size) return 0;
  let intersection = 0; for (const word of left) if (right.has(word)) intersection++;
  return intersection / (left.size + right.size - intersection);
}

export function validateGeneratedPost(input: { topic: string; caption: string; recentCaptions?: string[] }): QualityCheck {
  const topic = input.topic?.trim() || ""; const caption = input.caption?.trim() || ""; const issues: string[] = [];
  if (topic.length < 4 || topic.length > 120) issues.push("Tiêu đề nội bộ thiếu hoặc quá dài.");
  if (caption.length < 100) issues.push("Caption quá ngắn (dưới 100 ký tự).");
  if (caption.length > 1800) issues.push("Caption quá dài (trên 1.800 ký tự).");
  if (!/(?:nhắn|inbox|đặt\\s+(?:bánh|món|hàng)|liên hệ|đặt bàn)/i.test(caption)) issues.push("Bài viết thiếu lời kêu gọi khách nhắn tin hoặc đặt món.");
  if (/^(\{|\[)|```|\b(lorem ipsum|insert caption|your caption)\b/i.test(caption)) issues.push("Caption có vẻ chứa dữ liệu mẫu hoặc định dạng không phải bài đăng.");
  if (/\n\s*\n\s*\n/.test(caption)) issues.push("Caption có quá nhiều đoạn trống liên tiếp.");
  if ((caption.match(/#[\p{L}\p{N}_]+/gu) || []).length > 8) issues.push("Caption có quá nhiều hashtag.");
  if ((input.recentCaptions || []).some((recent) => similarity(caption, recent) >= 0.82)) issues.push("Caption quá giống một bài gần đây; cần đổi góc nội dung.");
  const score = Math.max(0, 100 - issues.length * 25);
  return { score, passed: issues.length === 0, issues };
}
