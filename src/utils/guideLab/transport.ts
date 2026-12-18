import skill from "./guide-skill.md?raw";
import { guidePresets, type GuidePreset } from "./presets";

export const guideSkill: string = skill;
export { guidePresets, type GuidePreset } from "./presets";

export type GuideEffort = (typeof guidePresets)[GuidePreset]["efforts"][number];
export const effortLabels: Record<GuideEffort, string> = {
  none: "关闭",
  low: "低",
  medium: "中",
  high: "高",
  xhigh: "超高",
  max: "最高",
};

export function guideModelEfforts(
  preset: GuidePreset | undefined,
  model: string,
  reported?: readonly GuideEffort[],
): readonly GuideEffort[] {
  const id = model.trim();
  if (preset === "deepseek") {
    if (reported?.length) return reported;
    if (Object.prototype.hasOwnProperty.call(guidePresets.deepseek.models, id))
      return guidePresets.deepseek.efforts;
  }
  if (preset === "openai") {
    // The OpenAI model list does not report reasoning-effort capabilities.
    const family = id.replace(/-\d{4}-\d{2}-\d{2}$/, "");
    switch (family) {
      case "gpt-5.1":
        return ["none", "low", "medium", "high"];
      case "gpt-5.2":
      case "gpt-5.4":
      case "gpt-5.4-mini":
      case "gpt-5.4-nano":
      case "gpt-5.5":
        return guidePresets.openai.efforts;
      case "gpt-5.6":
      case "gpt-5.6-luna":
      case "gpt-5.6-terra":
      case "gpt-5.6-sol":
      case "gpt-6-sol":
      case "gpt-6-luna":
      case "gpt-6.1-terra":
        return ["none", "low", "medium", "high", "xhigh", "max"];
      case "gpt-6-astra":
      case "gpt-6.1-sol":
      case "gpt-6.2-astra":
      case "gpt-6.2-sol":
      case "gpt-6.3-astra":
        return ["low", "medium", "high", "xhigh", "max"];
    }
  }
  return [];
}

const REQUEST_TIMEOUT_MS = 120_000;
const sensitiveQuery =
  /auth|token|secret|password|passphrase|credential|signature|session|cookie|(?:^|[-_.\s])(?:key|sig|pwd)(?:$|[-_.\s])|apikey|accesskey/i;

export function guidePrompt(text: string): string {
  return `${guideSkill.trimEnd()}\n\n## 攻略原文\n\n${text}`;
}

function modelEndpoint(input: string): URL {
  const address = input.trim();
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new Error("请填写完整的模型接口地址。");
  }

  const loopback =
    url.hostname === "localhost" ||
    url.hostname === "[::1]" ||
    /^127(?:\.\d{1,3}){3}$/.test(url.hostname);
  if (
    !/^https?:\/\//i.test(address) ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))
  ) {
    throw new Error("模型接口请使用 HTTPS。本机回环接口可以使用 HTTP。");
  }
  if (
    url.username ||
    url.password ||
    /^https?:\/\/[^/?#]*@/i.test(address) ||
    address.includes("#") ||
    [...url.searchParams.keys()].some((name) => sensitiveQuery.test(name))
  ) {
    throw new Error(
      "请移除接口地址中的凭证、敏感查询参数或片段。API Key 请单独填写。",
    );
  }
  if (!/\/chat\/completions\/?$/.test(url.pathname)) {
    throw new Error("模型接口地址需要包含完整的 /chat/completions 路径。");
  }
  return url;
}

export function validateGuideEndpoint(endpoint: string): void {
  modelEndpoint(endpoint);
}

type Connection = { endpoint: string; apiKey: string; signal: AbortSignal };

type GuideRequest = {
  text: string;
  apiKey: string;
  signal: AbortSignal;
} & (
  | {
      preset: GuidePreset;
      model?: string;
      effort?: GuideEffort;
      reportedEfforts?: readonly GuideEffort[];
    }
  | { endpoint: string; model: string }
);

