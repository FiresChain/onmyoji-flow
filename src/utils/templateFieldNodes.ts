import type LogicFlow from "@logicflow/core";
import type { NodeProperties } from "@/ts/schema";
import type { TemplateBinding } from "@/types/teamTemplate";
import {
  matchesTeamField,
  sameResourceBinding,
  teamFieldForBinding,
  teamFieldGroupLabel,
} from "./templateFieldAuthoring";
import { templateFields, type TemplateField } from "./templateFields";

type Point = { x: number; y: number };
type Size = { width: number; height: number };
type Box = { left: number; right: number; top: number; bottom: number };
type FieldNode = {
  type: TemplateField["type"];
  properties: NodeProperties & Size & { templateBinding: TemplateBinding };
};
type PositionedField = Point & FieldNode;

const textSizes: Record<string, Size> = {
  teamName: { width: 320, height: 60 },
  teamDescription: { width: 390, height: 120 },
  speedChain: { width: 390, height: 94 },
  summary: { width: 390, height: 176 },
  name: { width: 168, height: 44 },
  sets: { width: 208, height: 72 },
  mainStats: { width: 168, height: 64 },
  ranges: { width: 230, height: 100 },
  skills: { width: 230, height: 68 },
};

export function templateAssetPlaceholder(binding?: TemplateBinding) {
  if (binding?.kind !== "asset") return "";
  const entry = teamFieldForBinding(binding);
  if (!entry) return "";
  if (binding.role === "main") return teamFieldGroupLabel(entry.slot);
  return entry.field.label.replace("图标 ", " ");
}

export function createTemplateFieldNode(
  field: TemplateField,
  slot: number | null,
  size?: Size,
): FieldNode {
  const isAsset = field.type === "assetSelector";
  const isImage = field.type === "imageNode";
  const iconSize = field.id === "main" ? 84 : 48;
  const dimensions =
    size ??
    (isAsset
      ? { width: iconSize, height: iconSize }
      : isImage
        ? { width: 220, height: 220 }
        : (textSizes[field.id] ?? {
            width: Math.max(132, Math.min(280, field.sample.length * 18 + 28)),
            height: 44,
          }));
  const { width, height } = dimensions;
  const properties: FieldNode["properties"] = {
    templateBinding: { ...field.binding },
    width,
    height,
    meta: {
      visible: true,
      name: `${teamFieldGroupLabel(slot)} · ${field.label}`,
    },
    style: {
      width,
      height,
      fill: isAsset || isImage ? "#eef2f7" : "transparent",
      stroke: isAsset || isImage ? "#d5deeb" : "",
      strokeWidth: 1,
      radius: isAsset ? width : 4,
      shadow: { color: "transparent" },
    },
  };
  if (isAsset) {
    properties.assetLibrary = field.library;
    properties.selectedAsset = null;
    properties.assetName = { visible: false };
    properties.style.textStyle = { fontSize: width < 40 ? 10 : 13 };
  } else if (isImage) {
    properties.image = { url: "", fit: "contain" };
  } else {
    properties.text = { content: field.sample, rich: false };
    properties.style.textStyle = {
      color: "#26384e",
      align: size ? "center" : "left",
      verticalAlign: "middle",
      fontSize: field.id === "teamName" ? 24 : field.id === "name" ? 17 : 16,
      lineHeight: 1.3,
      fontWeight: field.id === "name" || field.id === "teamName" ? 600 : 400,
    };
  }
  return { type: field.type, properties };
}

export function memberCombination(slot: number): PositionedField[] {
  if (!Number.isInteger(slot) || slot < 1 || slot > 6) return [];
  const positions = [
    { id: "main", x: 0, y: -100, width: 64, height: 64 },
    { id: "name", x: 0, y: -40, width: 156, height: 40 },
    { id: "yuhun-0", x: -20, y: 10, width: 34, height: 34 },
    { id: "yuhun-1", x: 20, y: 10, width: 34, height: 34 },
    { id: "sets", x: 0, y: 65, width: 168, height: 64 },
    { id: "mainStats", x: 0, y: 137, width: 168, height: 64 },
  ];
  const fields = templateFields(slot);
  return positions.flatMap(({ id, x, y, width, height }) => {
    const field = fields.find((entry) => entry.id === id);
    return field
      ? [{ x, y, ...createTemplateFieldNode(field, slot, { width, height }) }]
      : [];
  });
}

export function findPlacedAsset(lf: LogicFlow, wanted: TemplateBinding) {
  if (wanted.kind !== "asset") return;
  return lf.graphModel.nodes.find((node) =>
    sameResourceBinding(node.properties?.templateBinding, wanted),
  );
}

export function placedTemplateFieldIds(lf: LogicFlow, fields: TemplateField[]) {
  const ids: Record<string, string[]> = {};
  for (const node of lf.graphModel.nodes) {
    const binding: TemplateBinding | undefined =
      node.properties?.templateBinding;
    if (!binding) continue;
    const field = fields.find(
      (candidate) =>
        candidate.type === node.type && matchesTeamField(binding, candidate),
    );
    if (field) (ids[field.id] ??= []).push(node.id);
  }
  return ids;
}

