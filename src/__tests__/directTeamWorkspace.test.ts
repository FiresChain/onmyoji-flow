import { guideHeightLimit } from "@/types/dojo";
import { dreamFlightId } from "@/configs/originals";
import { defaultPvpTheme } from "@/configs/pvpThemes";
import { DEFAULT_TEAM_TEMPLATE_ID } from "@/configs/teamTemplates";
import { workspaceProject } from "@/utils/guideDocument";
import { linkedTeamTheme } from "@/utils/linkedTeamArt";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type LogicFlow from "@logicflow/core";
import { defineComponent, h, nextTick } from "vue";
import { useFilesStore } from "@/ts/useStore";
import {
  createLogicFlowScope,
  destroyLogicFlowInstance,
  getLogicFlowInstance,
  setLogicFlowInstance,
} from "@/ts/useLogicFlow";
import { useTeamPasteChoices } from "@/components/composables/useTeamPasteChoices";
import { useDojoWorkspace } from "@/components/composables/useDojoWorkspace";
import {
  sectionResizeEvent,
  setLongMinimumEvent,
  measureSectionEvent,
} from "@/utils/longSectionCanvas";
import {
  applyTeamEntryDraft,
  createTeamEntryDraft,
  newDojoEntry,
  replaceTeamEntryMember,
} from "@/utils/teamEntryEdit";
import { useWorkspaceEditors } from "@/components/composables/useWorkspaceEditors";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { appendGuideDraft } from "@/utils/guideLab/appendGuide";
import {
  buildDojoGraph,
  hasLegacyGuideDetails,
  hasLegacyConfigPages,
} from "@/utils/dojoGraph";
import { parseGuideDraft } from "@/utils/guideLab/draft";
import {
  createGuideProject,
  buildGuideProjectGraph,
} from "@/utils/guideLab/guideProject";
import {
  CURRENT_SCHEMA_VERSION,
  DefaultNodeStyle,
  type GraphDocument,
} from "@/ts/schema";

const decode = vi.hoisted(() => vi.fn());
const scan = vi.hoisted(() => vi.fn());
const attach = vi.hoisted(() => vi.fn());
const confirm = vi.hoisted(() => vi.fn());
vi.mock("@/utils/flowConfirm", () => ({ confirmFlowAction: confirm }));
vi.mock("@/utils/pastedImageNode", () => ({
  preparePastedImage: async (file: File) => ({
    url: file.name,
    width: 320,
    height: 240,
  }),
  insertPastedImage: attach,
}));
vi.mock("@/utils/teamCodeService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/teamCodeService")>()),
  createTeamCodeBatchDecoder: () => decode,
  decodeTeamCodeFromQrImage: scan,
}));
vi.mock("@/ts/useGlobalMessage", () => ({
  useGlobalMessage: () => ({ showMessage: vi.fn() }),
}));

const sample = {
  teamName: "清理见习",
  slotCount: 6,
  formation: {
    version: 1,
    members: Array.from({ length: 6 }, (_, index) => ({
      index,
      kind: index ? "shikigami" : "onmyoji",
      occupied: index < 2,
      id: index === 0 ? 10 : index === 1 ? 389 : null,
      skills: [],
      yuhunSetGroups: [],
      twoPieceEffectIds: [],
    })),
  },
  entities: [
    {
      index: 1,
      kind: "shikigami",
      occupied: true,
      shikigamiId: 389,
      yuhunConfigEnabled: false,
    },
  ],
  editableTargets: [],
};
const scope = createLogicFlowScope();
let choices: ReturnType<typeof useTeamPasteChoices>;
let flow: ReturnType<typeof useDojoWorkspace>;
let store: ReturnType<typeof useFilesStore>;
let graph: GraphDocument;
let editors: ReturnType<typeof useWorkspaceEditors>;
let dispose: () => void;
beforeEach(async () => {
  setActivePinia(createPinia());
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "direct-workspace",
        libraries: {
          shikigami: [{ id: "389", names: { zh: "须佐之男" } }],
          onmyoji: [{ id: "10", names: { zh: "晴明" } }],
          onmyojiSkill: [],
          yuhun: [],
          hunling: [],
        },
      }),
    }),
  );
  await loadAssetCatalog();
  scan.mockReset();
  attach.mockReset();
  confirm.mockReset().mockResolvedValue(undefined);
  decode.mockReset().mockResolvedValue(sample);
  store = useFilesStore();
  store.bindLogicFlowScope(scope);
  store.initializeWithPrompt();
  graph = { nodes: [], edges: [] };
  setLogicFlowInstance(
    {
      on: vi.fn(),
      off: vi.fn(),
      destroy: vi.fn(),
      clearSelectElements: vi.fn(),
      getGraphRawData: () => graph,
      getNodeModelById: () => undefined,
      getTransform: () => ({
        SCALE_X: 1,
        SCALE_Y: 1,
        TRANSLATE_X: 0,
        TRANSLATE_Y: 0,
      }),
      zoom: vi.fn(),
      translate: vi.fn(),
      render: (next: GraphDocument) => {
        graph = next;
      },
    } as unknown as LogicFlow,
    scope,
  );
  const wrapper = mount(
    defineComponent({
      setup() {
        choices = useTeamPasteChoices();
        flow = useDojoWorkspace({
          pasteChoices: choices,
          store,
          scope,
          showTree: vi.fn(),
          focusCanvas: vi.fn(),
        });
        editors = useWorkspaceEditors(flow);
        return () => h("div");
      },
    }),
  );
  dispose = () => wrapper.unmount();
});
afterEach(() => {
  dispose();
  store.$dispose();
  destroyLogicFlowInstance(scope);
  vi.unstubAllGlobals();
});

it("常规倚梦飞行在空白稿套用常用内容，切换方向和重开后可以恢复跟随题图", async () => {
  const id = store.activeFileId;
  const cover = {
    kind: "cover",
    url: "https://example.com/cover.webp",
  } as const;
  const author = {
    kind: "author",
    name: "晴明",
    bio: "阵容整理\n御魂实测",
    avatar: "https://example.com/avatar.webp",
    showName: true,
    showBio: true,
    showAvatar: false,
  } as const;
  flow.content.library = {
    items: [{ ...author, id: "author" }],
    defaults: { author: "author" },
  };
  flow.configure({ theme: dreamFlightId });
  flow.content.open();
  expect(flow.content.current?.author).toEqual(author);
  expect(flow.content.apply(cover)).toBe(true);
  expect(graph.nodes).toHaveLength(0);

  const field = (key: string) =>
    graph.nodes.find((node) => node.id.endsWith(`_page_${key}`))?.properties;
  await flow.importSources(id, undefined, ["#TA#first"]);
  expect(field("cover")?.image?.url).toBe(cover.url);
  expect(field("author")?.text?.content).toContain(author.name);
  expect(field("avatar")).toBeUndefined();

  flow.configure({ layout: "cover" });
  expect(field("cover")?.image?.url).toBe(cover.url);
  expect(field("bio")?.text?.content).toContain("御魂实测");
  const entries = JSON.stringify(flow.project.value.entries);
  const hasCode = () =>
    graph.nodes.some(
      (n) =>
        n.properties.templateBinding?.kind === "teamQr" &&
        n.properties.image?.url,
    );
  expect(hasCode()).toBe(true);
  flow.configure({ theme: "builtin-moon" });
  expect(graph.nodes.some((n) => n.id.startsWith("videoCover_"))).toBe(true);
  expect(field("bio")).toBeUndefined();
  expect(JSON.stringify(flow.project.value.entries)).toBe(entries);
  flow.configure({ theme: dreamFlightId });
  expect(hasCode()).toBe(true);
  expect(field("cover")?.image?.url).toBe(cover.url);
  expect(field("bio")?.text?.content).toContain("御魂实测");
  flow.configure({ theme: "builtin-moon" });
  const saved = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: store.fileList,
      activeFileId: id,
      activeFile: store.getTab(id)?.name,
    }),
  );
  expect(store.importData(saved)).toBe(true);
  flow.configure({ theme: dreamFlightId });
  expect(field("bio")?.text?.content).toContain("御魂实测");
  flow.content.open();
  expect(flow.content.current).toMatchObject({
    author,
    cover,
    followTheme: false,
  });
  field("cover")!.image!.url = "https://example.com/edited-cover.webp";
  expect(flow.content.apply({ kind: "cover", url: "" })).toBe(true);
  const wideCover = field("cover")?.image?.url;
  expect(wideCover).toMatch(/^data:image\/webp/);
  expect(flow.content.current?.followTheme).toBe(true);
  flow.configure({ layout: "portrait" });
  expect(field("cover")?.image?.url).toBe(linkedTeamTheme(dreamFlightId).art);
  expect(field("cover")?.image?.url).not.toBe(wideCover);
});

it("常规换主题仅在丢失手动修改时确认，取消保留原图，确认后切换并可撤销", async () => {
  const id = store.activeFileId;
  flow.configure({ theme: "builtin-moon" });
  await flow.importSources(id, undefined, ["#TA#first"]);
  await flow.configure({ theme: "builtin-sakura" });
  expect(confirm).not.toHaveBeenCalled();
  const labels = graph.nodes
    .filter((n) => n.properties.text?.content)
    .slice(0, 2);
  expect(labels).toHaveLength(2);
  labels.forEach((n, i) => {
    n.properties.text!.content = "自定义名称" + i;
  });
  flow.history.open(store.getTab(id)!);
  const prior = graph;
  const entries = flow.project.value.entries;
  confirm.mockRejectedValueOnce("cancel");
  await flow.configure({ theme: dreamFlightId });
  expect(confirm).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      title: "切换主题",
      message: expect.stringContaining("2 个图层"),
      action: "确认切换",
      cancel: "取消",
    }),
  );
  expect(graph).toBe(prior);
  expect(flow.project.value.theme).toBe("builtin-sakura");
  await flow.configure({ theme: dreamFlightId });
  expect(flow.project.value.theme).toBe(dreamFlightId);
  expect(flow.project.value.entries).toEqual(entries);
  expect(
    graph.nodes.some((n) => n.properties.text?.content === "自定义名称0"),
  ).toBe(false);
  flow.history.controls.undo();
  expect(flow.project.value.theme).toBe("builtin-sakura");
  expect(
    graph.nodes.some((n) => n.properties.text?.content === "自定义名称0"),
  ).toBe(true);
});

it("常规画布可切换方向，移除图层后须确认删除残留阵容才切换模式", async () => {
  const id = store.activeFileId;
  expect(flow.project.value.layout).toBe("portrait");
  flow.configure({ layout: "cover", theme: "builtin-ink" });
  await flow.importSources(id, undefined, ["#TA#first"]);
  expect(graph.nodes.some((n) => n.id.startsWith("videoCover_"))).toBe(true);
  expect(flow.roots.value[0].entries[0].title).toBe("清理见习");
  flow.configure({ layout: "portrait" });
  expect(
    graph.nodes.some(
      (n) =>
        n.properties.templateBinding?.kind === "teamQr" &&
        n.properties.image?.url,
    ),
  ).toBe(true);
  const again = flow.importSources(id, undefined, ["#TA#first"]);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(1));
  choices.answer("convert");
  await again;
  expect(flow.roots.value[0].entries).toHaveLength(2);
  const drawn = graph;
  await flow.switchMode(id);
  expect(flow.project.value.layout).toBe("portrait");
  expect(graph).toBe(drawn);
  expect(confirm).not.toHaveBeenCalled();

  graph = { nodes: [], edges: [] };
  const saved = store.getTab(id)?.teamOutput;
  const selected = flow.selected.value;
  expect(flow.modeSwitchDisabledReason(id)).toBeUndefined();
  confirm.mockRejectedValueOnce("cancel");
  await flow.switchMode(id);
  expect(confirm).toHaveBeenCalledWith(
    expect.objectContaining({
      title: "切换为 PVP 画布",
      action: "删除并切换",
      destructive: true,
    }),
  );
  expect(store.getTab(id)?.teamOutput).toBe(saved);
  expect(flow.selected.value).toBe(selected);
  await flow.switchMode(id);
  expect(flow.project.value.layout).toBe("dojo");
  expect(flow.project.value.entries).toHaveLength(0);
  expect(flow.selected.value).toBe("");
  expect(graph.nodes).toHaveLength(0);
  expect(flow.project.value).toMatchObject({
    theme: defaultPvpTheme,
    dojoLayout: "long",
    longEdition: "article",
  });
  await flow.switchMode(id);
  expect(flow.project.value.layout).toBe("portrait");
  expect(flow.project.value.theme).toBe(DEFAULT_TEAM_TEMPLATE_ID);
  expect(graph.nodes).toHaveLength(0);
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(decode).toHaveBeenCalledTimes(1);
  expect(store.fileList).toHaveLength(1);
  expect(JSON.stringify(store.fileList)).not.toContain("#TA#first");
});