export async function requestGuide(request: GuideRequest): Promise<string> {
  const { text, apiKey, signal } = request;
  const presetRequest = "preset" in request ? request : undefined;
  const preset = presetRequest?.preset;
  const config = preset ? guidePresets[preset] : undefined;
  const endpoint = "preset" in request ? config.endpoint : request.endpoint;
  const model = (request.model ?? config?.model ?? "").trim();
  if (preset && !apiKey.trim()) throw new Error("请填写 API Key。");
  if (!model) throw new Error("请填写模型名称。");
  if (!text.trim()) throw new Error("请先填写攻略原文。");

  const knownEfforts = guideModelEfforts(preset, model);
  const efforts = presetRequest?.reportedEfforts?.length
    ? guideModelEfforts(preset, model, presetRequest.reportedEfforts)
    : knownEfforts;
  const selectedEffort = presetRequest?.effort;
  if (
    efforts.length &&
    selectedEffort !== undefined &&
    !efforts.includes(selectedEffort)
  )
    throw new Error("当前模型不支持此思考强度。");
  const disableThinkingByDefault =
    preset === "deepseek" ||
    /^gpt-5\.4-(mini|nano)(-\d{4}-\d{2}-\d{2})?$/.test(model);
  const defaultEffort =
    disableThinkingByDefault && efforts.includes("none") ? "none" : undefined;
  const effort = efforts.length ? (selectedEffort ?? defaultEffort) : undefined;
  const payload = await send(
    { endpoint, apiKey, signal },
    JSON.stringify({
      model,
      stream: false,
      ...(knownEfforts.length > 0 && {
        response_format: { type: "json_object" },
      }),
      ...(effort && { reasoning_effort: effort }),
      ...(preset === "deepseek" &&
        effort && {
          thinking: { type: effort === "none" ? "disabled" : "enabled" },
        }),
      messages: [
        { role: "system", content: guideSkill },
        { role: "user", content: text },
      ],
    }),
  );
  if (payload?.choices?.[0]?.finish_reason === "length")
    throw new Error("模型输出被截断，请将攻略分段后重试。");
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim())
    throw new Error("模型接口没有返回可用的助手文本。");
  return content;
}

export type GuideModelCatalogEntry = {
  id: string;
  name?: string;
  efforts?: GuideEffort[];
};

export async function listGuideModels(
  connection: Connection,
): Promise<string[]> {
  return (await listGuideModelCatalog(connection)).map(({ id }) => id);
}

export async function listGuideModelCatalog(
  connection: Connection,
): Promise<GuideModelCatalogEntry[]> {
  const payload = await send(connection);
  const entries = new Map<string, GuideModelCatalogEntry>();
  const fromDeepSeek =
    new URL(connection.endpoint).origin ===
    new URL(guidePresets.deepseek.endpoint).origin;
  if (Array.isArray(payload?.data)) {
    for (const entry of payload.data) {
      const id = typeof entry?.id === "string" ? entry.id.trim() : "";
      if (!id || entries.has(id)) continue;
      const name = typeof entry.name === "string" ? entry.name.trim() : "";
      const levels: unknown = fromDeepSeek
        ? entry.effort?.supported_levels
        : undefined;
      const supported = Array.isArray(levels)
        ? levels.filter(
            (level): level is GuideEffort =>
              typeof level === "string" &&
              level !== "none" &&
              Object.prototype.hasOwnProperty.call(effortLabels, level),
          )
        : [];
      const efforts = supported.length
        ? [...new Set<GuideEffort>(["none", ...supported])]
        : undefined;
      entries.set(id, {
        id,
        ...(name && { name }),
        ...(efforts && { efforts }),
      });
    }
  }
  if (!entries.size) throw new Error("未获取到模型列表，可直接填写模型 ID。");
  return [...entries.keys()].sort().map((id) => entries.get(id));
}

async function send({ endpoint, apiKey, signal }: Connection, body?: string) {
  const canceled = new Error("已取消模型请求。");
  if (signal.aborted) throw canceled;
  const url = modelEndpoint(endpoint);
  const headers: Record<string, string> = {};
  if (body) headers["Content-Type"] = "application/json";
  else
    url.pathname = url.pathname.replace(/\/chat\/completions\/?$/, "/models");
  if (apiKey.trim()) headers.Authorization = "Bearer " + apiKey.trim();

  const controller = new AbortController();
  const cancel = () => controller.abort(canceled);
  signal.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(() => {
    controller.abort(new Error("模型请求超时，请确认模型服务状态后重试。"));
  }, REQUEST_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await fetch(url.href, {
        method: body ? "POST" : "GET",
        headers,
        body,
        mode: "cors",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
      });
    } catch {
      throw new Error("无法连接模型接口，请检查地址、服务状态和跨域设置。");
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("模型接口拒绝访问，请检查 API Key 和模型权限。");
      }
      if (response.status === 429) {
        throw new Error("模型接口请求过多或额度不足，请稍后重试。");
      }
      throw new Error(`模型接口返回 HTTP ${response.status}，请检查服务设置。`);
    }

    const payload = await response.json().catch(() => null);
    if (controller.signal.aborted) throw controller.signal.reason;
    return payload;
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
}