const gap = 14;

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export function addTemplateFieldNodes(
  lf: LogicFlow,
  fields: PositionedField[],
  dropPoint?: Point,
) {
  const container: HTMLElement = lf.container;
  const bounds = container.getBoundingClientRect();
  if (!bounds.width || !bounds.height || !fields.length) return [];
  const canvasPoint = (x: number, y: number): Point =>
    lf.getPointByClient(x, y).canvasOverlayPosition;
  const local: Box = {
    left: Math.min(...fields.map((n) => n.x - n.properties.width / 2)),
    right: Math.max(...fields.map((n) => n.x + n.properties.width / 2)),
    top: Math.min(...fields.map((n) => n.y - n.properties.height / 2)),
    bottom: Math.max(...fields.map((n) => n.y + n.properties.height / 2)),
  };
  const localCenter = {
    x: (local.left + local.right) / 2,
    y: (local.top + local.bottom) / 2,
  };
  const place = (point: Point) =>
    fields.map((field) =>
      lf.addNode({ ...field, x: field.x + point.x, y: field.y + point.y }),
    );
  if (dropPoint) {
    const { x, y } = dropPoint;
    if (
      x < bounds.left ||
      x >= bounds.right ||
      y < bounds.top ||
      y >= bounds.bottom
    )
      return [];
    const anchor = canvasPoint(x, y);
    return place({ x: anchor.x - localCenter.x, y: anchor.y - localCenter.y });
  }
  const fromScreen = (rect: DOMRect, inset = 0): Box => {
    const start = canvasPoint(rect.left + inset, rect.top + inset);
    const end = canvasPoint(rect.right - inset, rect.bottom - inset);
    return { left: start.x, right: end.x, top: start.y, bottom: end.y };
  };
  const viewport = fromScreen(bounds, gap);
  const controls = container
    .closest(".flow-container")
    ?.querySelectorAll(".flow-controls, .problems-dock");
  const toolBoxes = Array.from(controls ?? [], (control) =>
    control.getBoundingClientRect(),
  ).flatMap((rect) => (rect.width && rect.height ? [fromScreen(rect)] : []));
  const nodes = lf.graphModel.nodes
    .filter(
      (node) =>
        node.type !== "dynamic-group" &&
        node.properties?.meta?.visible !== false &&
        node.properties?.templateBinding &&
        node.properties.templateBinding.kind !== "fixed",
    )
    .map((node): Box => {
      const bounds = node.getBounds();
      return {
        left: bounds.minX - gap,
        right: bounds.maxX + gap,
        top: bounds.minY - gap,
        bottom: bounds.maxY + gap,
      };
    });
  const obstacles = [...toolBoxes, ...nodes].filter((box) =>
    overlaps(box, viewport),
  );
  const center = {
    x: (viewport.left + viewport.right) / 2 - localCenter.x,
    y: (viewport.top + viewport.bottom) / 2 - localCenter.y,
  };
  const left = viewport.left - local.left;
  const right = viewport.right - local.right;
  const top = viewport.top - local.top;
  const bottom = viewport.bottom - local.bottom;
  const nearby = (values: number[], min: number, max: number, from: number) => {
    if (min > max) return [from];
    return [...new Set(values)]
      .filter((value) => value >= min && value <= max)
      .sort((a, b) => Math.abs(a - from) - Math.abs(b - from))
      .slice(0, 24);
  };
  const xs = nearby(
    [
      center.x,
      left,
      right,
      ...obstacles.flatMap((box) => [
        box.left - local.right,
        box.right - local.left,
      ]),
    ],
    left,
    right,
    center.x,
  );
  const ys = nearby(
    [
      center.y,
      top,
      bottom,
      ...obstacles.flatMap((box) => [
        box.top - local.bottom,
        box.bottom - local.top,
      ]),
    ],
    top,
    bottom,
    center.y,
  );
  const fit = ys
    .flatMap((y) => xs.map((x) => ({ x, y })))
    .sort(
      (a, b) =>
        Math.hypot(a.x - center.x, a.y - center.y) -
        Math.hypot(b.x - center.x, b.y - center.y),
    )
    .find(({ x, y }) => {
      const rect = {
        left: x + local.left,
        right: x + local.right,
        top: y + local.top,
        bottom: y + local.bottom,
      };
      return !obstacles.some((box) => overlaps(rect, box));
    });
  const point = fit ?? {
    x: center.x,
    y:
      Math.max(viewport.bottom, ...nodes.map((node) => node.bottom)) +
      gap -
      local.top,
  };
  const added = place(point);
  if (!fit)
    lf.focusOn({
      x: point.x + localCenter.x,
      y: point.y + localCenter.y,
    });
  return added;
}