it("活动画布按实时节点和连线判断，非活动画布按保存图判断", async () => {
  const id = store.activeFileId;
  const file = store.getTab(id)!;
  const blank = { nodes: [], edges: [] };
  const withNote = {
    nodes: [
      { id: "note", type: "text", properties: { style: DefaultNodeStyle } },
    ],
    edges: [],
  };
  const reason = "只有空白画布可以切换模式";
  file.graphRawData = blank;
  graph = withNote;
  expect(flow.modeSwitchDisabledReason(id)).toBe(reason);
  await flow.switchMode(id);
  expect(graph).toBe(withNote);
  expect(flow.project.value.layout).toBe("portrait");

  graph = {
    nodes: [],
    edges: [{ id: "edge", sourceNodeId: "a", targetNodeId: "b" }],
  };
  expect(flow.modeSwitchDisabledReason(id)).toBe(reason);
  await flow.switchMode(id);
  expect(graph.edges).toHaveLength(1);
  expect(flow.project.value.layout).toBe("portrait");

  graph = blank;
  flow.create(true);
  const activeId = store.activeFileId;
  file.graphRawData = withNote;
  expect(flow.modeSwitchDisabledReason(id)).toBe(reason);
  await flow.switchMode(id);
  expect(store.activeFileId).toBe(activeId);
  expect(store.getTab(id)?.teamOutput?.layout).not.toBe("dojo");

  file.graphRawData = blank;
  expect(flow.modeSwitchDisabledReason(id)).toBeUndefined();
  await flow.switchMode(id);
  expect(store.activeFileId).toBe(id);
  expect(flow.project.value.layout).toBe("dojo");
  expect(confirm).not.toHaveBeenCalled();
});

it.each(["切走标签", "新增图层", "更新草稿"])(
  "确认删除仅有文字攻略的 PVP 画布期间%s，原修改不生效",
  async (change) => {
    const id = store.activeFileId;
    await flow.switchMode(id);
    const original = flow.project.value;
    const draft = parseGuideDraft({
      title: "斗技翻牌",
      matchups: [{ condition: "内战", base: [{ picks: [["须佐之男"]] }] }],
    });
    flow.saveDojo(original, appendGuideDraft(original, draft));
    graph = { nodes: [], edges: [] };

    let accept!: () => void;
    confirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        accept = resolve;
      }),
    );
    const switching = flow.switchMode(id);
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: "切换为常规画布", destructive: true }),
    );
    if (change === "切走标签") {
      flow.create(false);
    } else if (change === "新增图层") {
      graph = {
        nodes: [
          { id: "note", type: "text", properties: { style: DefaultNodeStyle } },
        ],
        edges: [],
      };
    } else {
      const project = flow.project.value;
      flow.saveDojo(project, { ...project, title: "新标题" });
      graph = { nodes: [], edges: [] };
    }
    const output = store.getTab(id)?.teamOutput;
    const activeId = store.activeFileId;
    const currentGraph = graph;
    accept();
    await switching;
    expect(store.getTab(id)?.teamOutput).toBe(output);
    expect(workspaceProject(output)?.guide?.draft).toEqual(draft);
    expect(store.activeFileId).toBe(activeId);
    expect(graph).toBe(currentGraph);
  },
);

it("导入尚未完成时切走标签，迟到的结果不能改动任一画布", async () => {
  let resolve!: (value: typeof sample) => void;
  decode.mockReturnValueOnce(
    new Promise<typeof sample>((done) => {
      resolve = done;
    }),
  );
  const load = flow.importSources(store.activeFileId, undefined, [
    "#TA#pending",
  ]);
  await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce());
  flow.create(true);
  await nextTick();
  resolve(sample);
  await load;
  expect(flow.project.value.layout).toBe("dojo");
  expect(flow.busy.value).toBe(false);
  expect(flow.roots.value.map((r) => r.entries.length)).toEqual([0, 0]);
  expect(graph.nodes).toHaveLength(0);
});

const clipboardCode = "#TA#eJxrZ2RlmjaDn8mGYdIkJtZJ";
const clipboardImage = new File(["sample"], "剪贴板.png", {
  type: "image/png",
});

it("粘贴时本地排除无二维码、非阵容二维码和格式错误的伪阵容码", async () => {
  scan
    .mockRejectedValueOnce(new Error("未识别到二维码"))
    .mockResolvedValueOnce("https://example.invalid/")
    .mockResolvedValueOnce("#TA#not_a_valid_team_code");
  await flow.pasteInputs(store.activeFileId, undefined, [
    clipboardImage,
    clipboardImage,
    clipboardImage,
  ]);
  expect(attach).toHaveBeenCalledTimes(3);
  expect(decode).not.toHaveBeenCalled();
  expect(flow.failures.value).toEqual([]);
  expect(store.getTab()?.name).toBe("画布 1");
});

it("首次粘贴按标题命名，追加另一码、重开和手动命名都不再自动改名", async () => {
  const id = store.activeFileId;
  scan.mockResolvedValueOnce(clipboardCode);
  await flow.pasteInputs(id, undefined, [clipboardImage]);
  expect(store.getTab()?.label).toBe(sample.teamName);
  expect(attach).not.toHaveBeenCalled();
  decode.mockResolvedValueOnce({ ...sample, teamName: "第二套" });
  await flow.pasteInputs(id, undefined, [clipboardCode + "AAAA"]);
  expect(flow.project.value.entries.map((e) => e.title)).toEqual([
    sample.teamName,
    "第二套",
  ]);
  expect(store.getTab()?.name).toBe(sample.teamName);
  const doc = JSON.parse(
    JSON.stringify({
      fileList: store.fileList,
      schemaVersion: "1.0.0",
      activeFileId: id,
    }),
  );
  expect(store.importData(doc)).toBe(true);
  expect(store.getTab()?.isDefaultName).toBe(false);
  graph = { nodes: [], edges: [] };
  flow.create(false);
  const next = store.activeFileId;
  store.renameFile(next, "自定义");
  await flow.pasteInputs(next, undefined, [clipboardCode]);
  expect(store.getTab()?.name).toBe("自定义");
});

it("切换画布后，旧的图片识别结果不能落到新页", async () => {
  let release!: (result: string) => void;
  scan.mockReturnValueOnce(
    new Promise<string>((resolve) => {
      release = resolve;
    }),
  );
  const pending = flow.pasteInputs(store.activeFileId, undefined, [
    clipboardImage,
  ]);
  await vi.waitFor(() => expect(scan).toHaveBeenCalledOnce());
  flow.create(false);
  release("unrelated");
  await pending;
  expect(attach).not.toHaveBeenCalled();
  expect(decode).not.toHaveBeenCalled();
});

it("先在本地决定是否只贴图片，记住首次偏好后不再扫描图片", async () => {
  choices.settings.mode = "ask";
  scan.mockResolvedValue(clipboardCode);
  const paste = flow.pasteInputs(store.activeFileId, undefined, [
    clipboardImage,
  ]);
  await vi.waitFor(() =>
    expect(choices.prompt.value).toMatchObject({
      hasImage: true,
      duplicates: 0,
    }),
  );
  expect(decode).not.toHaveBeenCalled();
  choices.answer("image", true);
  await paste;
  await flow.pasteInputs(store.activeFileId, undefined, [clipboardImage]);
  expect(scan).toHaveBeenCalledOnce();
  expect(decode).not.toHaveBeenCalled();
  expect(attach).toHaveBeenCalledTimes(2);
  expect(store.getTab()?.isDefaultName).toBe(true);
  expect(useTeamPasteChoices().settings.mode).toBe("image");
});
it("同画布重复导入每次询问，取消不改原稿，新增时只追加一队", async () => {
  const id = store.activeFileId;
  scan.mockResolvedValue(clipboardCode);
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  const first = graph;
  const original = flow.project.value.entries[0];
  const paste = flow.pasteInputs(id, undefined, [clipboardImage]);
  await vi.waitFor(() =>
    expect(choices.prompt.value).toMatchObject({
      title: "清理见习",
      hasImage: true,
      duplicates: 1,
    }),
  );
  choices.answer("cancel");
  await paste;
  expect(graph).toBe(first);
  const text = flow.pasteInputs(id, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(1));
  choices.answer("convert");
  await text;
  expect(flow.project.value.entries).toHaveLength(2);
  expect(flow.project.value.entries[0]).toEqual(original);
  expect(flow.project.value.entries[1].id).not.toBe(original.id);
  expect(decode).toHaveBeenCalledOnce();
});
it("批次内和已有的重复码只确认一次，取消整批或按顺序全部新增", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  const next = clipboardCode + "AAAA";
  const batch = [clipboardCode, next, next];
  const load = flow.importSources(id, undefined, batch);
  await vi.waitFor(() =>
    expect(choices.prompt.value).toMatchObject({
      batch: true,
      count: 3,
      duplicates: 2,
    }),
  );
  choices.answer("cancel");
  await load;
  expect(decode).toHaveBeenCalledOnce();
  expect(flow.project.value.entries).toHaveLength(1);
  const all = flow.importSources(id, undefined, batch);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(2));
  choices.answer("convert");
  await all;
  const entries = flow.project.value.entries;
  expect(entries).toHaveLength(4);
  expect(new Set(entries.map((e) => e.id)).size).toBe(4);
  expect(entries[1].fingerprint).toBe(entries[0].fingerprint);
  expect(entries[2].fingerprint).not.toBe(entries[0].fingerprint);
  expect(entries[3].fingerprint).toBe(entries[2].fingerprint);
  expect(decode).toHaveBeenCalledTimes(2);
});
it("跨画布不判重，切走会取消正在等待选择的导入", async () => {
  const id = store.activeFileId;
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  const stale = flow.pasteInputs(id, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(1));
  flow.create(false);
  await stale;
  expect(choices.prompt.value).toBeUndefined();
  expect(workspaceProject(store.getTab(id)?.teamOutput)?.entries).toHaveLength(
    1,
  );
  graph = { nodes: [], edges: [] };
  await flow.pasteInputs(store.activeFileId, undefined, [clipboardCode]);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(choices.prompt.value).toBeUndefined();
});
async function reopenLocalWorkspace() {
  const id = store.activeFileId;
  vi.useFakeTimers();
  try {
    store.updateTab();
    vi.advanceTimersByTime(1100);
  } finally {
    vi.useRealTimers();
  }
  expect(store.saveWarning).toBe("");
  await store.initializeWithPrompt();
  expect(store.activeFileId).toBe(id);
  graph = JSON.parse(JSON.stringify(store.getTab()?.graphRawData));
}

