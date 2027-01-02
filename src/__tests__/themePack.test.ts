import { mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";

it("扩展包失效时保留内置主题，重试后新增主题可显示、恢复并生成卡片", async () => {
  vi.resetModules();
  const runtime = await import("@/configs/themePack");
  const root = "https://onmyoji-assets.fireschain.org/flow/themes/";
  const body = {
    schemaVersion: 1,
    themes: [
      {
        id: "builtin-extra-2027-lake",
        name: "水色",
        base: "builtin-moon",
        path: "2027/lake",
        cover: "cover.webp",
        thumbnail: "thumb.webp",
        colors: { "#f3d395": "#123456" },
      },
      {
        id: "pvp-extra-2028-lake",
        name: "水色斗技",
        base: "pvp-si-huo-shi",
        path: "2028/lake",
        cover: "cover.webp",
        thumbnail: "thumb.webp",
      },
    ],
  };
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ...body, themes: [...body.themes, body.themes[0]] }),
    })
    .mockResolvedValue({ ok: true, json: async () => body });
  vi.stubGlobal("fetch", fetchMock);
  try {
    await runtime.loadThemePack();
    expect(runtime.regularExtras).toHaveLength(0);
    expect((await import("@/configs/pvpThemes")).pvpThemes).toHaveLength(7);
    expect(runtime.isThemePackLoaded()).toBe(false);
    await Promise.all([runtime.loadThemePack(), runtime.loadThemePack()]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(root + "catalog.json");
    const { default: Gallery } =
      await import("@/components/flow/ThemeGallery.vue");
    const { restoreDojo, emptyDojo, emptyRegular } =
      await import("@/utils/dojoProject");
    const { linkedTeamTheme } = await import("@/utils/linkedTeamArt");
    // Keep the native image fallback covered for hosts without lazy observation.
    vi.stubGlobal("IntersectionObserver", undefined);
    const BrowserImage = Image;
    for (const pvp of [false, true]) {
      const theme = pvp ? "pvp-extra-2028-lake" : "builtin-extra-2027-lake";
      const gallery = mount(Gallery, { props: { pvp, selected: theme } });
      const item = gallery.get('[aria-pressed="true"]');
      expect(item.text()).toBe(pvp ? "水色斗技" : "水色");
      const path = root + (pvp ? "2028" : "2027") + "/lake/";
      expect(item.get("img").attributes("src")).toBe(path + "thumb.webp");
      expect(linkedTeamTheme(theme).art).toBe(path + "cover.webp");
      const original = new BrowserImage();
      vi.stubGlobal(
        "Image",
        class {
          constructor() {
            return original;
          }
        },
      );
      expect(item.attributes("aria-busy")).toBe("true");
      await item.get("img").trigger("load");
      expect(item.attributes("aria-busy")).toBeUndefined();
      expect(original.getAttribute("src")).toBeNull();
      await item.trigger("click");
      expect(original.src).toBe(path + "cover.webp");
      expect(item.attributes("aria-busy")).toBe("true");
      expect(gallery.emitted("select")).toEqual([[theme]]);
      original.dispatchEvent(new Event("load"));
      await gallery.vm.$nextTick();
      expect(item.attributes("aria-busy")).toBeUndefined();
      vi.stubGlobal("Image", BrowserImage);
      expect(
        restoreDojo({
          ...(pvp ? emptyDojo() : emptyRegular()),
          theme,
          layout: pvp ? "dojo" : "portrait",
        })?.theme,
      ).toBe(theme);
      gallery.unmount();
    }
    const { createBuiltinTeamTemplates } =
      await import("@/configs/teamTemplates");
    const { instantiateTeamTemplate } = await import("@/utils/teamTemplate");
    for (const slots of [6, 7] as const) {
      const template = createBuiltinTeamTemplates(slots).find(
        (t) => t.id === "builtin-extra-2027-lake",
      )!;
      const { graph } = instantiateTeamTemplate(template, {
        teamName: "水色阵容",
        teamDescription: "",
        teamCode: "",
        members: Array.from({ length: slots }, () => ({
          occupied: false,
          main: null,
          skill: [],
          yuhun: [],
        })),
      });
      expect(
        graph.nodes.some(
          (n) => n.properties.image?.url === root + "2027/lake/cover.webp",
        ),
      ).toBe(true);
      expect(JSON.stringify(graph)).toContain("#123456");
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it("活动名单控制常规与斗技的角标和顺序，快捷区与完整列表一致", async () => {
  vi.resetModules();
  const water = "builtin-extra-2027-bamboo";
  const body = {
    schemaVersion: 1,
    themes: [
      {
        id: water,
        name: "水麒麟",
        base: "regular-guide",
        path: "2027/bamboo",
        cover: "cover.png",
      },
    ],
    gallery: {
      regular: {
        events: ["builtin-pulse", "builtin-ink"],
        afterEvents: [water, "builtin-ink"],
      },
      pvp: { events: [], afterEvents: ["pvp-chan-tun-feng"] },
    },
  };
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => body }));
  try {
    const runtime = await import("@/configs/themePack");
    await runtime.loadThemePack();
    const { default: Gallery, isQuickTheme } =
      await import("@/components/flow/ThemeGallery.vue");
    expect(isQuickTheme(water, false)).toBe(true);
    expect(isQuickTheme("builtin-white", false)).toBe(false);
    for (const compact of [false, true]) {
      const wrapper = mount(Gallery, { props: { compact, selected: water } });
      const buttons = wrapper.findAll("button");
      expect(buttons).toHaveLength(compact ? 6 : 8);
      expect(buttons.slice(0, 4).map((b) => b.text())).toEqual([
        "星轨阵列",
        "云岫墨卷",
        "水麒麟",
        "倚梦飞行",
      ]);
      expect(
        wrapper.findAll('[aria-description="活动主题"]').map((b) => b.text()),
      ).toEqual(["星轨阵列", "云岫墨卷"]);
      expect(wrapper.findAll('[data-badge="活动"]')).toHaveLength(2);
      await wrapper.setProps({ pvp: true, selected: "pvp-si-huo-shi" });
      expect(wrapper.get("button").text()).toBe("禅吞凤");
      expect(wrapper.find("[data-badge]").exists()).toBe(false);
      expect(wrapper.get('[aria-pressed="true"]').text()).toBe("思祸");
      wrapper.unmount();
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it("北京周日跨周一，快捷区自动换日，完整列表保留原选项，活动优先", async () => {
  vi.resetModules();
  const runtime = await import("@/configs/themePack");
  const { default: Gallery, isQuickTheme } =
    await import("@/components/flow/ThemeGallery.vue");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-27T15:59:59.900Z"));
  const body = {
    schemaVersion: 1,
    themes: [],
    gallery: {
      regular: {
        events: ["builtin-dream-flight"],
        afterEvents: ["builtin-pulse", "builtin-ink", "builtin-white"],
        weekly: {
          7: ["builtin-pulse"],
          1: ["builtin-ink", "builtin-dream-flight", "builtin-white"],
          2: ["builtin-dream-flight"],
        },
      },
      pvp: { events: [], afterEvents: [] },
    },
  };
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => body }));
  try {
    await runtime.loadThemePack();
    const props = { selected: "builtin-pulse" };
    const quick = mount(Gallery, { props: { ...props, compact: true } });
    const full = mount(Gallery, { props });
    try {
      const today = () =>
        quick.findAll('[aria-description="今日主题"]').map((b) => b.text());
      const labels = () => quick.findAll("button").map((b) => b.text());
      expect(today()).toEqual(["星轨阵列"]);
      expect(isQuickTheme("builtin-ink", false)).toBe(false);
      expect(labels()).not.toContain("云岫墨卷");
      await vi.advanceTimersByTimeAsync(100);
      expect(labels().slice(0, 3)).toEqual([
        "倚梦飞行",
        "云岫墨卷",
        "疾风速查",
      ]);
      expect(today()).toEqual(["云岫墨卷", "疾风速查"]);
      expect(quick.findAll('[data-badge="活动"]')).toHaveLength(1);
      expect(isQuickTheme("builtin-pulse", false)).toBe(false);
      expect(full.get('[aria-pressed="true"]').text()).toBe("星轨阵列");
      expect(full.findAll("button")).toHaveLength(7);
      expect(quick.emitted("select")).toBeUndefined();
      await vi.advanceTimersByTimeAsync(86400000);
      expect(today()).toEqual([]);
      expect(labels().filter((n) => n === "倚梦飞行")).toHaveLength(1);
      expect(labels()).not.toContain("疾风速查");
      vi.setSystemTime(new Date("2027-01-03T02:00:00Z"));
      document.dispatchEvent(new Event("visibilitychange"));
      await quick.vm.$nextTick();
      expect(today()).toEqual(["星轨阵列"]);
    } finally {
      quick.unmount();
      full.unmount();
    }
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
