import { normalizeNodeStyle } from "@/ts/nodeStyle";
import type { GraphNode } from "@/ts/schema";
import type {
  GuideField,
  TeamTemplate,
  TemplateBinding,
} from "@/types/teamTemplate";

export function bindingTemplate(
  bindings: TemplateBinding[],
  presentation?: TeamTemplate["presentation"],
): TeamTemplate {
  const nodes = bindings.map((binding, index): GraphNode => {
    const type =
      binding.kind === "asset"
        ? "assetSelector"
        : binding.kind === "teamQr"
          ? "imageNode"
          : "textNode";
    const node: GraphNode = {
      id: "binding-" + index,
      type,
      x: 220,
      y: 100 + index * 120,
      properties: {
        meta: { visible: true },
        style: normalizeNodeStyle({ width: 400, height: 100 }),
        templateBinding: binding,
      },
    };
    if (binding.kind === "asset") {
      node.properties.assetLibrary =
        binding.role === "yuhun"
          ? "yuhun"
          : binding.role === "skill"
            ? "onmyojiSkill"
            : binding.slot
              ? "shikigami"
              : "onmyoji";
    }
    if (binding.kind === "text")
      node.properties.text = { content: "<p>示例</p>", rich: true };
    return node;
  });
  return {
    kind: "onmyoji-flow-team-template",
    version: 1,
    id: "binding-fixture",
    name: "字段绑定测试",
    graph: { nodes, edges: [] },
    repeatRules: [],
    presentation,
  };
}

export function guideProjectionTemplate(
  slots: number,
  variant?: "qiling",
  additional: TemplateBinding[] = [],
  presentation?: TeamTemplate["presentation"],
) {
  const guide = (field: GuideField, slot?: number): TemplateBinding => ({
    kind: "guide",
    field,
    ...(variant && { variant }),
    ...(slot !== undefined && { slot }),
  });
  return bindingTemplate(
    [
      guide("title"),
      guide("speed"),
      guide("note"),
      { kind: "teamQr" },
      ...(variant
        ? [guide("section")]
        : [guide("config"), guide("limits"), guide("operation")]),
      ...Array.from({ length: slots }, (_, slot): TemplateBinding[] => [
        { kind: "asset", role: "main", index: 0, slot },
        guide("build", slot),
        ...(variant
          ? [
              guide("action", slot),
              guide("config", slot),
              guide("limits", slot),
            ]
          : [guide("skill", slot), guide("action", slot)]),
      ]).flat(),
      ...additional,
    ],
    presentation,
  );
}