it("隐藏二维码的 JSON 重开仍可显示，旧稿缺码时重复新增不会回填原队", async () => {
  const id = store.activeFileId;
  flow.configure({ theme: dreamFlightId, showQr: false });
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  const entry = flow.project.value.entries[0];
  const payload = JSON.stringify(store.workspaceDocument());
  expect(payload).not.toContain(clipboardCode);
  const doc = JSON.parse(payload);
  const file = doc.fileList[0];
  const url = file.qrImages[`${entry.id}:${entry.fingerprint}`];
  expect(url).toMatch(/^data:image\/png;base64,/);
  expect(JSON.stringify(file.graphRawData)).not.toContain(url);
  expect(store.importData(doc)).toBe(true);
  expect(flow.project.value.showQr).toBe(false);
  expect(flow.qrProblems.value).toHaveLength(0);
  flow.configure({ showQr: true });
  expect(graph.nodes.some((n) => n.properties.image?.url === url)).toBe(true);
  expect(store.workspaceDocument().fileList[0].qrImages).toBeUndefined();
  delete file.qrImages;
  expect(store.importData(doc)).toBe(true);
  graph = file.graphRawData;
  flow.configure({ showQr: true });
  expect(flow.qrProblems.value).toMatchObject([{ entryId: entry.id }]);
  const again = flow.pasteInputs(id, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(1));
  choices.answer("convert");
  await again;
  expect(flow.project.value.entries).toHaveLength(2);
  expect(flow.qrProblems.value).toMatchObject([{ entryId: entry.id }]);
  const codes = graph.nodes.filter(
    (n) =>
      n.properties.templateBinding?.kind === "teamQr" &&
      n.properties.image?.url,
  );
  expect(codes.map((n) => n.properties.meta?.teamCardId)).toEqual([
    flow.project.value.entries[1].id,
  ]);
  expect(decode).toHaveBeenCalledOnce();
});

it("树留白粘贴按新画布查重，保留当前画布，下一次粘贴追加到新页", async () => {
  const first = store.activeFileId;
  await flow.pasteInputs(first, undefined, [clipboardCode]);
  const previous = JSON.stringify(store.getTab(first)?.graphRawData);
  flow.pasteNew.value = true;
  await flow.pasteInputs(first, undefined, [clipboardCode]);
  expect(store.fileList).toHaveLength(2);
  expect(flow.pasteNew.value).toBe(false);
  expect(store.activeFileId).not.toBe(first);
  expect(store.getTab()?.name).toBe(sample.teamName);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(JSON.stringify(store.getTab(first)?.graphRawData)).toBe(previous);
  await flow.pasteInputs(store.activeFileId, undefined, [
    clipboardCode + "AAAA",
  ]);
  expect(flow.project.value.entries).toHaveLength(2);
  expect(store.fileList).toHaveLength(2);
});

it("树留白粘贴取消、无效文字和解码失败不会创建空白页", async () => {
  const id = store.activeFileId;
  flow.pasteNew.value = true;
  choices.settings.mode = "ask";
  const load = flow.pasteInputs(id, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value).toBeDefined());
  choices.answer("cancel");
  await load;
  await flow.pasteInputs(id, undefined, ["#TA#broken"]);
  expect(decode).not.toHaveBeenCalled();
  choices.settings.mode = "auto";
  decode.mockRejectedValueOnce(new Error("无效阵容"));
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  expect(store.fileList).toHaveLength(1);
  expect(store.activeFileId).toBe(id);
  expect(flow.pasteNew.value).toBe(true);
  await flow.activate(id);
  expect(flow.pasteNew.value).toBe(false);
});

it("批量导入中途取消会放弃整批，迟到的结果不会解除下一批的遮罩", async () => {
  const id = store.activeFileId;
  const before = graph;
  let late!: (data: typeof sample) => void;
  let finish!: (data: typeof sample) => void;
  decode
    .mockResolvedValueOnce(sample)
    .mockReturnValueOnce(
      new Promise<typeof sample>((resolve) => {
        late = resolve;
      }),
    )
    .mockReturnValueOnce(
      new Promise<typeof sample>((resolve) => {
        finish = resolve;
      }),
    );
  const first = flow.importSources(id, undefined, [
    clipboardCode,
    clipboardCode + "AAAA",
  ]);
  await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(2));
  expect(flow.busy.value).toBe(true);
  expect(flow.progress.value).toBe("正在导入 2 / 2");
  expect(graph).toBe(before);
  flow.cancel();
  expect(decode.mock.calls[1][1].signal.aborted).toBe(true);
  expect(flow.busy.value).toBe(false);
  expect(flow.progress.value).toBe("");
  const second = flow.importSources(id, undefined, [clipboardCode + "BBBB"]);
  await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(3));
  late(sample);
  await first;
  expect(graph).toBe(before);
  expect(flow.busy.value).toBe(true);
  expect(flow.progress.value).toBe("正在导入 1 / 1");
  finish({ ...sample, teamName: "新一批" });
  await second;
  expect(flow.busy.value).toBe(false);
  expect(flow.project.value.entries.map((entry) => entry.title)).toEqual([
    "新一批",
  ]);
});

it("跨页移动沿用目标横版预设，清除来源卡片但保留未保存的独立图层，移动回来恢复原码", async () => {
  const source = store.activeFileId;
  await flow.pasteInputs(source, undefined, [clipboardCode]);
  const entry = flow.project.value.entries[0];
  flow.create(false);
  const target = store.activeFileId;
  graph = { nodes: [], edges: [] };
  flow.configure({ layout: "cover", theme: "builtin-ink", showNames: false });
  await flow.activate(source);
  graph = JSON.parse(JSON.stringify(store.getTab(source)!.graphRawData));
  graph.nodes.push({
    id: "note",
    type: "textNode",
    x: 12,
    y: 42,
    zIndex: 3,
    properties: {
      meta: { name: "手动说明" },
      style: DefaultNodeStyle,
      text: { rich: false, content: "保留我" },
    },
  });
  await flow.transfer({ fromRoot: source, toRoot: target, entryId: entry.id });
  expect(store.activeFileId).toBe(target);
  expect(flow.selected.value).toBe(entry.id);
  expect(workspaceProject(store.getTab(source)?.teamOutput)?.entries).toEqual(
    [],
  );
  expect(
    (store.getTab(source)?.graphRawData as GraphDocument).nodes.map(
      (n) => n.id,
    ),
  ).toEqual(["note"]);
  expect(flow.project.value).toMatchObject({
    theme: "builtin-ink",
    layout: "cover",
    showNames: false,
  });
  expect(graph.nodes.some((n) => n.id.startsWith("videoCover_"))).toBe(true);
  expect(
    graph.nodes.some((n) => n.properties.templateBinding?.kind === "teamQr"),
  ).toBe(false);
  await flow.transfer({ fromRoot: target, toRoot: source, entryId: entry.id });
  expect(store.activeFileId).toBe(source);
  expect(
    graph.nodes.some(
      (n) =>
        n.properties.templateBinding?.kind === "teamQr" &&
        n.properties.image?.url,
    ),
  ).toBe(true);
  expect(graph.nodes.some((n) => n.id === "note")).toBe(true);
  expect(confirm).not.toHaveBeenCalled();
  expect(decode).toHaveBeenCalledOnce();
});
it("移动会丢失手改字段时保留两页，目标页不增加阵容", async () => {
  const target = store.activeFileId;
  flow.create(false);
  const source = store.activeFileId;
  await flow.pasteInputs(source, undefined, [clipboardCode]);
  const entryId = flow.project.value.entries[0].id;
  const title = graph.nodes.find(
    (n) =>
      n.properties.templateBinding?.kind === "text" &&
      n.properties.templateBinding.field === "teamName",
  )!;
  title.properties.text!.content = "手工调整";
  await flow.transfer({ fromRoot: source, toRoot: target, entryId });
  expect(store.activeFileId).toBe(source);
  expect(flow.project.value.entries.map((e) => e.id)).toEqual([entryId]);
  expect(title.properties.text!.content).toBe("手工调整");
  expect(store.getTab(target)?.teamOutput).toBeUndefined();
});
it("配置码拖到翻牌码再拖回时即时更新道馆匹配", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  decode.mockResolvedValueOnce({
    ...sample,
    teamName: "配装",
    entities: [{ ...sample.entities[0], yuhunConfigEnabled: true }],
    editableTargets: [
      {
        entityIndex: 1,
        shikigamiId: 389,
        yuhunConfigEnabled: true,
        metricId: 7,
      },
    ],
  });
  await flow.importSources(id, undefined, [
    clipboardCode,
    clipboardCode + "AAAA",
  ]);
  const entryId = flow.project.value.entries.find(
    (e) => e.role === "config",
  )!.id;
  expect(flow.summary.value?.matched).toBe(1);
  await flow.transfer({ fromRoot: id, toRoot: id, entryId, role: "battle" });
  expect(flow.summary.value?.configs).toHaveLength(0);
  expect(flow.summary.value?.battles).toHaveLength(2);
  await flow.transfer({ fromRoot: id, toRoot: id, entryId, role: "config" });
  expect(flow.summary.value?.matched).toBe(1);
  expect(decode).toHaveBeenCalledTimes(2);
});

it("重开无码封面 JSON 后跨画布移至竖版仍能显示原码", async () => {
  const target = store.activeFileId;
  flow.configure({ layout: "portrait", theme: "builtin-sakura", showQr: true });
  flow.create(false);
  const source = store.activeFileId;
  flow.configure({ layout: "cover" });
  await flow.pasteInputs(source, undefined, [clipboardCode]);
  const entryId = flow.project.value.entries[0].id;
  expect(
    store.importData(JSON.parse(JSON.stringify(store.workspaceDocument()))),
  ).toBe(true);
  const visibleQr = () =>
    graph.nodes.some(
      (n) =>
        n.properties.templateBinding?.kind === "teamQr" &&
        n.properties.image?.url &&
        n.properties.meta?.visible !== false,
    );
  await flow.transfer({ fromRoot: source, toRoot: target, entryId });
  expect(store.activeFileId).toBe(target);
  expect(flow.project.value).toMatchObject({
    layout: "portrait",
    theme: "builtin-sakura",
    showQr: true,
  });
  expect(flow.qrProblems.value).toHaveLength(0);
  expect(visibleQr()).toBe(true);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(decode).toHaveBeenCalledOnce();
});

it("隐藏原码后修改阵容仍能显示原来两张码，支持撤销、JSON 往返和独立解码", async () => {
  const id = store.activeFileId;
  await flow.importSources(id, undefined, ["#TA#first", "#TA#second"]);
  const [a, b] = flow.project.value.entries;
  const qr = (id: string) =>
    graph.nodes.find(
      (n) =>
        n.properties.meta?.teamCardId === id &&
        n.properties.templateBinding?.kind === "teamQr",
    )?.properties.image?.url;
  const originalA = qr(a.id);
  const originalB = qr(b.id);
  expect(originalA).toBeTruthy();
  expect(originalB).toBeTruthy();
  expect(originalA).not.toBe(originalB);
  flow.saveEntry({ ...a, title: "编辑标题" });
  expect(qr(a.id)).toBe(originalA);
  expect(flow.qrProblems.value).toEqual([]);
  flow.history.open(store.getTab(id)!);
  flow.configure({ showQr: false });
  const source = JSON.parse(JSON.stringify(a.source));
  replaceTeamEntryMember(source, 1, null);
  source.formation.teamDescription = "先标记对方一速";
  flow.saveEntry({ ...a, source, edited: true });
  expect(flow.qrProblems.value).toHaveLength(0);
  flow.history.controls.undo();
  expect(flow.project.value.entries[0].edited).toBeUndefined();
  flow.history.controls.redo();
  expect(flow.project.value.entries[0].edited).toBe(true);
  await reopenLocalWorkspace();
  expect(flow.project.value.showQr).toBe(false);
  expect(JSON.stringify(store.fileList)).not.toContain(originalA);
  flow.configure({ showQr: true });
  expect(qr(a.id)).toBe(originalA);
  expect(qr(b.id)).toBe(originalB);
  expect(flow.qrProblems.value).toEqual([
    expect.objectContaining({
      entryId: a.id,
      nodeId: graph.nodes.find((n) => n.properties.image?.url === originalA)
        ?.id,
      message: expect.stringContaining("可能与当前阵容不同"),
    }),
  ]);
  expect(JSON.stringify(graph)).toContain("先标记对方一速");
  flow.configure({ showQr: false });
  const payload = JSON.parse(JSON.stringify(store.workspaceDocument()));
  expect(store.importData(payload)).toBe(true);
  expect(flow.project.value.entries[0].edited).toBe(true);
  flow.configure({ showQr: true });
  expect(qr(a.id)).toBe(originalA);
  expect(qr(b.id)).toBe(originalB);
  expect(flow.qrProblems.value).toMatchObject([{ entryId: a.id }]);
  expect(JSON.stringify(graph)).toContain("先标记对方一速");
  expect(decode).toHaveBeenCalledTimes(2);

  const duplicate = flow.importSources(id, undefined, ["#TA#first"]);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(1));
  choices.answer("convert");
  await duplicate;
  expect(decode).toHaveBeenCalledTimes(3);
  expect(flow.project.value.entries).toHaveLength(3);
  expect(flow.project.value.entries[2].source).not.toEqual(source);
  expect(qr(a.id)).toBe(originalA);
  expect(qr(flow.project.value.entries[2].id)).toBe(originalA);
});

