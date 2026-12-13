import type { GraphNode } from "@/ts/schema";
import type { DisplayBinding, TemplateBinding } from "@/types/teamTemplate";
import { templateFields, type TemplateField } from "@/utils/templateFields";

export const TEAM_FIELD_SLOTS = [null, 0, 1, 2, 3, 4, 5, 6] as const;

export const teamFieldGroupLabel = (slot: number | null) =>
  slot === null ? "整队" : slot === 0 ? "阴阳师" : `式神 ${slot}`;

type FieldNode = Pick<GraphNode, "id" | "type" | "properties">;

export function canEditTeamField(node: FieldNode) {
  return ["textNode", "imageNode", "assetSelector"].includes(node.type);
}

export function isAssetNameLabel(node: FieldNode) {
  return (
    node.type === "textNode" &&
    (!!node.properties.meta?.assetNameOwnerId ||
      node.properties.templateBinding?.kind === "assetName")
  );
}

export function supportsTeamField(node: FieldNode, field: TemplateField) {
  return (
    node.type === field.type &&
    (!field.library || node.properties.assetLibrary === field.library) &&
    !isAssetNameLabel(node)
  );
}

export function sameResourceBinding(
  left?: TemplateBinding,
  right?: TemplateBinding,
) {
  return (
    left?.kind === "asset" &&
    right?.kind === "asset" &&
    left.slot === right.slot &&
    left.role === right.role &&
    left.index === right.index
  );
}

export function matchesTeamField(
  binding: TemplateBinding | undefined,
  field: TemplateField,
) {
  const target = field.binding;
  if (target.kind === "asset") return sameResourceBinding(binding, target);
  if (target.kind === "teamQr") return binding?.kind === "teamQr";
  if (target.kind === "text") {
    if (binding?.kind === "text") return binding.field === target.field;
    return (
      binding?.kind === "guide" &&
      !binding.decoration &&
      binding.slot == null &&
      binding.field === (target.field === "teamName" ? "title" : "note")
    );
  }
  if (target.kind !== "display") return false;
  if (binding?.kind === "display" || binding?.kind === "memberText")
    return binding.field === target.field && binding.slot === target.slot;
  return (
    binding?.kind === "guide" &&
    !binding.decoration &&
    binding.slot == null &&
    target.slot == null &&
    (target.field === "speedChain"
      ? binding.field === "speed"
      : target.field === "summary" && binding.field === "summary")
  );
}

export function teamFieldForBinding(binding?: TemplateBinding) {
  const slot = binding && "slot" in binding ? (binding.slot ?? null) : null;
  const field = templateFields(slot).find((item) =>
    matchesTeamField(binding, item),
  );
  return field && { field, slot };
}

const limitFieldText = (value: string, limit: number) =>
  Array.from(value.replace(/\r\n?/g, "\n").replace(/(?!\n)\p{Cc}/gu, ""))
    .slice(0, limit)
    .join("");

export const sanitizeFieldAffix = (value: string) => limitFieldText(value, 24);

export const sanitizeEmptyText = (value: string) => limitFieldText(value, 120);

export function withDisplayOptions(
  binding: DisplayBinding,
  patch: Partial<
    Pick<DisplayBinding, "format" | "prefix" | "suffix" | "emptyText">
  >,
): DisplayBinding {
  const { field, slot } = binding;
  const options = { ...binding, ...patch };
  const { format } = options;
  const prefix = sanitizeFieldAffix(options.prefix || "");
  const suffix = sanitizeFieldAffix(options.suffix || "");
  const emptyText = sanitizeEmptyText(options.emptyText || "");
  return {
    kind: "display",
    field,
    ...(slot == null ? {} : { slot }),
    ...(format ? { format } : {}),
    ...(prefix ? { prefix } : {}),
    ...(suffix ? { suffix } : {}),
    ...(emptyText.trim() ? { emptyText } : {}),
  };
}
