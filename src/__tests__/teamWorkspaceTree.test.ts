import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

function pointer(
  target: EventTarget,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  clientX = 10,
  clientY = 10,
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
  });
  Object.assign(event, { pointerId: 1, pointerType: "mouse" });
  target.dispatchEvent(event);
}

function touch(
  target: EventTarget,
  type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
  clientX = 10,
  clientY = 10,
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const contact = { identifier: 1, clientX, clientY };
  Object.assign(event, {
    changedTouches: [contact],
    touches: type === "touchstart" || type === "touchmove" ? [contact] : [],
  });
  target.dispatchEvent(event);
  return event;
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
    const configLabel = config.get("[data-group-row] button");
    expect(configLabel.attributes("aria-expanded")).toBe("false");
    configLabel.element.dispatchEvent(
      new MouseEvent("click", { bubbles: true, detail: 1 }),
    );
    await nextTick();
    expect(configLabel.attributes("aria-expanded")).toBe("true");
    configLabel.element.dispatchEvent(
      new MouseEvent("click", { bubbles: true, detail: 2 }),
    );
    await configLabel.trigger("dblclick");
    expect(configLabel.attributes("aria-expanded")).toBe("true");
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
      "新建 PVP 画布",
    ]);
    clickMenu("新建空白画布");

    await wrapper.get("nav").trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "新建空白画布",
      "新建 PVP 画布",
    ]);
    clickMenu("新建 PVP 画布");
    expect(wrapper.emitted("create")).toEqual([[false], [true]]);
  });

  it("keeps the header and canvas import shortcuts separate from editing a guide and opening JSON", async () => {
    const wrapper = render("normal");
    const picker = wrapper.get<HTMLInputElement>("input[type=file]");
    const open = vi.spyOn(picker.element, "click").mockImplementation(() => {});
    expect(picker.element.accept).toBe("image/*,.txt");
    const files = [picture("阵容码.png"), textFile("阵容码.txt")];
    Object.defineProperty(picker.element, "files", { value: files });

    await wrapper.get('[aria-label="导入阵容码"]').trigger("click");
    expect(open).toHaveBeenCalledTimes(1);
    await picker.trigger("change");

    const regular = wrapper.get('[data-root-id="normal"] [data-root-row]');
    expect(regular.findAll("button")).toHaveLength(2);
    await regular.get('[title="竖版攻略"]').trigger("dblclick");
    expect(open).toHaveBeenCalledTimes(2);
    await picker.trigger("change");

    const dojo = wrapper.get('[data-root-id="dojo"] [data-root-row]');
    expect(dojo.findAll("button")).toHaveLength(2);
    await dojo.get('[title="道馆突破"]').trigger("dblclick");
    expect(open).toHaveBeenCalledTimes(2);
    expect(wrapper.emitted("edit")).toEqual([["dojo"]]);
    await dojo.trigger("contextmenu");
    clickMenu("导入阵容码…");
    expect(open).toHaveBeenCalledTimes(3);
    await picker.trigger("change");

    expect(wrapper.emitted("open")).toBeUndefined();
    expect(wrapper.emitted("import")).toEqual([
      ["normal", undefined, files],
      ["normal", undefined, files],
      ["dojo", undefined, files],
    ]);
    await wrapper.get('[aria-label="导入工作区 JSON"]').trigger("click");
    expect(open).toHaveBeenCalledTimes(3);
    expect(wrapper.emitted("open")).toEqual([["normal"]]);
  });

  it("uses the empty-canvas hint as a double-click and keyboard import shortcut", async () => {
    const wrapper = render("empty");
    const picker = wrapper.get<HTMLInputElement>("input[type=file]");
    const open = vi.spyOn(picker.element, "click").mockImplementation(() => {});
    const regular = wrapper.get('[data-root-id="empty"]');
    const hint = regular.get(".workspace-tree-empty");
    expect(hint.text()).toBe("粘贴阵容码或二维码");
    expect(hint.find("button").exists()).toBe(false);
    hint.element.dispatchEvent(
      new MouseEvent("click", { bubbles: true, detail: 1 }),
    );
    hint.element.dispatchEvent(
      new MouseEvent("click", { bubbles: true, detail: 2 }),
    );
    expect(open).not.toHaveBeenCalled();
    await hint.trigger("dblclick");
    expect(open).toHaveBeenCalledOnce();
    await hint.trigger("click");
    expect(open).toHaveBeenCalledTimes(2);

    await wrapper.setProps({ activeId: "new-dojo" });
    const dojo = wrapper.get('[data-root-id="new-dojo"]');
    expect(dojo.get(".workspace-tree-empty").text()).toBe("粘贴阵容码或二维码");
    expect(
      dojo.get('[data-group-role="config"] [data-group-row]').findAll("button"),
    ).toHaveLength(1);
    const battle = dojo.get('[data-group-role="battle"] [data-group-row]');
    expect(battle.findAll("button")).toHaveLength(1);
    await battle
      .get("button")
      .trigger("keydown", { key: "F10", shiftKey: true });
    clickMenu("导入翻牌码…");
    expect(open).toHaveBeenCalledTimes(3);
  });

  it("checks the canvas again when opened with the keyboard or right-click", async () => {
    let normalBlank = false;
    const reason = "只有空白画布可以切换模式";
    const modeSwitchDisabledReason = vi.fn((id: string) =>
      (id === "normal" && !normalBlank) || id === "dojo" ? reason : undefined,
    );
    const wrapper = render("normal", undefined, modeSwitchDisabledReason);
    const regular = wrapper.get('[data-root-id="normal"]');
    const label = regular.get('[title="竖版攻略"]');
    await label.trigger("keydown", { key: "F10", shiftKey: true });
    const actions = ["导入阵容码…", "重命名画布", "删除画布", "切换为 PVP"];
    expect(
      menuButtons().map((button) => button.getAttribute("aria-label")),
    ).toEqual(actions);
    const disabled = menuButton("切换为 PVP");
    expect(disabled.getAttribute("aria-disabled")).toBe("true");
    expect(disabled.textContent).toContain(reason);
    clickMenu("切换为 PVP");
    expect(wrapper.emitted("switch-mode")).toBeUndefined();

    normalBlank = true;
    await regular.get("[data-root-row]").trigger("contextmenu");
    expect(modeSwitchDisabledReason.mock.calls).toEqual([
      ["normal"],
      ["normal"],
    ]);
    expect(menuButton("切换为 PVP").hasAttribute("aria-disabled")).toBe(false);
    clickMenu("切换为 PVP");
    expect(wrapper.emitted("switch-mode")).toEqual([["normal"]]);

    await regular.get("[data-root-row]").trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual(actions);
    clickMenu("删除画布");
    expect(wrapper.emitted("delete-root")).toEqual([["normal"]]);

    await wrapper.get('[title="道馆突破"]').trigger("contextmenu");
    expect(menuButton("切换为常规").getAttribute("aria-disabled")).toBe("true");
    await wrapper.get('[title="新道馆"]').trigger("contextmenu");
    clickMenu("切换为常规");
    expect(wrapper.emitted("switch-mode")).toEqual([["normal"], ["new-dojo"]]);
  });

  it("pastes into the active root after closing an inactive root menu and leaves rename inputs alone", async () => {
    const wrapper = render();
    const dojoLabel = wrapper.get('[title="道馆突破"]');
    await dojoLabel.trigger("contextmenu");
    expect(document.activeElement).toBe(menuButtons()[0]);
    menuButtons()[0]?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(document.activeElement).toBe(dojoLabel.element);

    const pasted = () =>
      transferEvent("paste", { getData: () => "#TA#sample" });
    document.activeElement?.dispatchEvent(pasted());
    expect(wrapper.emitted("paste-inputs")).toEqual([
      ["normal", undefined, ["#TA#sample"]],
    ]);

    await dojoLabel.trigger("contextmenu");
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
    await managed.get('[title="黑镜"]').trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "编辑阵容",
      "导入阵容码…",
      "移动到",
      "重命名阵容",
      "下移",
      "移除阵容",
    ]);
    clickMenu("下移");
    expect(wrapper.emitted("move")).toEqual([["managed", "black", 1]]);

    await managed.get('[title="白镜"]').trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "编辑阵容",
      "导入阵容码…",
      "移动到",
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
    const first = dojo.get('[title="出战一"]');
    await first.trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "编辑阵容",
      "导入翻牌码…",
      "移动到",
      "重命名阵容",
      "下移",
      "移至配置码",
      "移除阵容",
    ]);
    clickMenu("下移");
    await first.trigger("contextmenu");
    clickMenu("移至配置码");
    expect(wrapper.emitted("move")).toEqual([["dojo", "first", 1]]);
    expect(wrapper.emitted("role")).toEqual([["dojo", "first", "config"]]);

    const second = dojo.get('[title="出战二"]');
    await second.trigger("contextmenu");
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "编辑阵容",
      "导入翻牌码…",
      "移动到",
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
    const picker = wrapper.get<HTMLInputElement>("input[type=file]");
    const open = vi.spyOn(picker.element, "click").mockImplementation(() => {});
    await dojo
      .get('[data-group-role="battle"] [data-group-row] button')
      .trigger("dblclick");
    expect(open).not.toHaveBeenCalled();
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