it("旧斗技画布迁入通用攻略，重开后可同步、追加阵容码并保留手动图层", async () => {
  const draft = parseGuideDraft({
    title: "翻牌速查",
    matchups: [
      {
        condition: "离封",
        base: [{ picks: [["须佐之男"], [], [], [], ["孔雀", "阎魔"]] }],
      },
    ],
    builds: [{ hero: "须佐之男", sets: "网切" }],
  });
  const project = createGuideProject(draft, "builtin-ink");
  const drawing = buildGuideProjectGraph(project);
  const id = store.addGraphTab(drawing, draft.title);
  graph = JSON.parse(JSON.stringify(drawing));
  const manual = {
    ...graph.nodes[0],
    id: "manual",
    properties: { style: DefaultNodeStyle, meta: { name: "手工图层" } },
  };
  graph.nodes.push(manual);
  const customTitle = graph.nodes.find(
    (node) => node.properties.meta?.name === "攻略标题",
  )!;
  customTitle.properties.text!.content = "手改标题";
  store.updateTab(id);
  const payload = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: store.fileList,
      activeFileId: id,
      activeFile: draft.title,
    }),
  );
  payload.fileList.find((file: { id: string }) => file.id === id).guideOutput =
    project;
  expect(store.importData(payload)).toBe(true);
  const root = flow.roots.value.find((r) => r.id === id)!;
  expect(root.dojo).toBe(true);
  expect(store.getTab(id)).not.toHaveProperty("guideOutput");
  expect(flow.project.value.guide?.draft).toEqual(draft);
  await editors.open(id, root.entries[1].id);
  expect(editors.selection.value).toMatchObject({
    kind: "dojo",
    focusItem: { kind: "build", index: 0 },
  });
  editors.close();
  expect(root.entries.map((e) => e.role)).toEqual(["battle", "config"]);
  await flow.activate(id, root.entries[1].id);
  const edited = parseGuideDraft(draft);
  edited.builds[0].sets = "破势";
  const previous = flow.project.value;
  flow.saveDojo(previous, {
    ...previous,
    theme: "builtin-moon",
    guide: createGuideProject(edited, "builtin-moon", previous.guide),
  });
  expect(flow.selected.value).toBe(root.entries[1].id);
  expect(JSON.stringify(graph)).toContain("破势");
  expect(JSON.stringify(graph)).not.toContain("网切");
  expect(graph.nodes.some((n) => n.id === "manual")).toBe(true);
  expect(workspaceProject(store.getTab(id)?.teamOutput)?.guide?.draft).toEqual(
    edited,
  );
  expect(store.visibleFiles).toHaveLength(2);
  const before = graph;
  expect(() =>
    appendGuideDraft(flow.project.value, { ...edited, title: "<script>" }),
  ).toThrow();
  expect(graph).toBe(before);
  expect(workspaceProject(store.getTab(id)?.teamOutput)?.guide?.draft).toEqual(
    edited,
  );
  await flow.importSources(id, "battle", ["#TA#mixed"]);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(flow.summary.value?.battles).toHaveLength(2);
  expect(
    graph.nodes.filter((n) => n.id.startsWith("linkedPaper_")),
  ).toHaveLength(1);
  expect(graph.nodes.some((n) => n.id === "manual")).toBe(true);
  expect(graph.nodes.some((n) => n.id.startsWith("guide_"))).toBe(false);
  expect(
    graph.nodes.find((node) => node.properties.meta?.name === "攻略标题")
      ?.properties.text?.content,
  ).toBe("手改标题");
  expect(flow.roots.value.find((r) => r.id === id)?.entries).toHaveLength(3);
  const mixed = JSON.parse(
    JSON.stringify({ ...payload, fileList: store.fileList }),
  );
  expect(store.importData(mixed)).toBe(true);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(flow.project.value.guide?.draft).toEqual(edited);
  expect(flow.summary.value?.battles).toHaveLength(2);
});

it("道馆整份编辑只提交一次，配装失败或旧草稿都不覆盖画布，编辑后仍保留原码", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#first", "#TA#second"]);
  flow.configure({ showQr: true });
  const previous = flow.project.value;
  const [a, b] = previous.entries;
  const qr = (id: string) =>
    graph.nodes.find(
      (n) =>
        n.properties.meta?.dojoEntryId === id &&
        n.properties.templateBinding?.kind === "teamQr",
    )?.properties.image?.url;
  expect(qr(a.id)).toBeTruthy();
  expect(qr(b.id)).toBeTruthy();
  await editors.open(id, a.id);
  expect(editors.selection.value).toMatchObject({
    kind: "dojo",
    focusEntryId: a.id,
  });
  expect(
    editors.selection.value?.kind === "dojo" && editors.selection.value.project,
  ).toBe(previous);
  editors.close();
  await editors.open(id);
  expect(editors.selection.value?.kind).toBe("dojo");
  const invalid = newDojoEntry("config", "新配置");
  const before = graph;
  const draftA = createTeamEntryDraft(a);
  draftA.source.formation.teamDescription = "先点左边";
  const edited = applyTeamEntryDraft(a, draftA);
  const draftB = createTeamEntryDraft(b);
  draftB.scene = "突破";
  const note = applyTeamEntryDraft(b, draftB);
  const next = {
    ...previous,
    title: "突破速查",
    entries: [edited, note, invalid],
  };
  editors.applyDojo(next);
  expect(editors.error.value).toContain("新配置");
  expect(editors.selection.value?.kind).toBe("dojo");
  expect(graph).toBe(before);
  expect(flow.project.value).toBe(previous);
  expect(qr(a.id)).toBeTruthy();
  const draftConfig = createTeamEntryDraft(invalid);
  replaceTeamEntryMember(draftConfig.source, 1, 389, true);
  next.entries[2] = applyTeamEntryDraft(invalid, draftConfig);
  editors.applyDojo(next);
  expect(editors.error.value).toBe("");
  expect(editors.selection.value).toBeUndefined();
  expect(flow.summary.value?.matched).toBe(2);
  expect(qr(a.id)).toBeTruthy();
  expect(qr(b.id)).toBeTruthy();
  expect(flow.project.value.entries[1].source).toBe(b.source);
  expect(flow.project.value.entries[2].edited).toBe(true);
  expect(
    flow.qrProblems.value.map(({ entryId, message }) => [entryId, message]),
  ).toEqual([[a.id, expect.stringContaining("可能与当前阵容不同")]]);
  expect(() => flow.saveDojo(previous, previous)).toThrow("已变更");
  expect(flow.project.value.title).toBe("突破速查");
  expect(decode).toHaveBeenCalledTimes(2);
  const payload = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: store.fileList,
      activeFileId: id,
      activeFile: store.getTab(id)?.name,
    }),
  );
  expect(store.importData(payload)).toBe(true);
  expect(flow.project.value.entries.map((e) => e.id)).toEqual(
    next.entries.map((e) => e.id),
  );
  expect(flow.summary.value?.matched).toBe(2);
});

it("阵容码画布追加两份带相同多号机标识的文字草稿，引用各自独立，预设共用", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#a"]);
  const buildId = crypto.randomUUID();
  const draft = parseGuideDraft({
    title: "配装速查",
    builds: [{ buildId, hero: "须佐之男", sets: "针女" }],
    matchups: [
      {
        condition: "高速",
        base: [{ picks: [["须佐之男"]], buildRefs: { "1": [buildId] } }],
      },
    ],
  });
  for (const item of [draft, draft]) {
    const old = flow.project.value;
    flow.saveDojo(old, appendGuideDraft(old, item));
  }
  const { guide, entries } = flow.project.value;
  expect(entries).toHaveLength(1);
  expect(guide?.draft.builds).toHaveLength(2);
  const ids = guide!.draft.builds.map((b) => b.buildId);
  expect(new Set(ids).size).toBe(2);
  expect(
    guide!.draft.matchups.map((m) => m.base[0].buildRefs?.[1]?.[0]),
  ).toEqual(ids);
  expect(flow.summary.value?.battles).toHaveLength(3);
  expect(store.visibleFiles).toHaveLength(1);
  await flow.configure({ dojoLayout: "pages", theme: "builtin-white" });
  expect(flow.project.value.dojoLayout).toBe("pages");
  expect(
    graph.nodes.filter((n) => n.id.startsWith("linkedPaper_")).length,
  ).toBeGreaterThan(1);
  expect(flow.project.value.guide?.keys).toEqual(guide?.keys);
  expect(decode).toHaveBeenCalledTimes(1);
});

it("导入的未固定旧题图跟随主题，保留手改标题、题图样式和重开后的选择", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  flow.configure({ theme: "builtin-ink" });
  const previous = flow.project.value;
  const draft = parseGuideDraft({
    title: "对局攻略",
    matchups: [{ condition: "内战", base: [{ picks: [["须佐之男"]] }] }],
  });
  flow.saveDojo(previous, appendGuideDraft(previous, draft));
  const find = (key: string) =>
    graph.nodes.find((n) => n.id === "dojo_long_page_" + key)!;
  const oldCover = linkedTeamTheme("builtin-ink").art;
  expect(find("illustration").properties.image?.url).toBe(oldCover);
  // Imported artwork can predate the current theme assets without being pinned.
  const imported = "data:image/jpeg;base64,/9j/2Q==";
  const image = find("illustration").properties.image!;
  image.url = imported;
  image.fit = "contain";
  find("heading").properties.text!.content = "手改标题";
  store.updateTab(id);
  const reopen = () =>
    store.importData(
      JSON.parse(
        JSON.stringify({
          schemaVersion: CURRENT_SCHEMA_VERSION,
          activeFileId: id,
          activeFile: store.getTab(id)?.name,
          fileList: store.fileList,
        }),
      ),
    );
  expect(reopen()).toBe(true);
  expect(flow.project.value.theme).toBe("builtin-ink");
  expect(find("illustration").properties.image?.url).toBe(imported);
  flow.configure({ showSpeed: false });
  expect(find("illustration").properties.image?.url).toBe(imported);
  flow.content.open();
  expect(flow.content.current?.followTheme).toBe(true);

  const alternate = "pvp-huo-si-ku-xi-alt";
  const newCover = linkedTeamTheme(alternate).art;
  expect(confirm).not.toHaveBeenCalled();
  await flow.configure({ theme: alternate });
  expect(find("heading").properties.text?.content).toBe("手改标题");
  expect(find("illustration").properties.image?.url).toBe(newCover);
  expect(find("illustration").properties.image?.fit).toBe("contain");
  expect(newCover).not.toBe(oldCover);

  expect(reopen()).toBe(true);
  expect(flow.project.value).toMatchObject({
    theme: alternate,
    dojoLayout: "long",
    guide: { theme: alternate, draft },
  });
  expect(find("heading").properties.text?.content).toBe("手改标题");
  expect(find("illustration").properties.image?.url).toBe(newCover);
  await flow.configure({ theme: defaultPvpTheme });
  expect(find("illustration").properties.image?.url).toBe(
    linkedTeamTheme(defaultPvpTheme).art,
  );
});

