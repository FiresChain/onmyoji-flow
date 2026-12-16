import { afterEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import TeamWorkspaceTree, {
  type WorkspaceRoot,
} from "@/components/flow/TeamWorkspaceTree.vue";

enableAutoUnmount(afterEach);

const picture = (name: string) => new File([], name, { type: "image/png" });
const textFile = (name: string) =>
  new File(["#TA#sample"], name, { type: "text/plain" });

function render(
  activeId = "normal",
  selectedEntryId?: string,
  modeSwitchDisabledReason: (id: string) => string | undefined = () =>
    undefined,
) {
  const roots: WorkspaceRoot[] = [
    {
      id: "normal",
      label: "竖版攻略",
      dojo: false,
      entries: [{ id: "arena", title: "真蛇" }],
    },
    {
      id: "dojo",
      label: "道馆突破",
      dojo: true,
      entries: [
        {
          id: "config",
          title: "配置一",
          role: "config",
          canConfigure: true,
          managed: true,
        },
        {
          id: "first",
          title: "出战一",
          role: "battle",
          canConfigure: true,
          managed: true,
        },
        { id: "second", title: "出战二", role: "battle", managed: true },
      ],
    },
    { id: "empty", label: "空白画布", dojo: false, entries: [] },
    { id: "new-dojo", label: "新道馆", dojo: true, entries: [] },
    {
      id: "managed",
      label: "常规画布",
      dojo: false,
      entries: [
        { id: "black", title: "黑镜", managed: true },
        { id: "white", title: "白镜", managed: true },
      ],
    },
  ];
  return mount(TeamWorkspaceTree, {
    attachTo: document.body,
    props: { roots, activeId, selectedEntryId, modeSwitchDisabledReason },
  });
}

function menuButtons() {
  return [
    ...document.body.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
  ];
}

function menuButton(label: string) {
  const action = menuButtons().find(
    (button) => button.getAttribute("aria-label") === label,
  );
  expect(action).toBeDefined();
  return action!;
}

function clickMenu(label: string) {
  menuButton(label).click();
}

function transferEvent(
  type: "dragstart" | "dragover" | "dragleave" | "dragend" | "drop" | "paste",
  data: object,
  init: MouseEventInit = {},
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  Object.defineProperty(
    event,
    type === "paste" ? "clipboardData" : "dataTransfer",
    {
      value: type === "paste" ? { getData: () => "", ...data } : data,
    },
  );
  return event;
}

function dragData() {
  const types: string[] = [];
  return {
    types,
    files: [],
    effectAllowed: "none",
    dropEffect: "none",
    clearData: vi.fn(() => (types.length = 0)),
    setData: vi.fn((type: string) => types.push(type)),
  };
}

describe("TeamWorkspaceTree", () => {
  it("follows the active tab and entry, and can pause and resume linked selection", async () => {
    const wrapper = render("normal", "arena");
    const regular = wrapper.get('[data-root-id="normal"]');
    const dojo = wrapper.get('[data-root-id="dojo"]');
    const link = wrapper.get('[aria-label="Link with Editor"]');
    expect(link.attributes("aria-pressed")).toBe("true");
    expect(regular.get("[data-entry-row]").classes()).toContain("is-selected");
    expect(regular.find("[data-group-role]").exists()).toBe(false);
    expect(regular.find('[aria-label="真蛇的操作"]').exists()).toBe(false);

    await wrapper.setProps({ activeId: "dojo", selectedEntryId: "second" });
    const battle = dojo.get('[data-group-role="battle"]');
    expect(battle.get(".is-selected").text()).toBe("出战二");
    expect(
      dojo
        .get('[data-group-role="config"] button[aria-expanded]')
        .attributes("aria-expanded"),
    ).toBe("false");

    await link.trigger("click");
    await wrapper.setProps({ activeId: "normal", selectedEntryId: "arena" });
    expect(dojo.get(".is-selected").text()).toBe("出战二");
    await battle.get('[title="出战一"]').trigger("click");
    expect(wrapper.emitted("activate")).toEqual([["dojo", "first"]]);
    expect(battle.get(".is-selected").text()).toBe("出战一");

    const frame = wrapper.get("nav");
    vi.spyOn(frame.element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 200, 120),
    );
    vi.spyOn(
      regular.get("[data-entry-row]").element,
      "getBoundingClientRect",
    ).mockReturnValue(new DOMRect(0, 140, 200, 29));
    await link.trigger("click");
    await nextTick();
    expect(link.attributes("aria-pressed")).toBe("true");
    expect(regular.get(".is-selected").text()).toBe("真蛇");
    expect(frame.element.scrollTop).toBe(49);
  });

  it("routes a file picker, a drop and a focused paste to their own root and folder", async () => {
    const wrapper = render("normal", "arena");
    const dojo = wrapper.get('[data-root-id="dojo"]');
    const picker = wrapper.get<HTMLInputElement>("input[type=file]");
    const open = vi.spyOn(picker.element, "click").mockImplementation(() => {});
    await dojo.get('[title="道馆突破"]').trigger("click");
    expect(wrapper.emitted("activate")).toEqual([["dojo"]]);
    const config = dojo.get('[data-group-role="config"]');
    const battle = dojo.get('[data-group-role="battle"]');
    await config.get('[aria-label="导入配置码"]').trigger("click");
    expect(open).toHaveBeenCalledOnce();
    expect(picker.element.multiple).toBe(true);
    const configFiles = [picture("配置一.png"), picture("配置二.png")];
    Object.defineProperty(picker.element, "files", { value: configFiles });
    await picker.trigger("change");

    const files = [picture("翻牌.png"), textFile("翻牌.TXT")];
    const dragData = { files, types: ["Files"], dropEffect: "none" };
    battle.element.dispatchEvent(transferEvent("dragover", dragData));
    expect(dragData.dropEffect).toBe("copy");
    const drop = transferEvent("drop", dragData);
    battle.element.dispatchEvent(drop);
    expect(drop.defaultPrevented).toBe(true);

    const control = battle.get<HTMLButtonElement>("button[aria-expanded]");
    control.element.focus();
    const paste = transferEvent("paste", { getData: () => "  #TA#sample  " });
    document.activeElement?.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);

    const regular = wrapper.get('[data-root-id="normal"]');
    const plainText = transferEvent("paste", { getData: () => "其他文字" });
    regular.element.dispatchEvent(plainText);
    expect(plainText.defaultPrevented).toBe(false);
    expect(wrapper.emitted("import")).toEqual([
      ["dojo", "config", configFiles],
      ["dojo", "battle", files],
    ]);
    expect(wrapper.emitted("paste-inputs")).toEqual([
      ["dojo", "battle", ["#TA#sample"]],
    ]);
  });

  it("creates blank or dojo canvases from the header and the open space", async () => {
    const wrapper = render("empty");
    await wrapper.get('[aria-label="新建画布"]').trigger("click");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "新建空白画布",
      "新建道馆画布",
    ]);
    clickMenu("新建空白画布");

    await wrapper.get("nav").trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "新建空白画布",
      "新建道馆画布",
    ]);
    clickMenu("新建道馆画布");
    expect(wrapper.emitted("create")).toEqual([[false], [true]]);
  });

  it("opens the same picker from the header and both root modes, keeping workspace JSON separate", async () => {
    const wrapper = render("normal");
    const picker = wrapper.get<HTMLInputElement>("input[type=file]");
    const open = vi.spyOn(picker.element, "click").mockImplementation(() => {});
    expect(picker.element.accept).toBe("image/*,.txt");
    const files = [picture("阵容码.png"), textFile("阵容码.txt")];
    Object.defineProperty(picker.element, "files", { value: files });

    await wrapper.get('[aria-label="导入阵容码"]').trigger("click");
    expect(open).toHaveBeenCalledTimes(1);
    await picker.trigger("change");

    const dojo = wrapper.get('[data-root-id="dojo"]');
    await dojo.get('[aria-label="导入到道馆突破"]').trigger("click");
    expect(open).toHaveBeenCalledTimes(2);
    expect(menuButtons()).toEqual([]);
    await picker.trigger("change");

    await wrapper
      .get('[data-root-id="normal"] [data-root-row]')
      .trigger("contextmenu");
    clickMenu("导入阵容码…");
    expect(open).toHaveBeenCalledTimes(3);
    await picker.trigger("change");

    expect(wrapper.emitted("open")).toBeUndefined();
    expect(wrapper.emitted("import")).toEqual([
      ["normal", undefined, files],
      ["dojo", undefined, files],
      ["normal", undefined, files],
    ]);
    await wrapper.get('[aria-label="导入工作区 JSON"]').trigger("click");
    expect(open).toHaveBeenCalledTimes(3);
    expect(wrapper.emitted("open")).toEqual([["normal"]]);
  });

  it("keeps an import action and paste hint on an empty root without repeating empty folder controls", async () => {
    const wrapper = render("empty");
    const picker = wrapper.get<HTMLInputElement>("input[type=file]");
    const open = vi.spyOn(picker.element, "click").mockImplementation(() => {});
    const regular = wrapper.get('[data-root-id="empty"]');
    const emptyActions = regular.get(".workspace-tree-empty");
    expect(emptyActions.text()).toContain("粘贴阵容码或二维码");
    expect(
      emptyActions.findAll("button").map((button) => button.text()),
    ).toEqual(["导入阵容码"]);
    await emptyActions.get("button").trigger("click");
    expect(open).toHaveBeenCalledOnce();

    await wrapper.setProps({ activeId: "new-dojo" });
    const dojo = wrapper.get('[data-root-id="new-dojo"]');
    expect(
      dojo
        .findAll(".workspace-tree-empty button")
        .map((button) => button.text()),
    ).toEqual(["导入阵容码"]);
    expect(dojo.findAll('[aria-label="导入配置码"]')).toHaveLength(1);
    expect(dojo.findAll('[aria-label="导入翻牌码"]')).toHaveLength(1);
  });

  it("checks the canvas again when opened by the more button or right-click", async () => {
    let normalBlank = false;
    const reason = "只有空白画布可以切换模式";
    const modeSwitchDisabledReason = vi.fn((id: string) =>
      (id === "normal" && !normalBlank) || id === "dojo" ? reason : undefined,
    );
    const wrapper = render("normal", undefined, modeSwitchDisabledReason);
    const regular = wrapper.get('[data-root-id="normal"]');
    const more = regular.get('[aria-label="竖版攻略的操作"]');
    await more.trigger("click");
    const actions = ["导入阵容码…", "重命名画布", "删除画布", "切换为道馆"];
    expect(
      menuButtons().map((button) => button.getAttribute("aria-label")),
    ).toEqual(actions);
    const disabled = menuButton("切换为道馆");
    expect(disabled.getAttribute("aria-disabled")).toBe("true");
    expect(disabled.textContent).toContain(reason);
    clickMenu("切换为道馆");
    expect(wrapper.emitted("switch-mode")).toBeUndefined();

    normalBlank = true;
    await regular.get("[data-root-row]").trigger("contextmenu");
    expect(modeSwitchDisabledReason.mock.calls).toEqual([
      ["normal"],
      ["normal"],
    ]);
    expect(menuButton("切换为道馆").hasAttribute("aria-disabled")).toBe(false);
    clickMenu("切换为道馆");
    expect(wrapper.emitted("switch-mode")).toEqual([["normal"]]);

    await regular.get("[data-root-row]").trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual(actions);
    clickMenu("删除画布");
    expect(wrapper.emitted("delete-root")).toEqual([["normal"]]);

    await wrapper.get('[aria-label="道馆突破的操作"]').trigger("click");
    expect(menuButton("切换为常规").getAttribute("aria-disabled")).toBe("true");
    await wrapper.get('[aria-label="新道馆的操作"]').trigger("click");
    clickMenu("切换为常规");
    expect(wrapper.emitted("switch-mode")).toEqual([["normal"], ["new-dojo"]]);
  });

  it("pastes into the active root after closing an inactive root menu and leaves rename inputs alone", async () => {
    const wrapper = render();
    const dojoMore = wrapper.get('[aria-label="道馆突破的操作"]');
    await dojoMore.trigger("click");
    expect(document.activeElement).toBe(menuButtons()[0]);
    menuButtons()[0]?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(document.activeElement).toBe(dojoMore.element);

    const pasted = () =>
      transferEvent("paste", { getData: () => "#TA#sample" });
    document.activeElement?.dispatchEvent(pasted());
    expect(wrapper.emitted("paste-inputs")).toEqual([
      ["normal", undefined, ["#TA#sample"]],
    ]);

    await dojoMore.trigger("click");
    clickMenu("重命名画布");
    await nextTick();
    const input = wrapper.get('[aria-label="画布名称"]');
    const event = pasted();
    input.element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(wrapper.emitted("paste-inputs")).toHaveLength(1);
  });

  it("shows reorder, rename and remove for managed regular entries without dojo role actions", async () => {
    const wrapper = render("managed", "black");
    const managed = wrapper.get('[data-root-id="managed"]');
    await managed.get('[aria-label="黑镜的操作"]').trigger("click");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "导入阵容码…",
      "重命名阵容",
      "下移",
      "移除阵容",
    ]);
    clickMenu("下移");
    expect(wrapper.emitted("move")).toEqual([["managed", "black", 1]]);

    await managed.get('[title="白镜"]').trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "导入阵容码…",
      "重命名阵容",
      "上移",
      "移除阵容",
    ]);
    clickMenu("移除阵容");
    expect(wrapper.emitted("remove")).toEqual([["managed", "white"]]);
  });

  it("restricts move to the current folder and role changes to eligible entries", async () => {
    const wrapper = render("dojo", "first");
    const dojo = wrapper.get('[data-root-id="dojo"]');
    const firstMore = dojo.get('[aria-label="出战一的操作"]');
    await firstMore.trigger("click");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "导入翻牌码…",
      "重命名阵容",
      "下移",
      "移至配置码",
      "移除阵容",
    ]);
    clickMenu("下移");
    await firstMore.trigger("click");
    clickMenu("移至配置码");
    expect(wrapper.emitted("move")).toEqual([["dojo", "first", 1]]);
    expect(wrapper.emitted("role")).toEqual([["dojo", "first", "config"]]);

    const secondMore = dojo.get('[aria-label="出战二的操作"]');
    await secondMore.trigger("click");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "导入翻牌码…",
      "重命名阵容",
      "上移",
      "移除阵容",
    ]);
    clickMenu("重命名阵容");
    await nextTick();
    const name = wrapper.get<HTMLInputElement>('[aria-label="阵容名称"]');
    await name.setValue("新名字");
    await name.trigger("keydown.enter");
    expect(wrapper.emitted("rename")).toEqual([["dojo", "second", "新名字"]]);
  });

  it("blocks imports and navigation while the import mask is active", async () => {
    const wrapper = render("dojo", "first");
    await wrapper.setProps({ busy: true });
    const dojo = wrapper.get('[data-root-id="dojo"]');
    expect(wrapper.get("nav").attributes("aria-busy")).toBe("true");
    expect(
      dojo.get('[aria-label="导入翻牌码"]').attributes("disabled"),
    ).toBeDefined();
    const drop = transferEvent("drop", { files: [picture("翻牌.png")] });
    dojo.get('[data-group-role="battle"]').element.dispatchEvent(drop);
    expect(drop.defaultPrevented).toBe(true);
    expect(wrapper.emitted("import")).toBeUndefined();
    dojo
      .get('[data-group-role="battle"]')
      .element.dispatchEvent(
        transferEvent("paste", { getData: () => "#TA#sample" }),
      );
    expect(wrapper.emitted("paste-inputs")).toBeUndefined();
    await dojo.get('[title="出战二"]').trigger("click");
    expect(wrapper.emitted("activate")).toBeUndefined();
  });
});

