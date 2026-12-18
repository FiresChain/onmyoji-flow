export const guidePresets = {
  openai: {
    label: "OpenAI",
    endpoint: "https://api.openai.com/v1/chat/completions",
    model: "gpt-5.4-mini",
    models: { "gpt-5.4-mini": "GPT-5.4 mini", "gpt-5.4-nano": "GPT-5.4 nano" },
    efforts: ["none", "low", "medium", "high", "xhigh"],
  },
  deepseek: {
    label: "DeepSeek",
    endpoint: "https://api.deepseek.com/chat/completions",
    model: "deepseek-flash",
    models: { "deepseek-flash": "Flash", "deepseek-v4-pro": "V4 Pro" },
    efforts: ["none", "low", "high", "max"],
  },
} as const;

export type GuidePreset = keyof typeof guidePresets;