it("固定的思吞祸题图随首张分页，长图独有的作者、前言和页尾在重开后恢复", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  flow.configure({ theme: "pvp-si-tun-huo" });
  await flow.importSources(id, "battle", ["#TA#a"]);
  const cover = "data:image/jpeg;base64,/9j/2Q==";
  const avatar = "data:image/png;base64,AA==";
  expect(
    flow.content.apply(
      { kind: "cover", url: cover },
      {
        kind: "author",
        name: "记录者",
        bio: "作者简介内容",
        avatar,
        showName: true,
        showBio: true,
        showAvatar: true,
      },
    ),
  ).toBe(true);
  flow.configure({
    longSections: { author: true, preface: true, footer: true },
    longDetails: { title: false },
  });
  const find = (key: string) =>
    graph.nodes.find((n) => n.id.endsWith("_page_" + key))!;
  const preface = { content: "<p><strong>开篇说明</strong></p>", rich: true };
  find("prefaceHeading").properties.text!.content = "本期前言";
  find("prefaceText").properties.text = preface;
  find("authorBio").properties.text = {
    content: "<p>手写简介</p>",
    rich: true,
  };
  find("footer").properties.text!.content = "结尾文字";
  find("footer").properties.style.textStyle!.fontSize = 36;
  find("authorName").x! += 13;
  const authorX = find("authorName").x;
  await flow.configure({ dojoLayout: "pages" });
  expect(flow.project.value.dojoLayout).toBe("pages");
  expect(confirm).not.toHaveBeenCalled();
  expect(find("illustration").properties.image!.url).toBe(cover);
  expect(graph.nodes.some((n) => n.id === "dojo_long_page_authorName")).toBe(
    false,
  );
  await flow.configure({ theme: "pvp-shen-long-ping" });
  expect(confirm).not.toHaveBeenCalled();
  expect(find("illustration").properties.image!.url).toBe(cover);
  store.updateTab(id);
  const saved = JSON.stringify({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeFileId: id,
    activeFile: store.getTab(id)?.name,
    fileList: store.fileList,
  });
  expect(saved).not.toContain("#TA#a");
  expect(store.importData(JSON.parse(saved))).toBe(true);
  await flow.configure({ dojoLayout: "long" });
  expect(flow.project.value.dojoLayout).toBe("long");
  expect(flow.project.value.longPageEdits).toBeUndefined();
  expect(find("illustration").properties.image!.url).toBe(cover);
  expect(find("illustration").properties.meta?.fixedCover).toBe(true);
  expect(find("authorName").properties.text!.content).toBe("记录者");
  expect(find("authorName").x).toBe(authorX);
  expect(find("authorAvatar").properties.image!.url).toBe(avatar);
  expect(find("authorBio").properties.text!.content).toBe("<p>手写简介</p>");
  expect(find("prefaceHeading").properties.text!.content).toBe("本期前言");
  expect(find("prefaceText").properties.text).toEqual(preface);
  expect(find("footer").properties.text!.content).toBe("结尾文字");
  expect(find("footer").properties.style.textStyle?.fontSize).toBe(36);
  expect(confirm).not.toHaveBeenCalled();
});

it("切换分页遇到没有对应位置的手改装饰时可取消，确认后可一次撤销", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  flow.configure({ theme: "pvp-shen-long-ping" });
  await flow.importSources(id, "battle", ["#TA#a"]);
  flow.history.open(store.getTab(id)!);
  const corner = graph.nodes.find((node) =>
    node.id.endsWith("_page_coverRight"),
  )!;
  corner.x! -= 17;
  const prior = graph;
  confirm.mockRejectedValueOnce("cancel");
  await flow.configure({ dojoLayout: "pages" });
  expect(confirm).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ title: "切换到分页" }),
  );
  expect(graph).toBe(prior);
  await flow.configure({ dojoLayout: "pages" });
  expect(flow.project.value.dojoLayout).toBe("pages");
  expect(graph.nodes.some((n) => n.id === corner.id)).toBe(false);
  flow.history.controls.undo();
  expect(flow.project.value.dojoLayout).toBe("long");
  expect(graph.nodes.find((n) => n.id === corner.id)?.x).toBe(corner.x);
});

it("只改攻略、字号、固定题图或添加独立图层时，连续更换主题无需确认", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#a"]);
  const find = (key: string) => graph.nodes.find((n) => n.id.endsWith(key))!;
  await flow.configure({ theme: "pvp-shen-long-ping" });
  expect(flow.project.value.theme).toBe("pvp-shen-long-ping");
  const cover = "data:image/jpeg;base64,/9j/2Q==";
  expect(flow.content.apply({ kind: "cover", url: cover })).toBe(true);
  const heading = find("_page_heading");
  heading.properties.text!.content = "实战手记";
  heading.properties.style.textStyle!.fontSize = 44;
  const copy = structuredClone(find("_page_titleMarkRight"));
  copy.id = "free-copy";
  copy.x! += 30;
  graph.nodes.push(copy);
  await flow.configure({ theme: "pvp-ping-yue-zuo-huo-shan" });
  await flow.configure({ theme: defaultPvpTheme });
  expect(confirm).not.toHaveBeenCalled();
  expect(flow.project.value.theme).toBe(defaultPvpTheme);
  expect(find("_page_heading").properties.text!.content).toBe("实战手记");
  expect(find("_page_heading").properties.style.textStyle!.fontSize).toBe(44);
  expect(find("_page_illustration").properties.image!.url).toBe(cover);
  expect(find(copy.id)).toEqual(copy);
});

it("只有会丢失的配色和装饰才提示，恢复原样或确认重置后不重复提示", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#a"]);
  const find = (key: string) => graph.nodes.find((n) => n.id.endsWith(key))!;
  const stamp = find("_battle_battleMark");
  const opacity = stamp.properties.style.opacity;
  stamp.properties.style.opacity = 0.7;
  stamp.properties.style.opacity = opacity;
  await flow.configure({ theme: "pvp-shen-long-ping" });
  expect(confirm).not.toHaveBeenCalled();
  find("_page_heading").properties.style.textStyle!.color = "#ab12cd";
  confirm.mockRejectedValueOnce("cancel");
  await flow.configure({ theme: "pvp-si-huo-shi" });
  expect(confirm).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      message: expect.stringContaining("自定义配色会重置"),
    }),
  );
  expect(find("_page_heading").properties.style.textStyle!.color).toBe(
    "#ab12cd",
  );
  await flow.configure({ theme: "pvp-si-huo-shi" });
  expect(find("_page_heading").properties.style.textStyle!.color).not.toBe(
    "#ab12cd",
  );
  await flow.configure({ theme: "pvp-ping-yue-zuo-huo-shan" });
  expect(confirm).toHaveBeenCalledTimes(2);
  const removed = find("_battle_crest");
  graph.nodes = graph.nodes.filter((n) => n !== removed);
  await flow.configure({ theme: "pvp-chan-tun-feng" });
  expect(confirm).toHaveBeenCalledTimes(3);
  expect(find("_battle_crest")).toBeDefined();
});

it("更换 PVP 主题先确认并可撤销，重置装饰且保留原创内容", async () => {
  const id = store.activeFileId;
  const original = "pvp-shen-long-ping";
  const target = "pvp-si-huo-shi";
  await flow.switchMode(id);
  flow.configure({ theme: original });
  await flow.importSources(id, "battle", ["#TA#a"]);
  expect(confirm).not.toHaveBeenCalled();

  const find = (key: string) =>
    graph.nodes.find((node) => node.id === "dojo_long_page_" + key)!;
  const cover = "data:image/jpeg;base64,/9j/2Q==";
  expect(flow.content.apply({ kind: "cover", url: cover })).toBe(true);
  flow.configure({ theme: original });
  expect(confirm).not.toHaveBeenCalled();
  flow.history.open(store.getTab(id)!);
  find("heading").properties.text!.content = "我的攻略";
  const ornament = find("titleMarkRight");
  ornament.x = 100;
  graph.nodes.push({
    id: "free-note",
    type: "textNode",
    x: 24,
    y: 40,
    properties: {
      style: DefaultNodeStyle,
      text: { rich: false, content: "独立备注" },
    },
  });
  const output = store.getTab(id)!.teamOutput;
  const savedGraph = graph;
  const patch = { theme: target, showSpeed: false };

  confirm.mockRejectedValueOnce("cancel");
  await flow.configure(patch);
  expect(confirm).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      title: "切换到「思祸」",
      message: expect.stringContaining("手动调整过的主题装饰会重置"),
      action: "确认切换",
      cancel: "取消",
    }),
  );
  expect(store.getTab(id)!.teamOutput).toBe(output);
  expect(graph).toBe(savedGraph);

  await flow.configure(patch);
  expect(flow.project.value).toMatchObject({ theme: target, showSpeed: false });
  expect(find("titleMarkRight")).toBeUndefined();
  expect(find("heading").properties.text?.content).toBe("我的攻略");
  expect(find("illustration").properties.image?.url).toBe(cover);
  expect(
    graph.nodes.find((node) => node.id === "free-note")?.properties.text,
  ).toMatchObject({ content: "独立备注" });

  flow.history.controls.undo();
  expect(flow.project.value).toMatchObject({
    theme: original,
    showSpeed: true,
  });
  expect(find("titleMarkRight").x).toBe(100);
});

it.each(["切走标签", "新增图层", "更新攻略设置"])(
  "确认切换 PVP 主题期间%s，原请求失效",
  async (changed) => {
    const id = store.activeFileId;
    await flow.switchMode(id);
    await flow.importSources(id, "battle", ["#TA#a"]);
    graph.nodes.find((n) =>
      n.id.endsWith("_battle_battleMark"),
    )!.properties.style.opacity = 0.6;
    let accept!: () => void;
    confirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        accept = resolve;
      }),
    );
    const switching = flow.configure({ theme: "pvp-shen-long-ping" });
    await flow.configure({ theme: "builtin-ink" });
    expect(confirm).toHaveBeenCalledTimes(1);
    if (changed === "切走标签") flow.create(false);
    if (changed === "新增图层")
      graph.nodes.push({
        id: "free-note",
        type: "textNode",
        properties: { style: DefaultNodeStyle },
      });
    if (changed === "更新攻略设置") flow.configure({ showSpeed: false });
    const output = store.getTab(id)!.teamOutput;
    const savedGraph = graph;
    accept();
    await switching;
    expect(workspaceProject(output)?.theme).toBe(defaultPvpTheme);
    expect(store.getTab(id)!.teamOutput).toBe(output);
    expect(graph).toBe(savedGraph);
  },
);

it("同名配装排序同步移动来源标识，重开整份攻略时仍定位拖动的配装", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  const old = flow.project.value;
  const draft = parseGuideDraft({
    matchups: [{ condition: "其他", base: [{ picks: [["须佐之男"]] }] }],
    builds: [
      { hero: "须佐之男", sets: "针女" },
      { hero: "须佐之男", sets: "破势" },
    ],
    onmyoji: [{ name: "晴明", skills: ["星"] }],
  });
  flow.saveDojo(old, appendGuideDraft(old, draft));
  const before = flow.project.value.guide!;
  const [a, b] = before.keys.builds;
  const request = {
    fromRoot: id,
    toRoot: id,
    entryId: b,
    role: "config" as const,
    side: "before" as const,
  };
  await flow.transfer({ ...request, anchorId: before.keys.onmyoji[0] });
  expect(flow.project.value.guide).toBe(before);
  await flow.transfer({ ...request, anchorId: a });
  expect(
    flow.project.value.guide?.draft.builds.map((build) => build.sets),
  ).toEqual(["破势", "针女"]);
  expect(flow.project.value.guide?.keys.builds).toEqual([b, a]);
  expect(before.keys.builds).toEqual([a, b]);
  expect(flow.selected.value).toBe(b);
  await editors.open(id, b);
  expect(editors.selection.value).toMatchObject({
    kind: "dojo",
    focusItem: { kind: "build", index: 0 },
  });
});

it("跨画布双击配置时第一次切换即定位目标，不短暂恢复先前翻牌", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  const old = flow.project.value;
  const next = appendGuideDraft(
    old,
    parseGuideDraft({
      matchups: [{ condition: "其他", base: [{ picks: [["须佐之男"]] }] }],
      builds: [{ hero: "须佐之男", sets: "针女" }],
    }),
  );
  flow.saveDojo(old, next);
  const selected = next.guide!.keys.builds[0];
  await flow.activate(id, next.guide!.keys.matchups[0].id);
  flow.create(false);
  const switching = flow.activate(id, selected);
  expect(store.activeFileId).toBe(id);
  expect(flow.selected.value).toBe(selected);
  await switching;
  expect(flow.selected.value).toBe(selected);
});