describe("managed team drag and drop", () => {
  it("drops a configuration onto the battle folder through a private drag marker", async () => {
    const wrapper = render("dojo", "config");
    const source = wrapper.get('[title="配置一"]');
    const target = wrapper.get('[data-group-role="battle"] [data-group-row]');
    const data = dragData();
    expect(source.attributes("draggable")).toBe("true");
    source.element.dispatchEvent(transferEvent("dragstart", data));
    expect(data.effectAllowed).toBe("move");
    expect(data.clearData).toHaveBeenCalledOnce();
    expect(data.setData.mock.calls).toEqual([
      ["application/x-onmyoji-flow-team-move", "move"],
    ]);
    target.element.dispatchEvent(transferEvent("dragover", data));
    await nextTick();
    expect(data.dropEffect).toBe("move");
    expect(target.classes()).toContain("is-team-drop");
    target.element.dispatchEvent(transferEvent("drop", data));
    await nextTick();
    expect(target.classes()).not.toContain("is-team-drop");
    expect(wrapper.emitted("transfer")).toStrictEqual([
      [{ fromRoot: "dojo", entryId: "config", toRoot: "dojo", role: "battle" }],
    ]);
    expect(wrapper.emitted("activate")).toBeUndefined();
    expect(wrapper.emitted("import")).toBeUndefined();
  });

  it("drops across roots above or below a managed row and omits the role on a root drop", async () => {
    const wrapper = render("managed", "black");
    const source = wrapper.get(
      '[data-entry-id="black"] [data-team-drag-handle]',
    );
    const dojo = wrapper.get('[data-root-id="dojo"]');
    await dojo.get('[aria-label="展开道馆突破"]').trigger("click");
    await dojo
      .get('[data-group-role="battle"] button[aria-expanded]')
      .trigger("click");
    const target = dojo.get('[data-entry-id="second"]');
    vi.spyOn(target.element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 100, 200, 30),
    );
    for (const [side, clientY] of [
      ["before", 102],
      ["after", 128],
    ] as const) {
      const data = dragData();
      source.element.dispatchEvent(transferEvent("dragstart", data));
      target.element.dispatchEvent(
        transferEvent("dragover", data, { clientY }),
      );
      await nextTick();
      expect(target.attributes("data-team-drop-side")).toBe(side);
      target.element.dispatchEvent(transferEvent("drop", data, { clientY }));
    }
    const data = dragData();
    source.element.dispatchEvent(transferEvent("dragstart", data));
    dojo
      .get("[data-root-row]")
      .element.dispatchEvent(transferEvent("drop", data));
    expect(wrapper.emitted("transfer")).toStrictEqual([
      [
        {
          fromRoot: "managed",
          entryId: "black",
          toRoot: "dojo",
          role: "battle",
          anchorId: "second",
          side: "before",
        },
      ],
      [
        {
          fromRoot: "managed",
          entryId: "black",
          toRoot: "dojo",
          role: "battle",
          anchorId: "second",
          side: "after",
        },
      ],
      [{ fromRoot: "managed", entryId: "black", toRoot: "dojo" }],
    ]);
  });

  it("blocks drops without a valid managed source or destination", async () => {
    const wrapper = render("dojo", "second");
    const source = wrapper.get(
      '[data-entry-id="second"] [data-team-drag-handle]',
    );
    await wrapper.get('[aria-label="展开竖版攻略"]').trigger("click");
    const legacy = wrapper.get('[data-entry-id="arena"]');
    expect(legacy.find("[data-team-drag-handle]").exists()).toBe(false);
    const config = wrapper.get('[data-group-role="config"] [data-group-row]');
    const data = dragData();
    source.element.dispatchEvent(transferEvent("dragstart", data));
    for (const invalid of [config, legacy, source]) {
      invalid.element.dispatchEvent(transferEvent("dragover", data));
      expect(data.dropEffect).toBe("none");
    }
    config.element.dispatchEvent(transferEvent("drop", data));
    expect(wrapper.emitted("transfer")).toBeUndefined();

    const emptyRoot = wrapper.get('[data-root-id="empty"] [data-root-row]');
    source.element.dispatchEvent(transferEvent("dragstart", data));
    emptyRoot.element.dispatchEvent(transferEvent("dragover", data));
    await nextTick();
    expect(emptyRoot.classes()).toContain("is-team-drop");
    source.element.dispatchEvent(transferEvent("dragend", data));
    await nextTick();
    expect(emptyRoot.classes()).not.toContain("is-team-drop");
    const foreignDrop = transferEvent("drop", data);
    emptyRoot.element.dispatchEvent(foreignDrop);
    expect(foreignDrop.defaultPrevented).toBe(false);
    expect(wrapper.emitted("transfer")).toBeUndefined();
  });

  it("unfolds hovered roots and groups without changing selection", async () => {
    vi.useFakeTimers();
    try {
      const wrapper = render("managed", "black");
      const source = wrapper.get(
        '[data-entry-id="black"] [data-team-drag-handle]',
      );
      const targetRoot = wrapper.get('[data-root-id="dojo"]');
      const data = dragData();
      source.element.dispatchEvent(transferEvent("dragstart", data));
      targetRoot
        .get("[data-root-row]")
        .element.dispatchEvent(transferEvent("dragover", data));
      await vi.advanceTimersByTimeAsync(600);
      const target = targetRoot.get('[data-group-role="battle"]');
      expect(target.find('[data-entry-id="second"]').exists()).toBe(false);
      target
        .get("[data-group-row]")
        .element.dispatchEvent(transferEvent("dragover", data));
      await vi.advanceTimersByTimeAsync(600);
      expect(target.find('[data-entry-id="second"]').exists()).toBe(true);
      expect(wrapper.emitted("activate")).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("scrolls a long tree when dragging near the edge and stops when leaving", async () => {
    const wrapper = render("managed", "black");
    await nextTick();
    const frame = wrapper.get("nav");
    const source = wrapper.get(
      '[data-entry-id="black"] [data-team-drag-handle]',
    );
    const atPointer = wrapper.get('[data-root-id="empty"] [data-root-row]');
    vi.spyOn(frame.element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 200, 120),
    );
    const hitTest = Object.getOwnPropertyDescriptor(
      document,
      "elementFromPoint",
    );
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => atPointer.element,
    });
    vi.useFakeTimers();
    try {
      const data = dragData();
      source.element.dispatchEvent(transferEvent("dragstart", data));
      frame.element.dispatchEvent(
        transferEvent("dragover", data, { clientX: 90, clientY: 115 }),
      );
      vi.advanceTimersToNextFrame();
      await nextTick();
      const scrollTop = frame.element.scrollTop;
      expect(scrollTop).toBeGreaterThan(0);
      expect(atPointer.classes()).toContain("is-team-drop");
      frame.element.dispatchEvent(
        transferEvent("dragleave", data, {
          relatedTarget: wrapper.element,
        }),
      );
      vi.advanceTimersByTime(600);
      await nextTick();
      expect(frame.element.scrollTop).toBe(scrollTop);
      expect(atPointer.classes()).not.toContain("is-team-drop");
      expect(
        wrapper.find('[data-root-id="empty"] .workspace-tree-empty').exists(),
      ).toBe(false);
    } finally {
      vi.useRealTimers();
      if (hitTest) Object.defineProperty(document, "elementFromPoint", hitTest);
      else Reflect.deleteProperty(document, "elementFromPoint");
    }
  });

  it("offers a click and keyboard destination menu with distinct labels for matching canvas names", async () => {
    const wrapper = render("managed", "black");
    await wrapper.setProps({
      roots: wrapper
        .props("roots")
        .map((root) =>
          root.id === "empty" ? { ...root, label: "道馆突破" } : root,
        ),
    });
    await wrapper.get('[aria-label="移动黑镜"]').trigger("click");
    expect(
      document.querySelector('[role="menu"][aria-label="移动到"]'),
    ).toBeTruthy();
    expect(
      menuButtons().map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "竖版攻略",
      "道馆突破（标签 2） · 翻牌码",
      "道馆突破（标签 3）",
      "新道馆 · 翻牌码",
      "常规画布 · 末尾",
    ]);
    menuButtons()[0]?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    expect(document.activeElement).toBe(
      menuButton("道馆突破（标签 2） · 翻牌码"),
    );
    clickMenu("道馆突破（标签 2） · 翻牌码");
    expect(wrapper.emitted("transfer")).toStrictEqual([
      [
        {
          fromRoot: "managed",
          entryId: "black",
          toRoot: "dojo",
          role: "battle",
        },
      ],
    ]);
  });
});

it("点击树空白处清除高亮，点回文件时恢复追加", async () => {
  const wrapper = render("normal", "arena");
  const frame = wrapper.get(".workspace-tree-content");
  expect(wrapper.find(".is-current").exists()).toBe(true);
  await frame.trigger("click");
  expect(wrapper.emitted("update:pasteNew")).toEqual([[true]]);
  await wrapper.setProps({ pasteNew: true });
  expect(wrapper.find(".is-current").exists()).toBe(false);
  expect(wrapper.find(".is-selected").exists()).toBe(false);
  expect(frame.text()).toContain("粘贴将新建画布");
  await wrapper.get('[title="竖版攻略"]').trigger("click");
  expect(wrapper.emitted("update:pasteNew")).toEqual([[true], [false]]);
  expect(wrapper.emitted("activate")).toEqual([["normal"]]);
});
