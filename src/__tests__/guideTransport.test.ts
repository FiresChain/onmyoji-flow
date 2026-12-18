import { afterEach, describe, expect, it, vi } from "vitest";
import {
  guideModelEfforts,
  guidePresets,
  guidePrompt,
  guideSkill,
  listGuideModelCatalog,
  listGuideModels,
  requestGuide,
} from "../utils/guideLab/transport";

const text = '  我方4孔雀5奶切。\n备注："先拉石长姬"。\n';
const model = "test-model";
const apiKey = "test-key";
const endpoint = "https://example.com/v1/chat/completions?api-version=1";

function reply(content: string) {
  return Response.json({ choices: [{ message: { content } }] });
}

function waitUntilAborted(
  _: string,
  { signal }: RequestInit,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Guide Lab 模型请求", () => {
  it("把固定 Skill 和未改动的原文交给外部 AI", () => {
    expect(guideSkill).toContain('"matchups"');
    expect(guidePrompt(text)).toBe(
      `${guideSkill.trimEnd()}\n\n## 攻略原文\n\n${text}`,
    );
  });

  it("只向指定地址发送一次请求，原样返回助手文字", async () => {
    const result = '  ```json\n{"matchups": []}\n```\n';
    const fetch = vi.fn().mockResolvedValue(reply(result));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;

    await expect(
      requestGuide({ endpoint, model, apiKey, text, signal }),
    ).resolves.toBe(result);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      endpoint,
      expect.objectContaining({
        method: "POST",
        mode: "cors",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
      }),
    );
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      model,
      stream: false,
      messages: [
        { role: "system", content: guideSkill },
        { role: "user", content: text },
      ],
    });
  });

  it("只在请求列表时从同一服务读取模型，不发送攻略原文", async () => {
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        data: [{ id: "local" }, { id: "one" }, { id: "one" }, {}],
      }),
    );
    vi.stubGlobal("fetch", fetch);
    expect(
      await listGuideModels({
        endpoint,
        apiKey,
        signal: new AbortController().signal,
      }),
    ).toEqual(["local", "one"]);
    expect(fetch).toHaveBeenCalledWith(
      "https://example.com/v1/models?api-version=1",
      expect.objectContaining({
        method: "GET",
        body: undefined,
        redirect: "error",
        headers: { Authorization: "Bearer " + apiKey },
      }),
    );
  });

  it.each([
    ["openai", "https://api.openai.com/v1/models"],
    ["deepseek", "https://api.deepseek.com/models"],
  ] as const)("从 %s 的官方地址读取完整模型列表", async (preset, listUrl) => {
    const ids = Array.from({ length: 1000 }, (_, i) => `model-${i}`);
    ids.push(`org/model:${"a".repeat(200)}`);
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ data: ids.map((id) => ({ id })) }));
    vi.stubGlobal("fetch", fetch);

    await expect(
      listGuideModels({
        endpoint: guidePresets[preset].endpoint,
        apiKey,
        signal: new AbortController().signal,
      }),
    ).resolves.toEqual(ids.sort());
    expect(fetch).toHaveBeenCalledWith(
      listUrl,
      expect.objectContaining({
        method: "GET",
        body: undefined,
        redirect: "error",
      }),
    );
  });

  it("使用 DeepSeek 模型公布的有效档位，即使模型 ID 未预置", async () => {
    const model = "deepseek-new";
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          data: [
            {
              id: model,
              name: " DeepSeek New ",
              effort: {
                supported_levels: ["high", "high", "max", "unsupported", 3],
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(reply("{}"));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    const [entry] = await listGuideModelCatalog({
      endpoint: guidePresets.deepseek.endpoint,
      apiKey,
      signal,
    });
    expect(entry).toEqual({
      id: model,
      name: "DeepSeek New",
      efforts: ["none", "high", "max"],
    });
    expect(guideModelEfforts("deepseek", model, entry.efforts)).toEqual(
      entry.efforts,
    );
    expect(guideModelEfforts(undefined, model, entry.efforts)).toEqual([]);

    await requestGuide({
      preset: "deepseek",
      apiKey,
      signal,
      text,
      model,
      effort: "max",
      reportedEfforts: entry.efforts,
    });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
      model,
      reasoning_effort: "max",
      thinking: { type: "enabled" },
    });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).not.toHaveProperty(
      "response_format",
    );
  });

  it("预置服务接受手填模型 ID 并使用固定接口", async () => {
    const fetch = vi.fn().mockResolvedValue(reply("{}"));
    vi.stubGlobal("fetch", fetch);
    const options = {
      preset: "openai" as const,
      endpoint,
      text,
      apiKey,
      signal: new AbortController().signal,
    };

    await requestGuide({
      ...options,
      model: "  org/model:new  ",
      effort: "high",
    });
    expect(fetch).toHaveBeenCalledWith(
      guidePresets.openai.endpoint,
      expect.anything(),
    );
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      model: "org/model:new",
      stream: false,
      messages: [
        { role: "system", content: guideSkill },
        { role: "user", content: text },
      ],
    });
  });

  it("按 OpenAI 模型支持的档位校验，并保留快照版本的设置", async () => {
    const fetch = vi.fn().mockResolvedValue(reply("{}"));
    vi.stubGlobal("fetch", fetch);
    const options = {
      preset: "openai" as const,
      text,
      apiKey,
      signal: new AbortController().signal,
    };
    expect(guideModelEfforts("openai", "gpt-6.3-astra")).toEqual([
      "low",
      "medium",
      "high",
      "xhigh",
      "max",
    ]);
    await expect(
      requestGuide({ ...options, model: "gpt-6.3-astra", effort: "none" }),
    ).rejects.toThrow("思考强度");
    expect(fetch).not.toHaveBeenCalled();
    await requestGuide({ ...options, model: "gpt-5.4-mini-2026-03-17" });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      reasoning_effort: "none",
      response_format: { type: "json_object" },
    });
  });

  it.each(["localhost", "127.0.0.1", "[::1]"])(
    "允许不带密钥的本机地址 %s",
    async (host) => {
      const fetch = vi.fn().mockResolvedValue(reply("{}"));
      vi.stubGlobal("fetch", fetch);
      const endpoint = `http://${host}:8080/v1/chat/completions`;
      const signal = new AbortController().signal;

      await requestGuide({ endpoint, model, apiKey: "", text, signal });

      expect(fetch).toHaveBeenCalledWith(
        endpoint,
        expect.objectContaining({
          headers: { "Content-Type": "application/json" },
        }),
      );
    },
  );

  it.each([
    "http://example.com/chat/completions",
    "http://127.0.0.1.example.com/chat/completions",
    "https://name:test-key@example.com/chat/completions",
    "https://example.com/chat/completions?%61pi-key=test-key",
    "https://example.com/chat/completions?access_token=test-key",
    "https://example.com/chat/completions#test-key",
    "https://example.com/v1",
  ])("拒绝无效地址 %s", async (endpoint) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;

    const request = requestGuide({ endpoint, model, apiKey, text, signal });
    await expect(request).rejects.toThrow(/模型接口|接口地址/);
    await expect(request).rejects.not.toThrow(apiKey);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("用固定错误文字报告服务拒绝，避免回显 API Key", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(apiKey, { status: 401 }));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;

    await expect(
      requestGuide({ endpoint, model, apiKey, text, signal }),
    ).rejects.toThrow(/^模型接口拒绝访问，请检查 API Key 和模型权限。$/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("取消进行中的模型请求，且取消后不发送请求", async () => {
    const fetch = vi.fn(waitUntilAborted);
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    const options = {
      endpoint,
      model,
      apiKey,
      text,
      signal: controller.signal,
    };

    const request = requestGuide(options);
    controller.abort();

    await expect(request).rejects.toThrow("已取消模型请求");
    await expect(requestGuide(options)).rejects.toThrow("已取消模型请求");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("接口未完成时结束请求", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(waitUntilAborted);
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;

    const expectation = expect(
      requestGuide({ endpoint, model, apiKey, text, signal }),
    ).rejects.toThrow("模型请求超时");
    await vi.advanceTimersByTimeAsync(120_000);

    await expectation;
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