it.each([
  ["long", "builtin-moon", true],
  ["long", "builtin-moon", false],
  ["pages", "builtin-moon", true],
] as const)(
  "旧攻略 %s %s 首次重排保留手改内容，配置说明只在末尾显示（旧明细 %s）",
  async (dojoLayout, theme, legacyDetails) => {
    const byMatchup = dojoLayout === "long";
    const note =
      "出世螺星熊在这个版本反打非常重要，可以适当赌蛇皮做个命中至少130+的。".repeat(
        3,
      );
    const draft = parseGuideDraft({
      title: "多候选攻略",
      matchups: [
        {
          condition: "内战",
          base: [
            {
              picks: [
                ["须佐之男"],
                [],
                [],
                [],
                ["须佐之男", "孔雀", "鬼吞", "阎魔"],
              ],
              onmyoji: ["晴明"],
            },
          ],
          operations: ["优先控制对面核心"],
        },
      ],
      builds: [
        {
          hero: "须佐之男",
          sets: "针女",
          metric: "伤害",
          main246: ["速", "攻", "暴"],
          requirements: [
            { kind: "hard", value: "速度201+" },
            { kind: "hard", value: "满暴" },
          ],
          notes: [note],
        },
      ],
    });
    const project = {
      ...appendGuideDraft(
        { ...flow.project.value, theme, layout: "dojo", dojoLayout },
        draft,
      ),
      dojoLayout,
    };
    const previous = buildDojoGraph(project, undefined, {
      legacyDetails,
      legacyLongLayout: true,
    }).graph;
    const live = JSON.parse(JSON.stringify(previous)) as GraphDocument;
    const noteNode = live.nodes.find(
      (n) => n.properties.text?.content === "优先控制对面核心",
    )!;
    noteNode.properties.text!.content = "我手改的打法";
    const id = store.addGraphTab(live, draft.title, project);
    const tab = store.getTab(id)!;
    graph = tab.graphRawData as GraphDocument;
    expect(hasLegacyGuideDetails(graph)).toBe(legacyDetails);
    const before = flow.project.value;
    flow.saveDojo(before, { ...before, title: "已修改攻略" });
    const migrated = graph;
    expect(hasLegacyGuideDetails(migrated)).toBe(false);
    const pickLabels = (g: GraphDocument) =>
      g.nodes.filter((n) => n.properties.meta?.name === "候选配装");
    expect(
      pickLabels(previous).some((n) =>
        n.properties.text?.content.includes(note),
      ),
    ).toBe(legacyDetails);
    const summaries = pickLabels(migrated);
    expect(summaries).toHaveLength(byMatchup ? 0 : 2);
    if (byMatchup) {
      expect(migrated.nodes[0].properties.meta?.matchupGuide).toBe(true);
      const sets = migrated.nodes.filter(
        (n) => n.properties.text?.content === "针女",
      );
      expect(sets).toHaveLength(1);
      expect(sets[0].y!).toBeGreaterThan(
        migrated.nodes.find((n) => n.properties.text?.content === "御魂配置")!
          .y!,
      );
    }
    for (const item of summaries) {
      expect(item.properties.text?.content).toMatch(/^针女\n(速度 )?≥201$/);
      expect(item.height).toBeLessThan(100);
    }
    const notes = migrated.nodes.filter((n) =>
      n.properties.text?.content.includes(note),
    );
    expect(notes).toHaveLength(1);
    // Long layouts reserve the portrait/name column; paged notes span the full row.
    expect(notes[0].width!).toBeGreaterThan(
      migrated.nodes[0].width! * (dojoLayout === "long" ? 0.6 : 0.8),
    );
    expect(notes[0].y!).toBeGreaterThan(
      byMatchup
        ? migrated.nodes.find((n) => n.id === noteNode.id)!.y!
        : summaries[1].y!,
    );
    expect(
      migrated.nodes.find((n) => n.id === noteNode.id)?.properties.text
        ?.content,
    ).toBe("我手改的打法");
    expect(migrated.nodes[0].height!).toBeLessThan(previous.nodes[0].height!);
    expect(project.guide!.draft.builds[0].notes).toEqual([note]);
    expect(hasLegacyConfigPages(flow.project.value, migrated)).toBe(false);
    const hidden = buildDojoGraph({ ...project, showSpeed: false }).graph;
    expect(pickLabels(hidden).map((n) => n.properties.text?.content)).toEqual(
      byMatchup ? [] : ["针女", "针女"],
    );
  },
);

it("重排旧的六行文字配装表，与左侧五人组对齐并保持连续编号", async () => {
  const project = appendGuideDraft(
    { ...flow.project.value, layout: "dojo", dojoLayout: "pages" },
    parseGuideDraft({
      builds: Array.from({ length: 14 }, (_, i) => ({
        hero: "须佐之男",
        sets: "针女",
        notes: ["序号" + i],
      })),
    }),
  );
  const previous = buildDojoGraph(project, undefined, {
    legacyConfigPages: true,
  }).graph;
  const id = store.addGraphTab(previous, "旧配装表", project);
  const file = store.getTab(id)!;
  graph = file.graphRawData as GraphDocument;
  expect(hasLegacyConfigPages(flow.project.value, graph)).toBe(true);
  await flow.configure({ theme: "builtin-ink" });
  const migrated = graph;
  const pages = migrated.nodes.filter((node) =>
    node.id.startsWith("linkedPaper_"),
  );
  const keys = project.guide!.keys.builds;
  expect(pages.map((node) => node.properties.meta?.dojoEntryId)).toEqual([
    keys[0],
    keys[5],
    keys[10],
  ]);
  for (const [i, key] of keys.entries()) {
    const number = migrated.nodes.find(
      (node) => node.id === "dojo_" + key + "_config_member_0_number",
    )!;
    const paper = pages[Math.floor(i / 5)];
    expect(number.properties.text?.content).toBe(String(i + 1));
    expect(Math.abs(number.y! - paper.y!)).toBeLessThan(paper.height! / 2);
  }
  expect(hasLegacyConfigPages(flow.project.value, migrated)).toBe(false);
});

it("攻略只保存一份有序对局与配置，跨来源拖动和不足五人的组在分页、重开后保持一致", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  const reference = crypto.randomUUID();
  const draft = parseGuideDraft({
    title: "混合攻略",
    matchups: [
      {
        condition: "内战",
        base: [
          {
            picks: [["须佐之男", "未收录式神"]],
            buildRefs: { 1: [reference, null] },
          },
        ],
      },
    ],
    builds: Array.from({ length: 7 }, (_, i) => ({
      hero: "须佐之男",
      sets: "套装" + i,
      ...(i === 6 ? { buildId: reference } : {}),
    })),
    onmyoji: [{ name: "晴明", skills: ["星"] }],
  });
  const prev = flow.project.value;
  flow.saveDojo(prev, appendGuideDraft(prev, draft));
  const {
    matchups: [match],
    builds,
  } = flow.project.value.guide!.keys;
  await flow.importSources(id, "battle", ["#TA#battle"]);
  decode.mockResolvedValueOnce({
    ...sample,
    teamName: "配置",
    entities: [{ ...sample.entities[0], yuhunConfigEnabled: true }],
    editableTargets: [
      {
        entityIndex: 1,
        shikigamiId: 389,
        yuhunConfigEnabled: true,
        metricId: 7,
        targetScore: 230,
      },
    ],
  });
  await flow.importSources(id, "config", ["#TA#config"]);
  const battle = flow.project.value.entries.find(
    (e) => e.role === "battle",
  )!.id;
  const config = flow.project.value.entries.find(
    (e) => e.role === "config",
  )!.id;
  const move = (entryId: string, anchorId: string, role: "config" | "battle") =>
    flow.transfer({
      fromRoot: id,
      toRoot: id,
      entryId,
      anchorId,
      role,
      side: "before",
      buildGroup: role === "config",
    });
  expect(flow.summary.value?.battles.map((g) => g.entryId)).toEqual([
    match.id,
    battle,
  ]);
  await move(battle, match.id, "battle");
  await move(builds[5], builds[0], "config");
  await move(config, builds[0], "config");
  flow.configure({ dojoLayout: "pages" });
  const order = [...builds.slice(5), config, ...builds.slice(0, 5)];
  function verify() {
    const output = store.getTab(id)!.teamOutput!;
    if (output.version !== 3) throw Error("攻略应保存为 v3");
    expect(output).not.toHaveProperty("entries");
    expect(output).not.toHaveProperty("guide");
    expect(output).not.toHaveProperty("order");
    expect(output.matchups.map((m) => m.id)).toEqual([battle, match.id]);
    expect(output.matchups[1].lineups[0].picks[0]).toEqual([
      { name: "须佐之男", id: 389, buildId: reference },
      { name: "未收录式神" },
    ]);
    expect(output.matchups[0].lineups[0].picks[0][0].id).toBe(389);
    expect(output.configs.map((g) => g.members.length)).toEqual([2, 1, 5]);
    expect(output.configs[1].members[0].build?.targetScore).toBe(230);
    expect(output.configs[0].members[1].build?.id).toBe(reference);
    expect(flow.summary.value?.configs.map((g) => g.entryId)).toEqual(order);
    expect(
      flow.roots.value
        .find((r) => r.id === id)!
        .entries.filter(
          (e) => e.role === "config" && e.focusItem?.kind !== "onmyoji",
        )
        .map((e) => e.id),
    ).toEqual(order);
    expect(flow.summary.value?.battles[1].members[0].sets).toBe("套装6");
    expect(
      graph.nodes
        .filter(
          (n) =>
            n.id.startsWith("linkedPaper_dojo_") &&
            order.includes(n.properties.meta?.dojoEntryId ?? ""),
        )
        .map((n) => n.properties.meta?.dojoEntryId),
    ).toEqual([builds[5], config, builds[0]]);
  }
  verify();
  const saved = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: store.fileList,
      activeFileId: id,
      activeFile: store.getTab(id)?.name,
    }),
  );
  expect(JSON.stringify(saved)).not.toContain("#TA#");
  expect(store.importData(saved)).toBe(true);
  verify();
  await move(match.id, battle, "battle");
  await move(builds[0], config, "config");
  expect(flow.summary.value?.battles.map((g) => g.entryId)).toEqual([
    match.id,
    battle,
  ]);
  expect(flow.summary.value?.configs.map((g) => g.entryId)).toEqual([
    ...builds.slice(5),
    ...builds.slice(0, 5),
    config,
  ]);
  expect(hasLegacyConfigPages(flow.project.value, graph)).toBe(false);
  await move(config, builds[5], "config");
  expect(flow.summary.value?.configs[0].entryId).toBe(config);
  await flow.transfer({
    fromRoot: id,
    toRoot: id,
    entryId: config,
    role: "config",
  });
  expect(flow.summary.value?.configs[order.length - 1]?.entryId).toBe(config);
});

it("旧版变阵图在迁移后先保存再打开，仍能安全替换原来的变阵说明", async () => {
  const guide = createGuideProject(
    parseGuideDraft({
      title: "旧攻略",
      matchups: [
        {
          condition: "内战",
          base: [{ picks: [["须佐之男"]] }],
          changes: [{ when: "抢速", pickOverrides: { 2: ["阎魔"] } }],
        },
      ],
    }),
    "builtin-ink",
  );
  const drawing = buildGuideProjectGraph(guide);
  const id = store.addGraphTab(drawing, "旧攻略");
  graph = JSON.parse(JSON.stringify(drawing));
  store.updateTab(id);
  const payload = () =>
    JSON.parse(
      JSON.stringify({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        fileList: store.fileList,
        activeFileId: id,
        activeFile: "旧攻略",
      }),
    );
  const legacy = payload();
  legacy.fileList.find((file: { id: string }) => file.id === id).guideOutput =
    guide;
  expect(store.importData(legacy)).toBe(true);
  expect(store.importData(payload())).toBe(true);
  expect(flow.project.value.guide?.draft.matchups[0].base).toHaveLength(2);
  const previous = flow.project.value;
  flow.saveDojo(previous, { ...previous, title: "新攻略" });
  expect(graph.nodes.some((node) => node.id.startsWith("guide_"))).toBe(false);
  const output = store.getTab(id)!.teamOutput!;
  expect(output).not.toHaveProperty("importInfo.legacyNotes");
  expect(output).toHaveProperty("matchups.0.lineups.1.label", "抢速");
});

