import { nextTick, reactive, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import GuideAssistant from "@/components/guideLab/GuideAssistant.vue";
import {
  guideCredentialsKey,
  type GuideService,
} from "@/utils/guideLab/credentials";
import { requestGuide } from "@/utils/guideLab/transport";

vi.mock("@/utils/guideLab/guideGraph", () => ({ buildGuideGraph: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

describe("内置服务", () => {
  function setup() {
    const credentials = {
      configured: { openai: true, deepseek: true },
      ready: Promise.resolve(),
      read: vi.fn(async (id: string) => id + "-test"),
      revision: ref(0),
      hidden: reactive<string[]>([]),
      services: reactive<GuideService[]>([]),
    };
    const w = mount(GuideAssistant, {
      props: { heroes: [], busy: false, addGuide: vi.fn() },
      global: {
        stubs: {
          GuideDraftEditor: {
            props: ["draft"],
            emits: ["apply"],
            template: `<button aria-label="确认导入" @click="$emit('apply', { ...draft, builds: [{...draft.builds[0],sets:'油赤子'}] })">{{draft.builds[0].sets}}</button>`,
          },
          ElPopover: {
            template: '<div><slot name="reference"/><slot/></div>',
            methods: { hide() {} },
          },
        },
        provide: { [guideCredentialsKey as symbol]: credentials },
      },
    });
    const field = (name: string) => w.get('[aria-label="' + name + '"]');
    const choose = async (name: string) => {
      const option = w
        .findAll(".picker .row")
        .find((btn) => btn.text() === name);
      if (!option) throw new Error("Missing " + name);
      await option.trigger("click");
    };
    return { w, field, credentials, choose };
  }

  it("按服务传递模型和思考强度，切换时保留各自选择、输入及已编辑的草稿", async () => {
    const fetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        Response.json({
          choices: [{ message: { content: '{"builds":[{"hero":"鬼吞"}]}' } }],
        }),
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const { w, field, credentials, choose } = setup();
    expect(w.find('[aria-label="手位模型"]').exists()).toBe(false);
    expect(w.find("input[type=password],input[type=url]").exists()).toBe(false);
    expect(w.find('[aria-label="思考强度"]').exists()).toBe(false);
    await field("攻略原文").setValue("鬼吞带油赤子");
    await choose("OpenAI");
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockResolvedValueOnce(
      Response.json({ data: [{ id: "gpt-5.4-nano" }] }),
    );
    await field("选择模型").trigger("click");
    await flushPromises();
    expect(fetch).toHaveBeenCalledWith(
      "https://api.openai.com/v1/models",
      expect.objectContaining({ method: "GET", body: undefined }),
    );
    fetch.mockClear();
    await choose("GPT-5.4 nano");
    await field("思考强度").setValue("2");
    await field("发送并分析").trigger("click");
    await flushPromises();
    expect(credentials.read).toHaveBeenCalledWith("openai");
    expect(fetch).toHaveBeenCalledWith(
      "https://api.openai.com/v1/chat/completions",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer openai-test",
        }),
      }),
    );
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      model: "gpt-5.4-nano",
      reasoning_effort: "medium",
      response_format: { type: "json_object" },
    });
    expect(w.text()).toContain("1 份配装");
    expect(w.find('[aria-label="御魂套装"]').exists()).toBe(false);
    expect(w.text()).not.toContain("逐句对照");
    await w.get(".view-draft").trigger("click");
    await field("确认导入").trigger("click");
    expect(w.props("addGuide")).toHaveBeenCalledWith(
      expect.objectContaining({
        builds: [expect.objectContaining({ sets: "油赤子" })],
      }),
      "builtin-sakura",
      "鬼吞带油赤子",
    );
    await choose("DeepSeek");
    expect(field("思考强度").attributes("max")).toBe("3");
    fetch.mockResolvedValueOnce(
      Response.json({ data: [{ id: "deepseek-v4-pro" }] }),
    );
    await field("选择模型").trigger("click");
    await flushPromises();
    await choose("V4 Pro");
    await field("思考强度").setValue("3");
    await field("攻略原文").setValue("对方协战，我方4孔雀5奶切。");
    await field("攻略原文").trigger("keydown", {
      key: "Enter",
      shiftKey: true,
    });
    await field("攻略原文").trigger("keydown", {
      key: "Enter",
      isComposing: true,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    await field("攻略原文").trigger("keydown", { key: "Enter" });
    await flushPromises();
    expect(fetch).toHaveBeenCalledWith(
      "https://api.deepseek.com/chat/completions",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer deepseek-test",
        }),
      }),
    );
    const body = JSON.parse(fetch.mock.calls[2][1].body);
    expect(body).toMatchObject({
      model: "deepseek-v4-pro",
      reasoning_effort: "max",
      thinking: { type: "enabled" },
    });
    expect(body.messages[1].content).toBe("对方协战，我方4孔雀5奶切。");
    expect(w.findAll(".ai-turn")).toHaveLength(2);
    await choose("OpenAI");
    expect(field("模型与思考强度").text()).toContain("GPT-5.4 nano");
    expect(field("思考强度").attributes("aria-valuetext")).toBe("中");
    await w.findAll(".response-label")[0].trigger("click");
    await w.get(".view-draft").trigger("click");
    expect(field("确认导入").text()).toBe("油赤子");
    w.unmount();
  });

  it("管理菜单只显示启用的服务，隐藏选中项时回到本地且不丢输入", async () => {
    const { w, field, credentials, choose } = setup();
    const items = () =>
      w.findAll('[aria-label="选择服务商"] .row').map((o) => o.text());
    expect(items()).toEqual(["内置小模型", "OpenAI", "DeepSeek", "管理…"]);
    await field("攻略原文").setValue("一段待编辑内容");
    await choose("OpenAI");
    await choose("管理…");
    expect(w.emitted("settings")).toEqual([["openai"]]);
    credentials.hidden.push("openai");
    await nextTick();
    expect(items()).toEqual(["内置小模型", "DeepSeek", "管理…"]);
    expect(field("AI 来源").text()).toBe("内置小模型");
    await field("载入攻略示例").setValue("skill");
    expect(w.find('[aria-label="AI 返回的 JSON"]').exists()).toBe(true);
    await w.get(".compose-tools button.link").trigger("click");
    expect((field("攻略原文").element as HTMLTextAreaElement).value).toBe(
      "一段待编辑内容",
    );
    expect(credentials.read).not.toHaveBeenCalled();
    w.unmount();
  });
  it("新建服务按名称列出，发送时仅读取该服务对应地址的密钥", async () => {
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        choices: [{ message: { content: '{"builds":[{"hero":"鬼吞"}]}' } }],
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const { w, field, credentials, choose } = setup();
    const endpoint = "https://first.example/v1/chat/completions";
    credentials.services.push({
      id: "custom-123",
      name: "我的服务",
      endpoint,
      model: "one",
      models: ["one", "two"],
    });
    await nextTick();
    expect(field("选择服务商").text()).toContain("我的服务");
    await choose("我的服务");
    await choose("two");
    await field("攻略原文").setValue("鬼吞");
    await field("发送并分析").trigger("click");
    await flushPromises();
    expect(credentials.read).toHaveBeenCalledExactlyOnceWith(
      "custom-123",
      endpoint,
    );
    expect(fetch.mock.calls[0][0]).toBe(endpoint);
    expect(JSON.parse(fetch.mock.calls[0][1].body).model).toBe("two");
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer custom-123-test",
    );
    credentials.services.pop();
    await nextTick();
    expect(field("AI 来源").text()).toBe("内置小模型");
    w.unmount();
  });
  it("取消和接口报错都还原原文，不生成空回复", async () => {
    const fetch = vi
      .fn()
      .mockImplementationOnce(
        (_url, init) =>
          new Promise((_ok, fail) =>
            init.signal.addEventListener("abort", fail),
          ),
      )
      .mockResolvedValueOnce(new Response("", { status: 401 }));
    vi.stubGlobal("fetch", fetch);
    const { w, field, choose, credentials } = setup();
    await choose("OpenAI");
    await field("攻略原文").setValue("待分析的原文");
    await field("发送并分析").trigger("click");
    await flushPromises();
    expect(w.get("[role=status]").text()).toContain("待分析的原文");
    await field("取消请求").trigger("click");
    await flushPromises();
    expect((field("攻略原文").element as HTMLTextAreaElement).value).toBe(
      "待分析的原文",
    );
    await field("发送并分析").trigger("click");
    await flushPromises();
    expect(w.get("[role=alert]").text()).toContain("拒绝访问");
    expect((field("攻略原文").element as HTMLTextAreaElement).value).toBe(
      "待分析的原文",
    );
    expect(w.findAll(".ai-turn")).toHaveLength(0);
    credentials.revision.value++;
    await nextTick();
    expect(w.find("[role=alert]").exists()).toBe(false);
    expect((field("攻略原文").element as HTMLTextAreaElement).value).toBe(
      "待分析的原文",
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    w.unmount();
  });
  it("目录可刷新，手填未知型号可直接发出且不附加思考参数", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ id: "new-model" }] }))
      .mockResolvedValueOnce(Response.json({ data: [{ id: "new-model-v2" }] }))
      .mockResolvedValueOnce(
        Response.json({
          choices: [{ message: { content: '{"builds":[{"hero":"阎魔"}]}' } }],
        }),
      );
    vi.stubGlobal("fetch", fetch);
    const { w, field, choose } = setup();
    await choose("OpenAI");
    await field("选择模型").trigger("click");
    await flushPromises();
    expect(w.find('[title="new-model"]').exists()).toBe(true);
    await field("刷新模型列表").trigger("click");
    await flushPromises();
    expect(w.find('[title="new-model-v2"]').exists()).toBe(true);
    await field("搜索或输入模型 ID").setValue("my-model-123");
    await field("搜索或输入模型 ID").trigger("keydown", { key: "Enter" });
    await field("攻略原文").setValue("阎魔散件");
    await field("发送并分析").trigger("click");
    await flushPromises();
    const body = JSON.parse(fetch.mock.calls[2][1].body);
    expect(body.model).toBe("my-model-123");
    expect(body).not.toHaveProperty("reasoning_effort");
    expect(body).not.toHaveProperty("response_format");
    w.unmount();
  });
  it("优先显示新版本且按模型切换档位，切回时沿用原选择", async () => {
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        data: [
          "gpt-4.1",
          "gpt-6.2-sol",
          "gpt-6.3-astra",
          "gpt-6.1-terra",
          "gpt-5.4-mini",
        ].map((id) => ({ id })),
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const { w, field, choose, credentials } = setup();
    await choose("OpenAI");
    await field("选择模型").trigger("click");
    await flushPromises();
    expect(
      w.findAll("button.row[title]").map((item) => item.attributes("title")),
    ).toEqual([
      "gpt-5.4-mini",
      "gpt-6.3-astra",
      "gpt-6.2-sol",
      "gpt-6.1-terra",
      "gpt-4.1",
    ]);
    await choose("GPT-6.3 Astra");
    await field("思考强度").setValue("2");
    expect(field("思考强度").attributes("aria-valuetext")).toBe("高");
    await field("选择模型").trigger("click");
    await choose("GPT-6.1 Terra");
    expect(field("思考强度").attributes("max")).toBe("5");
    await field("选择模型").trigger("click");
    await choose("GPT-6.3 Astra");
    expect(field("思考强度").attributes("aria-valuetext")).toBe("高");
    expect(fetch).toHaveBeenCalledTimes(1);
    credentials.revision.value++;
    await nextTick();
    await field("选择模型").trigger("click");
    await flushPromises();
    expect(fetch).toHaveBeenCalledTimes(2);
    w.unmount();
  });
  it("切换服务时取消过期查询，列表失败保留手动选择", async () => {
    const fetch = vi
      .fn()
      .mockImplementationOnce(
        (_url, init) =>
          new Promise((_ok, fail) =>
            init.signal.addEventListener("abort", fail),
          ),
      )
      .mockResolvedValueOnce(new Response("", { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    const { w, field, choose } = setup();
    await choose("OpenAI");
    await field("选择模型").trigger("click");
    await flushPromises();
    await choose("DeepSeek");
    await flushPromises();
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    await field("刷新模型列表").trigger("click");
    await flushPromises();
    expect(w.get('[role="alert"]').text()).toContain("拒绝访问");
    expect(w.find('[aria-label="搜索或输入模型 ID"]').exists()).toBe(true);
    w.unmount();
  });
  it("缺少密钥时不发请求，输出截断时返回明确提示", async () => {
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        choices: [{ finish_reason: "length", message: { content: "{" } }],
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const options = {
      preset: "openai" as const,
      text: "abc",
      signal: new AbortController().signal,
    };
    await expect(requestGuide({ ...options, apiKey: " " })).rejects.toThrow(
      "API Key",
    );
    expect(fetch).not.toHaveBeenCalled();
    await expect(requestGuide({ ...options, apiKey: "test" })).rejects.toThrow(
      "截断",
    );
  });
});
