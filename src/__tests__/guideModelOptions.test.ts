import { expect, it } from "vitest";
import { guideModelOptions } from "@/utils/guideLab/modelOptions";

it("排除语音、图像、检索等专用模型，保留自建服务的未知 ID 与原模型信息", () => {
  const items = [
    "gpt-4o-mini-tts",
    "tts-1-hd",
    "gpt-realtime",
    "whisper-1",
    "gpt-4o-mini-transcribe-2025-12-15",
    "gpt-image-1",
    "dall-e-3",
    "sora-2",
    "text-embedding-3-large",
    "omni-moderation-latest",
    "gpt-audio-mini",
    "gpt-4o-search-preview",
    "rerank-v3",
    "vendor/custom-chat",
    "my-letters",
    "gpt-5.4-mini",
    "gpt-6.3-astra",
  ].map((id) => ({ id, name: id + " label" }));
  const options = guideModelOptions(items, "gpt-5.4-mini");
  expect(options.map((m) => m.id)).toEqual([
    "gpt-5.4-mini",
    "gpt-6.3-astra",
    "vendor/custom-chat",
    "my-letters",
  ]);
  expect(options[1].name).toBe("gpt-6.3-astra label");
  expect(items).toHaveLength(17);
});
it("有通用模型时隐藏日期快照，保留已选快照和只提供快照的最新版本", () => {
  const rows = [
    "gpt-5.4-mini",
    "gpt-5.4-mini-2026-03-17",
    "gpt-6.2-sol-2026-06-01",
    "gpt-6.2-sol-2026-05-01",
    "gpt-4o-2024-11-20",
    "gpt-4o",
  ].map((id) => ({ id }));
  expect(
    guideModelOptions(rows, "gpt-5.4-mini", "gpt-4o-2024-11-20").map(
      (m) => m.id,
    ),
  ).toEqual([
    "gpt-5.4-mini",
    "gpt-4o-2024-11-20",
    "gpt-6.2-sol-2026-06-01",
    "gpt-4o",
  ]);
});

it("保留普通四位数型号，旧版 GPT 快照归到对应系列", () => {
  const models = [
    "custom-1000",
    "custom-2000",
    "gpt-4-0613",
    "gpt-4",
    "gpt-4-1106-preview",
  ].map((id) => ({ id }));
  expect(guideModelOptions(models, "gpt-4").map((m) => m.id)).toEqual([
    "gpt-4",
    "custom-1000",
    "custom-2000",
  ]);
});
