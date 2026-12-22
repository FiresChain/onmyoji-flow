import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import DynamicGroupPanel from "@/components/flow/panels/DynamicGroupPanel.vue";

const setProperties = vi.fn();

vi.mock("@/ts/useLogicFlow", () => ({
  getLogicFlowInstance: () => ({ setProperties }),
  useLogicFlowScope: () => Symbol("test-logicflow-scope"),
}));

const group = (kind: "team" | "shikigami") =>
  mount(DynamicGroupPanel, {
    props: {
      node: {
        id: "group-1",
        properties: {
          groupMeta: {
            version: 1,
            groupKind: kind,
            groupName: "冲榜队",
            ruleEnabled: true,
            teamCode: {
              enabled: true,
              shortCode: "SHORT",
              longCode: "LONG",
              preferred: "short",
              label: "复制冲榜队",
            },
          },
        },
      },
    },
    global: {
      stubs: {
        ElSelect: true,
        ElOption: true,
        ElSwitch: {
          props: ["modelValue"],
          template:
            '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked); $emit(\'change\')" />',
        },
        ElRadioGroup: true,
        ElRadioButton: true,
        ElInput: true,
      },
    },
  });

describe("DynamicGroupPanel team code settings", () => {
  it("disables copying without losing the current codes or preferred format", async () => {
    setProperties.mockClear();
    const wrapper = group("team");
    await wrapper.get('[aria-label="启用复制"]').setValue(false);

    expect(setProperties).toHaveBeenCalledWith(
      "group-1",
      expect.objectContaining({
        groupMeta: expect.objectContaining({
          groupKind: "team",
          groupName: "冲榜队",
          teamCode: {
            enabled: false,
            shortCode: "SHORT",
            longCode: "LONG",
            preferred: "short",
            label: "复制冲榜队",
          },
        }),
      }),
    );
  });

  it("removes stale codes when editing a shikigami group", async () => {
    setProperties.mockClear();
    const wrapper = group("shikigami");
    expect(wrapper.find('[aria-label="启用复制"]').exists()).toBe(false);
    await wrapper.get('[aria-label="启用规则检查"]').setValue(false);

    const groupMeta = setProperties.mock.calls[0][1].groupMeta;
    expect(groupMeta).toMatchObject({
      groupKind: "shikigami",
      ruleEnabled: false,
    });
    expect(groupMeta.teamCode).toBeUndefined();
  });
});