it("长图区块收起后保留手改内容、单独隐藏的图层和顺序，重新导入可恢复", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  // This fixture represents a saved, pre-article guide with a visible chapter heading.
  flow.configure({ longEdition: undefined });
  const draft = parseGuideDraft({
    title: "测试长图",
    matchups: [
      {
        condition: "其他",
        base: [{ picks: [["须佐之男"]] }],
        operations: ["第一段"],
      },
    ],
    builds: [{ hero: "须佐之男", sets: "针女" }],
  });
  const previous = flow.project.value;
  flow.saveDojo(previous, appendGuideDraft(previous, draft));
  const find = (suffix: string) =>
    graph.nodes.find((n) => n.id.endsWith(suffix))!;
  const page = () => find("dojo_long_page_paper");
  const heading = () => find("dojo_long_page_lineups");
  const height = page().properties.style.height;
  // A pre-update drawing has no generated section markers.
  for (const node of graph.nodes) delete node.properties.meta?.longSection;
  heading().properties.text!.content = "手绘对局";
  const decor = () => find("dojo_long_page_lineupsDecor");
  decor().properties.meta!.visible = false;
  const manual = structuredClone(heading());
  manual.id = "free-note";
  manual.properties.meta = { name: "独立补充" };
  graph.nodes.push(manual);
  const before = flow.project.value.guide!.draft;
  flow.configure({
    longSections: { lineups: false },
    longDetails: { buildNames: false },
  });
  expect(heading().properties.meta?.visible).toBe(false);
  expect(page().properties.style.height).toBeLessThan(height);
  expect(decor().properties.meta?.visible).toBe(false);
  const payload = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeFileId: id,
      activeFile: store.getTab(id)?.name,
      fileList: store.fileList,
    }),
  );
  expect(store.importData(payload)).toBe(true);
  expect(flow.project.value.longSections).toEqual({ lineups: false });
  expect(flow.project.value.longDetails).toEqual({ buildNames: false });
  flow.configure({
    longSections: { lineups: true },
    longDetails: { buildNames: true },
  });
  expect(heading().properties.meta?.visible).toBe(true);
  expect(heading().properties.text!.content).toBe("手绘对局");
  expect(decor().properties.meta?.visible).toBe(false);
  expect(page().properties.style.height).toBe(height);
  expect(find("free-note").y).toBe(manual.y);
  expect(flow.project.value.guide!.draft).toEqual(before);
});

it("长图前言关闭再启用仍保留富文本和尺寸，与旧版前言分开处理", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#a"]);
  const preface = () =>
    graph.nodes.find((n) => n.id === "dojo_long_page_prefaceText")!;
  flow.configure({ longSections: { preface: true }, prefaceHeight: 160 });
  const text = { rich: true, content: "<p>作者说明</p><p>第二段</p>" };
  preface().properties.text = text;
  flow.configure({ longSections: { preface: false } });
  expect(preface().properties.meta?.visible).toBe(false);
  await flow.configure({
    longSections: { preface: true },
    theme: "builtin-white",
  });
  expect(preface().properties.text).toEqual(text);
  expect(preface().properties.style.height).toBe(160);
  expect(preface().properties.meta?.visible).toBe(true);
});

it.each(["清空", "删除", "改写"])(
  "攻略同步只恢复已清空或删除的打法，保留画布改写和显隐设置 · %s",
  async (action) => {
    await flow.switchMode(store.activeFileId);
    const start = flow.project.value;
    flow.saveDojo(
      start,
      appendGuideDraft(
        start,
        parseGuideDraft({
          title: "斗技",
          matchups: [
            {
              condition: "先手",
              base: [{ picks: [["须佐之男"]] }],
              operations: ["原打法"],
            },
          ],
        }),
      ),
    );
    const note = () => graph.nodes.find((n) => n.id.endsWith("_operation"));
    const id = note()!.id;
    const authored = action === "改写";
    if (action === "删除") graph.nodes = graph.nodes.filter((n) => n.id !== id);
    else
      note()!.properties.text = {
        rich: true,
        content: authored ? "<p>画布手写</p>" : "<p><br></p>",
      };
    flow.configure({ longBodyHeights: { [id]: authored ? 130 : 0 } });
    await flow.configure({
      theme: "builtin-white",
      longDetails: { tactics: false },
    });
    expect(note()?.properties.meta?.visible).toBeFalsy();
    const previous = flow.project.value;
    const copy = JSON.parse(JSON.stringify(previous));
    copy.guide.draft.matchups[0].operations = ["后手先开盾"];
    flow.saveDojo(previous, copy);
    expect(note()?.properties.meta?.visible).toBe(false);
    flow.configure({ longDetails: { tactics: true } });
    expect(note()?.properties.meta?.visible).toBe(true);
    expect(note()?.properties.text?.content).toBe(
      authored ? "<p>画布手写</p>" : "后手先开盾",
    );
    expect(flow.project.value.longBodyHeights?.[id]).toBe(
      authored ? 130 : undefined,
    );
  },
);

it("撤销时配对恢复长图、显隐、尺寸与图层，重做分支只被新编辑取代", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#a"]);
  flow.history.open(store.getTab(id)!);
  const { controls } = flow.history;
  const paper = () => graph.nodes.find((n) => n.id.startsWith("linkedPaper_"))!;
  const initial = structuredClone(paper());
  flow.configure({ longSections: { preface: true }, prefaceHeight: 170 });
  const withNote = structuredClone(paper());
  expect(withNote.height).toBeGreaterThan(initial.height!);
  flow.configure({ longSections: { preface: false } });
  controls.undo();
  expect(paper()).toEqual(withNote);
  expect(flow.project.value.longSections?.preface).toBe(true);
  expect(flow.project.value.prefaceHeight).toBe(170);
  expect(
    flow.layers.value.some((n) => n.id === "dojo_long_page_prefaceText"),
  ).toBe(true);
  expect(store.getTab(id)?.graphRawData).toMatchObject({
    nodes: expect.arrayContaining([
      expect.objectContaining({ id: initial.id, zIndex: initial.zIndex }),
    ]),
  });
  controls.undo();
  expect(paper()).toEqual(initial);
  expect(flow.project.value.prefaceHeight).toBeUndefined();
  expect(controls.canUndo).toBe(false);
  controls.redo();
  expect(paper()).toEqual(withNote);
  expect(controls.canRedo).toBe(true);
  flow.configure({ longDetails: { title: false } });
  expect(controls.canRedo).toBe(false);
});

it("空白标签不能撤回其他画布，切回保留重做，导入同 ID 的新工作区后隔离旧记录", async () => {
  const first = store.activeFileId;
  await flow.switchMode(first);
  flow.history.open(store.getTab(first)!);
  await flow.importSources(first, "battle", ["#TA#a"]);
  const { controls } = flow.history;
  const count = graph.nodes.length;
  expect(count).toBeGreaterThan(1);
  controls.undo();
  expect(graph.nodes).toHaveLength(0);
  expect(controls.canRedo).toBe(true);
  const blank = store.addGraphTab({ nodes: [], edges: [] });
  graph = { nodes: [], edges: [] };
  controls.redo(); // The tab switch precedes the next render.
  flow.history.open(store.getTab(blank)!);
  controls.undo();
  controls.redo();
  expect(graph.nodes).toHaveLength(0);
  expect(controls).toMatchObject({ canUndo: false, canRedo: false });
  await flow.activate(first);
  flow.history.open(store.getTab(first)!);
  controls.redo();
  expect(graph.nodes).toHaveLength(count);
  expect(flow.project.value.entries).toHaveLength(1);
  const restored = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeFileId: first,
      fileList: store.fileList,
    }),
  );
  expect(store.importData(restored)).toBe(true);
  flow.history.open(store.getTab(first)!);
  expect(controls).toMatchObject({ canUndo: false, canRedo: false });
  controls.undo();
  expect(graph.nodes).toHaveLength(count);
});

it("跨画布移动前确认清除已有历史，取消保留来源，继续移动后不能仅撤回一侧", async () => {
  const source = store.activeFileId;
  flow.history.open(store.getTab(source)!);
  await flow.importSources(source, "battle", ["#TA#a"]);
  const entryId = flow.project.value.entries[0].id;
  const target = store.addGraphTab({ nodes: [], edges: [] });
  graph = { nodes: [], edges: [] };
  flow.history.open(store.getTab(target)!);
  confirm.mockRejectedValueOnce("cancel");
  await flow.transfer({ fromRoot: source, toRoot: target, entryId });
  expect(confirm).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      title: "移动阵容并清除撤销记录",
      message: expect.stringContaining(store.getTab(source)!.label),
      destructive: true,
    }),
  );
  expect(
    workspaceProject(store.getTab(source)?.teamOutput)?.entries[0].id,
  ).toBe(entryId);
  expect(flow.project.value.entries).toHaveLength(0);
  await flow.transfer({ fromRoot: source, toRoot: target, entryId });
  const { controls } = flow.history;
  expect(controls.canUndo).toBe(false);
  controls.undo();
  expect(flow.project.value.entries.map((e) => e.id)).toEqual([entryId]);
  await flow.activate(source);
  graph = JSON.parse(JSON.stringify(store.getTab(source)!.graphRawData));
  flow.history.open(store.getTab(source)!);
  expect(controls).toMatchObject({ canUndo: false, canRedo: false });
  expect(flow.project.value.entries).toHaveLength(0);
});

function liveSheet() {
  const lf = getLogicFlowInstance(scope)!;
  const find = (suffix: string) =>
    graph.nodes.find((n) => n.id.endsWith(suffix))!;
  const locate = (id: string) => graph.nodes.find((n) => n.id === id);
  lf.getNodeModelById = locate as unknown as typeof lf.getNodeModelById;
  lf.setProperties = (id, props) =>
    Object.assign(locate(id)!.properties, props);
  lf.graphModel = {
    moveNodes: (ids: string[], dx: number, dy: number) =>
      ids.forEach((id) => {
        const n = locate(id)!;
        n.x! += dx;
        n.y! += dy;
      }),
  } as unknown as LogicFlow["graphModel"];
  const resize = vi
    .mocked(lf.on)
    .mock.calls.find(([name]) => name === sectionResizeEvent)![1];
  const minimum = vi
    .mocked(lf.on)
    .mock.calls.find(([name]) => name === setLongMinimumEvent)![1];
  const drag = vi
    .mocked(lf.on)
    .mock.calls.find(([name]) => name === "node:resize")![1];
  return { lf, find, resize, minimum, drag };
}

it("手调最小高度后正文可继续增高，删短回到手设值，恢复自动后按内容收起", async () => {
  await flow.switchMode(store.activeFileId);
  await flow.importSources(store.activeFileId, "battle", ["#TA#long"]);
  const { lf, find, resize, minimum } = liveSheet();
  const model = find("_battle_heading");
  const line = find("_battle_member_1_portrait");
  const before = line.y!;
  const original = model.height!;
  const paper = graph.nodes[0].height!;
  lf.graphModel.eventCenter = {
    emit: (event: string, data: { heights: Map<string, number> }) => {
      if (event === measureSectionEvent) data.heights.set(model.id, original);
    },
  } as unknown as typeof lf.graphModel.eventCenter;
  const reserve = { model, minimum: original + 90, handled: false };
  minimum(reserve);
  expect(reserve.handled).toBe(true);
  expect(model.properties.meta?.longMinHeight).toBe(original + 90);
  expect(line.y).toBe(before + 90);
  resize({ model, height: original + 220 });
  expect(model.height).toBe(original + 220);
  expect(line.y).toBe(before + 220);
  resize({ model, height: original });
  expect(model.height).toBe(original + 90);
  expect(graph.nodes[0].height).toBe(paper + 90);
  minimum({ model });
  expect(model.properties.meta?.longMinHeight).toBeUndefined();
  expect(model.height).toBe(original);
  expect(line.y).toBe(before);
  expect(graph.nodes[0].height).toBe(paper);
});