describe("workspace long press", () => {
  let hit: Element | null;
  const hitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");

  beforeEach(() => {
    vi.useFakeTimers();
    hit = null;
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => hit,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    if (hitTest) Object.defineProperty(document, "elementFromPoint", hitTest);
    else Reflect.deleteProperty(document, "elementFromPoint");
  });

  async function hold(source: Element) {
    await vi.advanceTimersByTimeAsync(1);
    pointer(source, "pointerdown");
    await vi.advanceTimersByTimeAsync(400);
    expect(
      Array.from(source.closest("[data-entry-row]")?.classList ?? []),
    ).toContain("is-team-drag-source");
  }

  it("leaves short clicks available and ignores movement before the hold", async () => {
    const wrapper = render("dojo", "config");
    const source = wrapper.get('[title="配置一"]');
    hit = wrapper.get('[data-group-role="battle"] [data-group-row]').element;
    expect(source.attributes("draggable")).toBeUndefined();
    expect(
      source.element.parentElement?.querySelectorAll("button"),
    ).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1);
    pointer(source.element, "pointerdown");
    pointer(source.element, "pointermove", 45, 45);
    await vi.advanceTimersByTimeAsync(500);
    expect(wrapper.find(".is-team-drag-source").exists()).toBe(false);
    pointer(source.element, "pointerup", 45, 45);
    source.element.dispatchEvent(
      new MouseEvent("click", { detail: 1, bubbles: true, cancelable: true }),
    );
    await nextTick();
    expect(wrapper.emitted("activate")).toBeUndefined();
    expect(wrapper.emitted("transfer")).toBeUndefined();

    pointer(source.element, "pointerdown");
    pointer(source.element, "pointerup");
    source.element.dispatchEvent(
      new MouseEvent("click", { detail: 1, bubbles: true, cancelable: true }),
    );
    await nextTick();
    expect(wrapper.emitted("activate")).toEqual([["dojo", "config"]]);
  });

  it("moves a held configuration onto the battle folder", async () => {
    const wrapper = render("dojo", "config");
    const source = wrapper.get('[title="配置一"]');
    const target = wrapper.get('[data-group-role="battle"] [data-group-row]');
    await hold(source.element);
    hit = target.element;
    pointer(target.element, "pointermove", 30, 50);
    await nextTick();
    expect(target.classes()).toContain("is-team-drop");
    pointer(target.element, "pointerup", 30, 50);
    source.element.dispatchEvent(
      new MouseEvent("click", { detail: 1, bubbles: true, cancelable: true }),
    );
    await nextTick();
    expect(target.classes()).not.toContain("is-team-drop");
    expect(wrapper.emitted("transfer")).toStrictEqual([
      [{ fromRoot: "dojo", entryId: "config", toRoot: "dojo", role: "battle" }],
    ]);
    expect(wrapper.emitted("activate")).toBeUndefined();
    expect(wrapper.emitted("import")).toBeUndefined();
  });

  it("moves across roots above or below a managed row and omits the role on a root drop", async () => {
    const wrapper = render("managed", "black");
    const source = wrapper.get('[title="黑镜"]');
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
      await hold(source.element);
      hit = target.element;
      pointer(target.element, "pointermove", 10, clientY);
      await nextTick();
      expect(target.attributes("data-team-drop-side")).toBe(side);
      pointer(target.element, "pointerup", 10, clientY);
    }
    await hold(source.element);
    hit = dojo.get("[data-root-row]").element;
    pointer(hit, "pointermove", 20, 50);
    pointer(hit, "pointerup", 20, 50);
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

  it("rejects invalid destinations and clears state on Escape and pointer cancellation", async () => {
    const wrapper = render("dojo", "second");
    const source = wrapper.get('[title="出战二"]');
    await wrapper.get('[aria-label="展开竖版攻略"]').trigger("click");
    const legacy = wrapper.get('[data-entry-id="arena"]');
    const config = wrapper.get('[data-group-role="config"] [data-group-row]');
    await hold(source.element);
    for (const invalid of [config, legacy, source]) {
      hit = invalid.element;
      pointer(hit, "pointermove", 35, 50);
      await nextTick();
      expect(wrapper.find(".is-team-drop").exists()).toBe(false);
      expect(wrapper.find("[data-team-drop-side]").exists()).toBe(false);
    }
    pointer(source.element, "pointerup", 35, 50);
    expect(wrapper.emitted("transfer")).toBeUndefined();

    const emptyRoot = wrapper.get('[data-root-id="empty"] [data-root-row]');
    await hold(source.element);
    hit = emptyRoot.element;
    pointer(hit, "pointermove", 35, 60);
    await nextTick();
    expect(emptyRoot.classes()).toContain("is-team-drop");
    await source.trigger("keydown", { key: "Escape" });
    expect(emptyRoot.classes()).not.toContain("is-team-drop");
    pointer(hit, "pointerup", 35, 60);

    await hold(source.element);
    pointer(hit, "pointercancel", 35, 60);
    await nextTick();
    expect(wrapper.find(".is-team-drag-source").exists()).toBe(false);
    pointer(hit, "pointerup", 35, 60);
    expect(wrapper.emitted("transfer")).toBeUndefined();
  });

  it("unfolds hovered roots and groups without changing selection", async () => {
    const wrapper = render("managed", "black");
    const source = wrapper.get('[title="黑镜"]');
    const targetRoot = wrapper.get('[data-root-id="dojo"]');
    await hold(source.element);
    hit = targetRoot.get("[data-root-row]").element;
    pointer(hit, "pointermove", 20, 50);
    await vi.advanceTimersByTimeAsync(600);
    const target = targetRoot.get('[data-group-role="battle"]');
    expect(target.find('[data-entry-id="second"]').exists()).toBe(false);
    hit = target.get("[data-group-row]").element;
    pointer(hit, "pointermove", 20, 85);
    await vi.advanceTimersByTimeAsync(600);
    expect(target.find('[data-entry-id="second"]').exists()).toBe(true);
    expect(wrapper.emitted("activate")).toBeUndefined();
  });

  it("scrolls near the edge and clears the drop target when leaving", async () => {
    const wrapper = render("managed", "black");
    await nextTick();
    const frame = wrapper.get("nav");
    const source = wrapper.get('[title="黑镜"]');
    const atPointer = wrapper.get('[data-root-id="empty"] [data-root-row]');
    vi.spyOn(frame.element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 200, 120),
    );
    await hold(source.element);
    hit = atPointer.element;
    pointer(hit, "pointermove", 90, 115);
    vi.advanceTimersToNextFrame();
    await nextTick();
    const scrollTop = frame.element.scrollTop;
    expect(scrollTop).toBeGreaterThan(0);
    expect(atPointer.classes()).toContain("is-team-drop");
    hit = null;
    pointer(window, "pointermove", 201, 115);
    await vi.advanceTimersByTimeAsync(600);
    expect(frame.element.scrollTop).toBe(scrollTop);
    expect(atPointer.classes()).not.toContain("is-team-drop");
    expect(
      wrapper.find('[data-root-id="empty"] .workspace-tree-empty').exists(),
    ).toBe(false);
  });

  it("keeps touch scrolling available and opens the row menu after a stationary hold", async () => {
    const wrapper = render("managed", "black");
    const source = wrapper.get('[title="黑镜"]');
    touch(source.element, "touchstart");
    const scroll = touch(source.element, "touchmove", 10, 35);
    expect(scroll.defaultPrevented).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(wrapper.find(".is-team-drag-source").exists()).toBe(false);
    touch(source.element, "touchend", 10, 35);
    expect(menuButtons()).toHaveLength(0);

    touch(source.element, "touchstart");
    await vi.advanceTimersByTimeAsync(400);
    const nativeMenu = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    source.element.dispatchEvent(nativeMenu);
    expect(nativeMenu.defaultPrevented).toBe(true);
    expect(menuButtons()).toHaveLength(0);
    expect(touch(source.element, "touchend").defaultPrevented).toBe(true);
    await nextTick();
    expect(menuButtons()[0]?.textContent).toBe("编辑阵容");
    clickMenu("编辑阵容");
    expect(wrapper.emitted("edit")).toStrictEqual([["managed", "black"]]);
  });

  it("moves a whole text group by touch within its own role and canvas", async () => {
    const wrapper = render("managed", "black");
    const guide: WorkspaceRoot = {
      id: "guide",
      label: "攻略一",
      dojo: true,
      entries: [
        {
          id: "one",
          title: "阎魔",
          role: "config",
          focusItem: { kind: "build", index: 0 },
        },
        ...Array.from({ length: 4 }, (_, i) => ({
          id: "inner" + i,
          title: "候选" + i,
          role: "config" as const,
          focusItem: { kind: "build" as const, index: i + 1 },
        })),
        {
          id: "two",
          title: "须佐",
          role: "config",
          focusItem: { kind: "build", index: 5 },
        },
        {
          id: "skill",
          title: "晴明",
          role: "config",
          focusItem: { kind: "onmyoji", index: 0 },
        },
        { id: "code", title: "配置码", role: "config", managed: true },
      ],
    };
    await wrapper.setProps({
      roots: [guide, { ...guide, id: "foreign", label: "攻略二" }],
      activeId: "guide",
      selectedEntryId: "one",
    });
    const own = wrapper.get('[data-root-id="guide"]');
    const source = own.get('[title="第 1 组"]');
    const foreign = wrapper.get('[data-root-id="foreign"]');
    await foreign.get('[aria-label="展开攻略二"]').trigger("click");
    await foreign
      .get('[data-group-role="config"] button[aria-expanded]')
      .trigger("click");
    touch(source.element, "touchstart");
    await vi.advanceTimersByTimeAsync(400);
    for (const target of [
      own.get('[title="阴阳师技能"]'),
      foreign.get('[title="第 2 组"]'),
    ]) {
      hit = target.element;
      expect(touch(source.element, "touchmove", 20, 90).defaultPrevented).toBe(
        true,
      );
      await nextTick();
      expect(wrapper.find("[data-team-drop-side]").exists()).toBe(false);
    }
    hit = own.get('[title="第 2 组"]').element;
    vi.spyOn(
      hit.closest("[data-entry-id]")!,
      "getBoundingClientRect",
    ).mockReturnValue(new DOMRect(0, 100, 200, 30));
    touch(source.element, "touchmove", 20, 125);
    await nextTick();
    expect(
      own.get('[data-entry-id="two"]').attributes("data-team-drop-side"),
    ).toBe("after");
    touch(source.element, "touchend", 20, 125);
    expect(wrapper.emitted("transfer")).toStrictEqual([
      [
        {
          fromRoot: "guide",
          entryId: "one",
          buildGroup: true,
          toRoot: "guide",
          role: "config",
          anchorId: "two",
          side: "after",
        },
      ],
    ]);

    await source.trigger("keydown", { key: "ContextMenu" });
    expect(menuButtons().map((button) => button.textContent)).toEqual([
      "编辑阵容",
      "下移",
      "调整成员顺序",
    ]);
    clickMenu("下移");
    expect(wrapper.emitted("transfer")).toHaveLength(2);
    expect(wrapper.emitted("transfer")?.[1]).toEqual(
      wrapper.emitted("transfer")?.[0],
    );
  });

  it("moves text and decoded rows in either direction in both guide sections", async () => {
    const wrapper = render();
    const entries: WorkspaceRoot["entries"] = [
      { id: "battle-code", title: "原码翻牌", role: "battle", managed: true },
      {
        id: "matchup",
        title: "文字翻牌",
        role: "battle",
        focusItem: { kind: "matchup", index: 0 },
      },
      {
        id: "build",
        title: "文字配装",
        role: "config",
        focusItem: { kind: "build", index: 0 },
      },
      {
        id: "config-code",
        title: "原码配置",
        role: "config",
        configSize: 6,
        managed: true,
      },
    ];
    await wrapper.setProps({
      roots: [{ id: "guide", label: "混合攻略", dojo: true, entries }],
      activeId: "guide",
      selectedEntryId: "matchup",
    });
    const configs = wrapper.get('[data-group-role="config"]');
    await configs.get("button[aria-expanded]").trigger("click");
    expect(
      configs.findAll("[data-entry-row]").map((row) => row.text()),
    ).toEqual(["第 1 组1", "原码配置2–7"]);

    const requests = [
      { entryId: "battle-code", anchorId: "matchup", role: "battle" },
      { entryId: "matchup", anchorId: "battle-code", role: "battle" },
      { entryId: "config-code", anchorId: "build", role: "config" },
      {
        entryId: "build",
        anchorId: "config-code",
        role: "config",
        buildGroup: true,
      },
    ];
    for (const { entryId, anchorId } of requests) {
      const source = wrapper.get(`[data-entry-id="${entryId}"] button`);
      const anchor = wrapper.get(`[data-entry-id="${anchorId}"]`);
      vi.spyOn(anchor.element, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 100, 200, 30),
      );
      await hold(source.element);
      hit = anchor.element;
      pointer(hit, "pointermove", 20, 105);
      await nextTick();
      expect(anchor.attributes("data-team-drop-side")).toBe("before");
      pointer(hit, "pointerup", 20, 105);
    }
    expect(wrapper.emitted("transfer")).toEqual(
      requests.map((request) => [
        { ...request, fromRoot: "guide", toRoot: "guide", side: "before" },
      ]),
    );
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
    await wrapper
      .get('[title="黑镜"]')
      .trigger("keydown", { key: "F10", shiftKey: true });
    clickMenu("移动到");
    await nextTick();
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

it("同一攻略分组可编辑文字与阵容码，并继续导入阵容码", async () => {
  const wrapper = render("dojo", "first");
  const row = wrapper.get('[data-entry-id="first"]');
  await row.get('[title="出战一"]').trigger("click");
  expect(wrapper.emitted("activate")?.slice(-1)[0]).toEqual(["dojo", "first"]);
  expect(wrapper.emitted("edit")).toBeUndefined();
  await row.get('[title="出战一"]').trigger("dblclick");
  expect(wrapper.emitted("edit")?.slice(-1)[0]).toEqual(["dojo", "first"]);
  const dojoRoot = wrapper.get('[data-root-id="dojo"]');
  await dojoRoot.get('[title="道馆突破"]').trigger("dblclick");
  expect(wrapper.emitted("edit")?.slice(-1)[0]).toEqual(["dojo"]);
  await wrapper.setProps({
    activeId: "guide",
    selectedEntryId: "b",
    roots: [
      {
        id: "guide",
        label: "混合攻略",
        dojo: true,
        entries: [
          {
            id: "a",
            title: "离封",
            role: "battle",
            focusItem: { kind: "matchup", index: 0 },
          },
          {
            id: "b",
            title: "阎魔",
            role: "config",
            focusItem: { kind: "build", index: 0 },
          },
          {
            id: "code",
            title: "配置码原件",
            role: "config",
            managed: true,
          },
        ],
      },
    ],
  });
  expect(wrapper.findAll("[data-group-row]").map((r) => r.text())).toEqual([
    "翻牌1",
    "配置2",
  ]);
  const root = wrapper.get('[data-root-id="guide"]');
  expect(root.get("[data-root-row] small").text()).toBe("PVP");
  const build = root.get('[data-entry-id="b"]');
  const buildLabel = build.get('[title="第 1 组"]');
  expect(buildLabel.attributes("draggable")).toBeUndefined();
  expect(build.findAll("button")).toHaveLength(1);
  await buildLabel.trigger("contextmenu");
  expect(menuButtons().map((button) => button.textContent)).toEqual([
    "编辑阵容",
    "下移",
  ]);
  clickMenu("编辑阵容");
  expect(wrapper.emitted("edit")?.slice(-1)[0]).toEqual(["guide", "b"]);
  await buildLabel.trigger("keydown", { key: "F2" });
  expect(wrapper.emitted("edit")?.slice(-1)[0]).toEqual(["guide", "b"]);

  const code = root.get('[data-entry-id="code"]');
  expect(code.findAll("button")).toHaveLength(1);
  await code.get('[title="配置码原件"]').trigger("contextmenu");
  expect(menuButtons().map((button) => button.textContent)).toEqual([
    "编辑阵容",
    "导入配置码…",
    "移动到",
    "重命名阵容",
    "上移",
    "移至翻牌码",
    "移除阵容",
  ]);
  clickMenu("编辑阵容");
  expect(wrapper.emitted("edit")?.slice(-1)[0]).toEqual(["guide", "code"]);

  const picker = wrapper.get<HTMLInputElement>("input[type=file]");
  vi.spyOn(picker.element, "click").mockImplementation(() => {});
  await root
    .get('[data-group-role="config"] [data-group-row] button')
    .trigger("dblclick");
  const files = [picture("配置.png")];
  Object.defineProperty(picker.element, "files", { value: files });
  await picker.trigger("change");
  expect(wrapper.emitted("import")).toEqual([["guide", "config", files]]);

  buildLabel.element.dispatchEvent(
    transferEvent("paste", { getData: () => "#TA#sample" }),
  );
  expect(wrapper.emitted("paste-inputs")).toEqual([
    ["guide", "config", ["#TA#sample"]],
  ]);
});

it("所有配置组共用同一层级，跟随成员高亮，打开组时定位首位", async () => {
  const wrapper = render();
  const names = [
    "咲耶",
    "阎魔",
    "ssr蛇",
    "奶切",
    "禅镜",
    "帝释天",
    "鬼吞",
    "石长姬",
    "ur妖刀",
    "sp祸津神",
    "思金神",
    "sp星熊",
    "sp雪女",
    "孔雀",
  ];
  const guide: WorkspaceRoot = {
    id: "draft",
    label: "文字攻略",
    dojo: true,
    entries: [
      ...names.map((title, index) => ({
        id: "b" + index,
        title,
        role: "config" as const,
        focusItem: { kind: "build" as const, index },
      })),
      ...["神乐", "源赖光", "道长"].map((title, index) => ({
        id: "s" + index,
        title,
        role: "config" as const,
        focusItem: { kind: "onmyoji" as const, index },
      })),
    ],
  };
  await wrapper.setProps({ activeId: "draft", roots: [guide] });
  const branch = wrapper.get('[data-group-role="config"]');
  expect(branch.get("[data-group-row]").text()).toBe("配置4");
  await branch.get("[data-group-row] button").trigger("click");
  const rows = () => branch.findAll("[data-entry-row]");
  expect(rows().map((row) => row.text())).toEqual([
    "第 1 组1–5",
    "第 2 组6–10",
    "第 3 组11–14",
    "阴阳师技能3 位",
  ]);
  expect(branch.find("[data-entry-row] [aria-expanded]").exists()).toBe(false);
  expect(branch.text()).not.toContain("鬼吞");
  await branch.get('[title="第 2 组"]').trigger("click");
  expect(wrapper.emitted("activate")?.slice(-1)[0]).toEqual(["draft", "b5"]);
  expect(rows()).toHaveLength(4);
  await branch.get('[title="第 2 组"]').trigger("dblclick");
  expect(wrapper.emitted("edit")).toEqual([["draft", "b5"]]);
  await wrapper.setProps({ selectedEntryId: "b6" });
  expect(branch.get(".is-selected").text()).toBe("第 2 组6–10");
  await branch.get('[title="第 2 组"]').trigger("contextmenu");
  clickMenu("调整成员顺序");
  await nextTick();
  clickMenu("鬼吞");
  await nextTick();
  clickMenu("上移");
  expect(wrapper.emitted("transfer")?.[0][0]).toEqual({
    fromRoot: "draft",
    toRoot: "draft",
    role: "config",
    entryId: "b6",
    anchorId: "b5",
    side: "before",
  });
  const entries = guide.entries.slice();
  const [moved] = entries.splice(6, 1);
  entries.splice(0, 0, moved);
  await wrapper.setProps({
    roots: [
      {
        ...guide,
        entries: entries.map((e, index) =>
          index < 14 ? { ...e, focusItem: { kind: "build", index } } : e,
        ),
      },
    ],
  });
  expect(branch.get(".is-selected").text()).toBe("第 1 组1–5");
  expect(rows()).toHaveLength(4);
});

it("混合攻略的导入组和文字组共用条目节点，六人配置后连续编号", async () => {
  const wrapper = render();
  const root: WorkspaceRoot = {
    id: "mixed",
    label: "攻略",
    dojo: true,
    entries: [
      {
        id: "code",
        title: "导入配置",
        managed: true,
        role: "config",
        configSize: 6,
      },
      ...Array.from({ length: 5 }, (_, i) => ({
        id: "b" + i,
        title: "式神" + i,
        role: "config" as const,
        focusItem: { kind: "build" as const, index: i },
      })),
    ],
  };
  await wrapper.setProps({
    activeId: root.id,
    roots: [root],
    selectedEntryId: "b3",
  });
  const group = wrapper.get('[data-group-role="config"]');
  const rows = group.findAll("[data-entry-row]");
  expect(rows.map((row) => row.text())).toEqual(["导入配置1–6", "第 1 组7–11"]);
  expect(rows[0].element.parentElement).toBe(rows[1].element.parentElement);
  for (const row of rows) {
    expect(row.findAll("button")).toHaveLength(1);
    expect(row.get("button").attributes("aria-expanded")).toBeUndefined();
    await row.get("button").trigger("dblclick");
  }
  expect(wrapper.emitted("edit")).toEqual([
    ["mixed", "code"],
    ["mixed", "b0"],
  ]);
});