it("拖动长图文字结束后只移动一次下方内容，保留横向缩放且手势可一次撤销", async () => {
  await flow.switchMode(store.activeFileId);
  await flow.importSources(store.activeFileId, "battle", ["#TA#drag"]);
  const { lf, find, drag } = liveSheet();
  flow.history.open(store.getTab(store.activeFileId)!);
  graph = structuredClone(graph);
  const model = find("_battle_heading");
  const before = find("_battle_member_1_portrait").y!;
  const original = model.height!,
    width = model.width!,
    top = model.y! - original / 2;
  lf.graphModel.eventCenter = {
    emit: (event: string, data: { heights: Map<string, number> }) => {
      if (event === measureSectionEvent) data.heights.set(model.id, original);
    },
  } as unknown as typeof lf.graphModel.eventCenter;
  for (let i = 1; i <= 3; i++) {
    const previous = structuredClone(model);
    model.height! += 20;
    model.y! += 10;
    model.width! -= 8;
    model.x! -= 4;
    Object.assign(model.properties, {
      height: model.height,
      width: model.width,
    });
    drag({ preData: previous, model });
    expect(find("_battle_member_1_portrait").y).toBe(before);
  }
  window.dispatchEvent(new MouseEvent("mouseup"));
  expect(model.properties.meta?.longMinHeight).toBe(original + 60);
  expect(model.y! - model.height! / 2).toBe(top);
  expect(model.properties.style.width).toBe(width - 24);
  expect(find("_battle_member_1_portrait").y).toBe(before + 60);
  flow.history.controls.undo();
  expect(find("_battle_member_1_portrait").y).toBe(before);
  expect(find("_battle_heading").properties.style.width).toBe(width);
  expect(flow.history.controls.canUndo).toBe(false);
});

it("旧道馆原位修改文字沿用原版式，首次全量重排后仍可重新打开旧前言", async () => {
  await flow.switchMode(store.activeFileId);
  await flow.importSources(store.activeFileId, "battle", ["#TA#old"]);
  const source = {
    ...flow.project.value,
    showQr: false,
    note: "站位会影响实战。\n按图中顺序摆放式神。",
  };
  const old = buildDojoGraph(source, undefined, {
    legacyDetails: true,
    legacyLongLayout: true,
    legacyGuidePreface: true,
  }).graph;
  store.addGraphTab(old, "上期道馆", source);
  graph = structuredClone(old);
  const { find, resize } = liveSheet();
  const originalY = find("_page_lineups").y;
  const originalHeight = graph.nodes[0].height!;
  const name = find("_battle_member_1_name");
  name.properties.text = {
    content: "<p>手写简称</p><p>二号机</p>",
    rich: true,
  };
  resize({ model: name, height: 142 });
  expect(find("_page_lineups").y).toBe(originalY);
  expect(find("_page_noticeText").properties.text?.content).toBe(source.note);
  expect(graph.nodes[0].height).toBeGreaterThan(originalHeight);
  expect(flow.project.value.longBodyHeights?.[name.id]).toBe(142);
  flow.configure({ showNames: false, longDetails: { buildNames: true } });
  expect(find("_page_noticeText")).toBeUndefined();
  expect(find("_page_prefaceText").properties.meta?.visible).toBe(false);
  expect(find("_battle_member_1_name").properties.meta?.visible).toBe(false);
  flow.configure({ showNames: true, longSections: { preface: true } });
  expect(find("_page_prefaceText").properties.text?.content).toBe(source.note);
  expect(find("_page_prefaceText").properties.meta?.visible).toBe(true);
  expect(find("_battle_member_1_name").properties.text).toEqual(
    name.properties.text,
  );
  expect(find("_page_lineups").y!).toBeGreaterThan(
    find("_page_prefacePaper").y!,
  );
});

it("长图隐藏二维码后本机和 JSON 重开均保留原码与手写题注", async () => {
  await flow.switchMode(store.activeFileId);
  flow.configure({ showQr: true });
  await flow.importSources(store.activeFileId, "battle", ["#TA#battle"]);
  const qr = () =>
    graph.nodes.find((n) => n.properties.templateBinding?.kind === "teamQr");
  const caption = () =>
    graph.nodes.find((n) => n.id.endsWith("_battle_qrCaption"))!;
  const image = qr()!.properties.image!.url;
  const text = { rich: true, content: "<p>水麒麟 · 先标记</p>" };
  caption().properties.text = text;
  const full = graph.nodes[0].properties.style.height;
  flow.configure({ showQr: false });
  expect(flow.project.value.showQr).toBe(false);
  expect(qr()).toBeUndefined();
  expect(JSON.stringify(store.getTab(store.activeFileId))).not.toContain(image);
  expect(caption().properties).toMatchObject({
    text,
    meta: { visible: false },
  });
  expect(graph.nodes[0].properties.style.height).toBeLessThan(full);
  await flow.configure({ theme: "builtin-ink" });
  await reopenLocalWorkspace();
  expect(qr()).toBeUndefined();
  flow.configure({ showQr: true });
  expect(qr()?.properties.image?.url).toBe(image);
  expect(caption().properties).toMatchObject({ text, meta: { visible: true } });

  flow.configure({ showQr: false });
  const saved = JSON.parse(JSON.stringify(store.workspaceDocument()));
  expect(store.importData(saved)).toBe(true);
  graph = saved.fileList[0].graphRawData;
  expect(qr()).toBeUndefined();
  flow.configure({ showQr: true });
  expect(qr()?.properties.image?.url).toBe(image);
  expect(caption().properties).toMatchObject({ text, meta: { visible: true } });
  expect(flow.project.value.entries).toHaveLength(1);
});

it("整页超过排版上限时保留输入文本与旧纸高，缩短后可在原位恢复排版", async () => {
  await flow.switchMode(store.activeFileId);
  const initial = flow.project.value;
  const draft = parseGuideDraft({
    title: "斗技",
    matchups: [
      {
        condition: "后手",
        base: [{ picks: [["须佐之男"]] }],
        operations: ["原打法"],
      },
    ],
  });
  flow.saveDojo(initial, appendGuideDraft(initial, draft));
  const { find, resize } = liveSheet();
  const model = find("_operation"),
    paper = graph.nodes[0].properties.style.height;
  const content = "先标记对方输出。".repeat(900);
  model.properties.text = { content, rich: false };
  resize({ model, height: guideHeightLimit - 1 });
  const saved = store.getTab(store.activeFileId)!.graphRawData as GraphDocument;
  expect(
    saved.nodes.find((n) => n.id === model.id)?.properties.text?.content,
  ).toBe(content);
  expect(saved.nodes[0].properties.style.height).toBe(paper);
  expect(flow.project.value.longBodyHeights?.[model.id]).toBeUndefined();
  model.properties.text.content = "精简版";
  resize({ model, height: 94 });
  expect(model.properties.style.height).toBe(94);
  expect(flow.project.value.longBodyHeights?.[model.id]).toBe(94);
  expect(graph.nodes[0].properties.style.height).toBeLessThan(guideHeightLimit);
});

it("撤销和重做首队导入恢复自动页名，撤销后导入其他阵容会重新取名", async () => {
  const id = store.activeFileId;
  const file = store.getTab(id)!;
  flow.history.open(file);
  const controls = flow.history.controls;
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  expect(file.label).toBe(sample.teamName);
  controls.undo();
  expect(file).toMatchObject({
    label: "画布 1",
    name: "画布 1",
    isDefaultName: true,
  });
  expect(graph.nodes).toHaveLength(0);
  controls.redo();
  expect(file).toMatchObject({
    label: sample.teamName,
    name: sample.teamName,
    isDefaultName: false,
  });
  controls.undo();
  decode.mockResolvedValueOnce({ ...sample, teamName: "后手应对" });
  await flow.pasteInputs(id, undefined, [clipboardCode + "AAAA"]);
  expect(file).toMatchObject({
    label: "后手应对",
    name: "后手应对",
    isDefaultName: false,
  });
  expect(controls.canRedo).toBe(false);
});

it("手动命名后撤销或重做导入不会覆盖用户命名", async () => {
  const id = store.activeFileId;
  const file = store.getTab(id)!;
  flow.history.open(file);
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  store.renameFile(id, "我的标题");
  flow.history.controls.undo();
  expect(graph.nodes).toHaveLength(0);
  expect(file).toMatchObject({
    label: "我的标题",
    name: "我的标题",
    isDefaultName: false,
  });
  flow.history.controls.redo();
  expect(file.label).toBe("我的标题");
  expect(graph.nodes.length).toBeGreaterThan(0);
});

it("新建 PVP 复制默认作者和题图，收藏变化和存档重开不改变空白画布的首次出图", async () => {
  const author = {
    id: "author-one",
    kind: "author" as const,
    name: "春山",
    bio: "第一段\n第二段",
    avatar: "https://example.com/portrait.png",
    showName: true,
    showAvatar: true,
    showBio: false,
  };
  const cover = {
    id: "cover-one",
    kind: "cover" as const,
    url: "https://example.com/cover.png",
  };
  flow.content.library = {
    items: [author, cover],
    defaults: { author: author.id, cover: cover.id },
  };
  await flow.switchMode(store.activeFileId);
  const id = store.activeFileId;
  expect(graph.nodes).toHaveLength(0);
  expect(flow.project.value.pendingLongContent?.author?.name).toBe("春山");
  author.name = "另一位";
  flow.content.library = { items: [], defaults: {} };
  const payload = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeFileId: id,
      activeFile: store.getTab(id)?.name,
      fileList: store.fileList,
    }),
  );
  expect(store.importData(payload)).toBe(true);
  await flow.importSources(id, "battle", ["#TA#a"]);
  const find = (key: string) =>
    graph.nodes.find((n) => n.id === "dojo_long_page_" + key)!;
  expect(flow.project.value.pendingLongContent).toBeUndefined();
  expect(find("authorName").properties.text?.content).toBe("春山");
  expect(find("authorBio").properties.meta?.visible).toBe(false);
  expect(find("authorAvatar").properties.image?.url).toBe(author.avatar);
  expect(find("illustration").properties.image?.url).toBe(cover.url);
  await flow.configure({ theme: "builtin-ink" });
  expect(find("authorName").properties.text?.content).toBe("春山");
  expect(find("illustration").properties.image?.url).toBe(cover.url);
  flow.create(true);
  expect(flow.project.value.pendingLongContent).toBeUndefined();
});

it("套用作者只换内容和显隐，固定同款题图后可恢复跟随主题", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#a"]);
  const find = (key: string) =>
    graph.nodes.find((n) => n.id === "dojo_long_page_" + key)!;
  const original = find("illustration").properties.image!.url;
  const headline = find("heading");
  headline.properties.text = { content: "我的攻略", rich: false };
  expect(flow.content.apply({ kind: "cover", url: original })).toBe(true);
  expect(flow.content.current?.followTheme).toBe(false);
  await flow.configure({ theme: "builtin-ink" });
  expect(find("illustration").properties.image?.url === original).toBe(true);
  expect(flow.content.apply({ kind: "cover", url: "" })).toBe(true);
  expect(flow.content.current?.followTheme).toBe(true);
  expect(find("illustration").properties.image?.url === original).toBe(false);
  const author = {
    kind: "author" as const,
    name: "名字",
    bio: "简介",
    avatar: "https://example.com/author.png",
    showName: true,
    showBio: true,
    showAvatar: true,
  };
  expect(flow.content.apply(author)).toBe(true);
  find("authorBio").properties.text = {
    content: "<p><strong>新内容</strong> &amp; 攻略</p><p>次行</p>",
    rich: true,
  };
  flow.content.open();
  expect(flow.content.current?.author?.bio).toBe("新内容 & 攻略\n次行");
  const before = find("lineups").y!;
  expect(flow.content.apply({ ...author, bio: "每行说明\n".repeat(8) })).toBe(
    true,
  );
  expect(find("lineups").y!).toBeGreaterThan(before);
  expect(find("heading").properties.text?.content).toBe("我的攻略");
  expect(flow.content.apply(author)).toBe(true);
  expect(find("lineups").y).toBe(before);
});
