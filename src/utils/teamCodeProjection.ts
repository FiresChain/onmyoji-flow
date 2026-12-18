import { getAssetDataSource } from "@/configs/assetCatalog";
import type { AssetLibraryId } from "@/types/assets";
import type { TeamTemplateData } from "@/types/teamTemplate";
import type { GraphNode, RootDocument } from "@/ts/schema";
import { effectLabel } from "@/utils/formationDictionary";
import {
  formatShikigamiConstraints,
  type DecodedTarget,
} from "@/utils/teamCodeConstraints";

type SelectedAsset = NonNullable<GraphNode["properties"]["selectedAsset"]>;
type CatalogAsset = {
  id: string;
  name: string;
  avatar: string;
  [key: string]: any;
};
type DecodedMember = {
  index: number;
  kind: "onmyoji" | "shikigami";
  occupied: boolean;
  id: number | null;
  skills: { id: number; level: number }[];
  yuhunSetGroups: number[][];
  twoPieceEffectIds: number[];
};
type DecodedResponse = {
  slotCount: number;
  teamName: string | null;
  entities?: {
    index: number;
    kind: "onmyoji" | "shikigami";
    occupied: boolean;
    shikigamiId: number | null;
    yuhunConfigEnabled: boolean | null;
  }[];
  editableTargets?: DecodedTarget[];
  formation: {
    version: number;
    teamDescription: string;
    members: DecodedMember[];
  };
};

const SHIKIGAMI_SCOPE = ["shikigami-yuhun", "shikigami-shikigami"];
const TEAM_SCOPE = ["team-shikigami", "team-yuhun", "team-shikigami-yuhun"];
const id = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;
const validId = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0;

const catalogMap = (library: AssetLibraryId) =>
  new Map<string, CatalogAsset>(
    getAssetDataSource(library, "zh").map((item) => [
      item.id,
      item as CatalogAsset,
    ]),
  );

const catalogAsset = (
  library: AssetLibraryId,
  assetId: string,
  catalog: Map<string, CatalogAsset>,
  fallbackName: string,
): SelectedAsset => {
  const matched = catalog.get(assetId);
  return {
    ...matched,
    id: assetId,
    assetId: `${library}:${assetId}`,
    library,
    name: matched?.name || fallbackName,
    avatar: matched?.avatar || "",
    source: "team-code",
  };
};

const makeMainAsset = (
  member: Pick<DecodedMember, "id">,
  library: "onmyoji" | "shikigami",
  catalog: Map<string, CatalogAsset>,
) =>
  catalogAsset(
    library,
    String(member.id),
    catalog,
    `${library === "onmyoji" ? "阴阳师" : "式神"}#${member.id}`,
  );

const yuhunSetIds = (group: unknown) =>
  Array.isArray(group)
    ? [...new Set(group)]
        .filter(validId)
        .map((value) =>
          value < 1000 ? `300${String(value).padStart(3, "0")}` : String(value),
        )
    : [];

const knownName = (catalog: Map<string, CatalogAsset>, id: string) => {
  const name = catalog.get(id)?.name.trim();
  return name && name !== id ? name : undefined;
};

const onmyojiSkills = (
  member: Pick<DecodedMember, "id" | "skills">,
  catalog: Map<string, CatalogAsset>,
): SelectedAsset[] => {
  const seen = new Set<string>();
  return (Array.isArray(member.skills) ? member.skills : []).flatMap(
    (skill) => {
      if (!validId(skill?.id)) return [];
      const skillId =
        skill.id < 100 ? Number(member.id) * 100 + skill.id : skill.id;
      const key = `${member.id}:${skillId}`;
      if (seen.has(key)) return [];
      seen.add(key);
      const asset = catalogAsset(
        "onmyojiSkill",
        key,
        catalog,
        `技能#${skillId}`,
      );
      const level =
        Number.isSafeInteger(skill.level) && skill.level > 0 ? skill.level : 0;
      return [
        {
          ...asset,
          onmyojiId: String(member.id),
          skillId: String(skillId),
          name: level ? `${asset.name} Lv${level}` : asset.name,
        },
      ];
    },
  );
};

const onmyojiSkillFields = (
  skills: SelectedAsset[],
  catalog: Map<string, CatalogAsset>,
) => {
  const names = skills.flatMap((skill) =>
    knownName(catalog, skill.id) && skill.name ? [skill.name] : [],
  );
  return names.length ? { fields: { skills: names.join("\n") } } : {};
};

export function createTeamCodePortraitResolver() {
  const catalogs = {
    onmyoji: catalogMap("onmyoji"),
    shikigami: catalogMap("shikigami"),
  };
  const skillCatalog = catalogMap("onmyojiSkill");
  return (
    id: number,
    kind: "onmyoji" | "shikigami",
    skills: DecodedMember["skills"] = [],
  ): TeamTemplateData["members"][number] => {
    const skill =
      kind === "onmyoji" ? onmyojiSkills({ id, skills }, skillCatalog) : [];
    return {
      occupied: true,
      main: makeMainAsset({ id }, kind, catalogs[kind]),
      skill,
      yuhun: [],
      ...onmyojiSkillFields(skill, skillCatalog),
    };
  };
}

const shikigamiYuhun = (
  member: DecodedMember,
  catalog: Map<string, CatalogAsset>,
): SelectedAsset[] => {
  const groups = Array.isArray(member.yuhunSetGroups)
    ? member.yuhunSetGroups
    : [];
  const assets = groups.flatMap((group, index) => {
    const ids = yuhunSetIds(group);
    if (!ids.length) return [];
    const choices = ids.map((setId) =>
      catalogAsset("yuhun", setId, catalog, `御魂#${setId}`),
    );
    if (choices.length === 1) return choices;
    const groupId = `team-code-set-group-${index}-${ids.join("-")}`;
    const alternatives = choices.map((choice) => choice.name || "");
    return [
      {
        id: groupId,
        assetId: `yuhun:${groupId}`,
        library: "yuhun" as const,
        name: `任选套装（${alternatives.join(" / ")}）`,
        shortName: "任选套装",
        type: "team-code-set-group",
        alternatives,
        avatar: "",
        source: "team-code",
      },
    ];
  });
  if (!assets.length)
    assets.push(catalogAsset("yuhun", "300000", catalog, "散件"));
  const effects = Array.isArray(member.twoPieceEffectIds)
    ? member.twoPieceEffectIds
    : [];
  for (const effectId of new Set(effects)) {
    const name = effectLabel(effectId);
    if (!name) continue;
    assets.push({
      id: `team-code-two-piece-effect-${effectId}`,
      assetId: `yuhun:team-code-two-piece-effect-${effectId}`,
      library: "yuhun",
      name,
      shortName: name,
      type: "team-code-two-piece-effect",
      avatar: "",
      source: "team-code",
    });
  }
  return assets;
};

const memberDetails = (
  member: DecodedMember,
  source: DecodedResponse,
  skills: SelectedAsset[],
  catalog: {
    onmyojiSkill: Map<string, CatalogAsset>;
    yuhun: Map<string, CatalogAsset>;
  },
): Pick<TeamTemplateData["members"][number], "fields" | "suitCounts"> => {
  if (!member.occupied) return {};
  if (member.kind === "onmyoji")
    return onmyojiSkillFields(skills, catalog.onmyojiSkill);

  const entity = Array.isArray(source.entities)
    ? source.entities.find((item) => item?.index === member.index)
    : undefined;
  const targets = Array.isArray(source.editableTargets)
    ? source.editableTargets.filter(
        (item) =>
          item?.entityIndex === member.index && item.shikigamiId === member.id,
      )
    : [];
  const [target] = targets;
  if (
    entity &&
    (entity.kind !== "shikigami" ||
      !entity.occupied ||
      entity.shikigamiId !== member.id ||
      entity.yuhunConfigEnabled !== true)
  )
    return {};
  if (target ? target.yuhunConfigEnabled !== true : !entity) return {};

  const fields = target ? formatShikigamiConstraints(target) : {};
  const requirements = Array.isArray(target?.suitRequirements)
    ? target.suitRequirements
    : [];
  const groups = Array.isArray(member.yuhunSetGroups)
    ? member.yuhunSetGroups.map(yuhunSetIds)
    : [];
  const sets = groups.flatMap((ids) => {
    const names = ids.map((id) => {
      const requirement = requirements.find(
        (item) => item?.suitId === Number(id),
      );
      return (
        knownName(catalog.yuhun, id) ||
        (typeof requirement?.name === "string" ? requirement.name.trim() : "")
      );
    });
    // A partially named group could incorrectly narrow the allowed alternatives.
    return names.length && names.every(Boolean) ? [names.join("/")] : [];
  });
  const effects = Array.isArray(member.twoPieceEffectIds)
    ? member.twoPieceEffectIds
    : [];
  for (const effectId of new Set(effects)) {
    const name = effectLabel(effectId);
    if (typeof name === "string") sets.push(`${name}两件套`);
  }
  if (sets.length) fields.sets = sets.join("\n");

  // The editable target reports the first named candidate of an alternative
  // group as if it were a single suit. Require a unique, concrete formation ID.
  const suitCounts =
    targets.length === 1
      ? groups.flatMap((ids) => {
          if (ids.length !== 1) return [];
          const [id] = ids;
          if (groups.filter((group) => group.includes(id)).length !== 1)
            return [];
          const matches = requirements.filter(
            (item) =>
              item?.suitId === Number(id) && item.effectId === undefined,
          );
          const count = matches[0]?.count;
          return matches.length === 1 && (count === 2 || count === 4)
            ? [[`yuhun:${id}`, count] as const]
            : [];
        })
      : [];
  return {
    ...(Object.keys(fields).length ? { fields } : {}),
    ...(suitCounts.length
      ? { suitCounts: Object.fromEntries(suitCounts) }
      : {}),
  };
};

const nodeStyle = (width: number, height: number, radius = 4) => ({
  width,
  height,
  rotate: 0,
  fill: "#ffffff",
  stroke: "#dcdfe6",
  strokeWidth: 0,
  radius,
  opacity: 1,
  shadow: { color: "rgba(0,0,0,0.1)", blur: 4, offsetX: 0, offsetY: 2 },
});

const assetNode = (
  library: AssetLibraryId,
  selectedAsset: SelectedAsset,
  x: number,
  y: number,
): GraphNode => {
  const size =
    library === "shikigami"
      ? [180, 180]
      : library === "onmyoji"
        ? [147, 147]
        : library === "onmyojiSkill"
          ? [68, 67]
          : [75, 75];
  return {
    id: id("asset"),
    type: "assetSelector",
    x,
    y,
    zIndex: 1,
    properties: {
      assetLibrary: library,
      selectedAsset,
      width: size[0],
      height: size[1],
      assetName: {
        visible: false,
        labelNodeId: null,
        offsetX: 0,
        offsetY: 78,
        lastSyncedAssetName: selectedAsset.name,
      },
      meta: { visible: true, locked: false },
      style: {
        ...nodeStyle(
          size[0],
          size[1],
          library === "shikigami" ? 200 : library === "onmyojiSkill" ? 100 : 4,
        ),
        fill:
          library === "yuhun" || library === "onmyojiSkill"
            ? "transparent"
            : "#ffffff",
        strokeWidth:
          library === "onmyoji" || library === "onmyojiSkill" ? 1 : 0,
      },
    } as GraphNode["properties"],
  };
};

const textNode = (
  content: string,
  x: number,
  y: number,
  fontSize: number,
): GraphNode => ({
  id: id("text"),
  type: "textNode",
  x,
  y,
  zIndex: 10,
  properties: {
    text: { content, rich: false },
    width: 860,
    height: 84,
    meta: { visible: true, locked: false },
    style: {
      ...nodeStyle(860, 84),
      fill: "transparent",
      stroke: "",
      strokeWidth: 0,
      shadow: { color: "transparent", blur: 0, offsetX: 0, offsetY: 0 },
      textStyle: { fontSize, align: "left", color: "#303133" },
    },
  } as GraphNode["properties"],
});

const groupNode = (
  groupId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  children: string[],
  name: string,
  kind: "team" | "shikigami",
  zIndex: number,
  ruleEnabled = true,
): GraphNode => ({
  id: groupId,
  type: "dynamic-group",
  x,
  y,
  zIndex,
  children,
  properties: {
    children,
    collapsible: true,
    isCollapsed: false,
    width,
    height,
    collapsedWidth: 100,
    collapsedHeight: 60,
    radius: 6,
    isRestrict: false,
    autoResize: false,
    transformWithContainer: false,
    autoToFront: true,
    meta: { visible: true, locked: false },
    style: {
      ...nodeStyle(width, height),
      fill: kind === "team" ? "transparent" : "#ffffff",
      strokeWidth: kind === "team" ? 2 : 1,
    },
    groupMeta: {
      version: 1,
      groupKind: kind,
      groupName: name,
      ruleEnabled,
      ruleScope: kind === "team" ? TEAM_SCOPE : SHIKIGAMI_SCOPE,
    },
  } as GraphNode["properties"],
});

const secondaryPosition = (
  x: number,
  y: number,
  index: number,
  total: number,
  isOnmyoji: boolean,
) => {
  if (isOnmyoji) {
    if (total <= 1) return { x: x + 32, y: y + 63 };
    if (total === 2) return { x: x + (index ? 65 : 0), y: y + 63 };
    return {
      x: x - 20 + (index % 2) * 65,
      y: y + 56 + Math.floor(index / 2) * 58,
    };
  }
  if (total <= 1) return { x: x + 52, y: y + 63 };
  if (total === 2) return { x: x + 20 + index * 41, y: y + 63 };
  return {
    x: x + 8 + (index % 3) * 41,
    y: y + 51 + Math.floor(index / 3) * 46,
  };
};

// Game descriptions can end in U+0016. XML-backed PNG snapshots cannot
// serialize that control character; only sanitize display values, never the QR.
export const cleanTeamText = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/[^\P{Cc}\t\n\r]/gu, "")
        .replace(/\r\n?/g, "\n")
        .trim()
    : "";

/** Resolve decoded IDs using the catalog already loaded from R2. */
export const resolveTeamCodeFormation = (input: unknown) => {
  const source = input as DecodedResponse;
  const members = source?.formation?.members;
  const slotCount = source?.slotCount;
  if (
    (slotCount !== 6 && slotCount !== 7) ||
    source?.formation?.version !== 1 ||
    !Array.isArray(members) ||
    members.length !== slotCount
  )
    throw new Error("阵容码响应缺少完整的六槽位或七槽位数据");
  if (
    members.some(
      (member, index) =>
        member?.index !== index ||
        member.kind !== (index === 0 ? "onmyoji" : "shikigami") ||
        typeof member.occupied !== "boolean" ||
        (member.occupied && !validId(member.id)),
    )
  )
    throw new Error("阵容码成员顺序、类型或 ID 无效");

  const catalog = {
    onmyoji: catalogMap("onmyoji"),
    shikigami: catalogMap("shikigami"),
    onmyojiSkill: catalogMap("onmyojiSkill"),
    yuhun: catalogMap("yuhun"),
  };
  const teamName = cleanTeamText(source.teamName) || "官方阵容码";
  const description = cleanTeamText(source.formation.teamDescription);
  return {
    teamName,
    teamDescription: description,
    members: members.map((member, index) => {
      const isOnmyoji = index === 0;
      const skill =
        member.occupied && isOnmyoji
          ? onmyojiSkills(member, catalog.onmyojiSkill)
          : [];
      const details = memberDetails(member, source, skill, catalog);
      // An absent target is unknown. Only show “无御魂” for an explicit opt-out.
      const disabled =
        !isOnmyoji &&
        member.occupied &&
        Array.isArray(source.entities) &&
        source.entities.some(
          (e) =>
            e?.index === index &&
            e.kind === "shikigami" &&
            e.occupied &&
            e.shikigamiId === member.id &&
            e.yuhunConfigEnabled === false,
        );
      return {
        occupied: member.occupied,
        main: member.occupied
          ? makeMainAsset(
              member,
              isOnmyoji ? "onmyoji" : "shikigami",
              isOnmyoji ? catalog.onmyoji : catalog.shikigami,
            )
          : null,
        skill,
        ...(disabled ? { yuhunDisabled: true } : {}),
        speedTargetEnabled:
          !isOnmyoji &&
          !disabled &&
          member.occupied &&
          Array.isArray(source.editableTargets) &&
          source.editableTargets.some(
            (target) =>
              target?.entityIndex === index &&
              target.shikigamiId === member.id &&
              target.yuhunConfigEnabled === true,
          ),
        ...details,
        yuhun:
          member.occupied && !isOnmyoji
            ? shikigamiYuhun(member, catalog.yuhun)
            : [],
      };
    }),
  };
};

/** Build the default Flow document from decoded IDs. */
export const projectTeamCodeFormation = (
  input: unknown,
  options: { formationValidation?: boolean } = {},
): RootDocument => {
  const { teamName, teamDescription, members } =
    resolveTeamCodeFormation(input);
  const centerX = 320 + ((members.length - 1) * 260) / 2;
  const secondaryRows = Math.max(
    1,
    ...members.map(({ main, skill, yuhun }, index) =>
      main
        ? Math.ceil(
            (index === 0 ? skill : yuhun).length / (index === 0 ? 2 : 3),
          )
        : 0,
    ),
  );
  const nodes: GraphNode[] = [textNode(teamName, centerX, 352, 32)];
  if (teamDescription)
    nodes.push(
      textNode(teamDescription, centerX, 720 + (secondaryRows - 1) * 56, 24),
    );
  const memberGroups: GraphNode[] = [];
  members.forEach(({ main, skill, yuhun }, index) => {
    if (!main) return;
    const x = 320 + index * 260;
    const y = 520;
    const isOnmyoji = index === 0;
    const secondary = isOnmyoji ? skill : yuhun;
    const mainNode = assetNode(
      isOnmyoji ? "onmyoji" : "shikigami",
      main,
      isOnmyoji ? x - 32 : x,
      isOnmyoji ? y + 7 : y,
    );
    nodes.push(mainNode);
    const childIds = [mainNode.id];
    secondary.forEach((asset, secondaryIndex) => {
      const position = secondaryPosition(
        x,
        y,
        secondaryIndex,
        secondary.length,
        isOnmyoji,
      );
      const node = assetNode(
        isOnmyoji ? "onmyojiSkill" : "yuhun",
        asset,
        position.x,
        position.y,
      );
      nodes.push(node);
      childIds.push(node.id);
    });
    if (options.formationValidation) {
      const height =
        223 +
        Math.max(0, Math.ceil(secondary.length / (isOnmyoji ? 2 : 3)) - 1) * 56;
      const group = groupNode(
        id("group"),
        x,
        y,
        216,
        height,
        childIds,
        isOnmyoji ? "阴阳师" : main.name || `式神${index}`,
        "shikigami",
        -9999 + index,
        !isOnmyoji,
      );
      nodes.push(group);
      memberGroups.push(group);
    }
  });
  if (options.formationValidation && memberGroups.length) {
    const left = Math.min(
      ...memberGroups.map(
        (group) => group.x! - group.properties.style.width / 2,
      ),
    );
    const right = Math.max(
      ...memberGroups.map(
        (group) => group.x! + group.properties.style.width / 2,
      ),
    );
    const top = Math.min(
      ...memberGroups.map(
        (group) => group.y! - group.properties.style.height / 2,
      ),
    );
    const bottom = Math.max(
      ...memberGroups.map(
        (group) => group.y! + group.properties.style.height / 2,
      ),
    );
    const width = Math.max(300, Math.ceil(right - left + 112));
    const height = Math.max(240, Math.ceil(bottom - top + 88));
    nodes.push(
      groupNode(
        id("group"),
        Math.round((left + right) / 2),
        Math.round((top + bottom) / 2),
        width,
        height,
        memberGroups.map((group) => group.id),
        `${teamName}·队伍`,
        "team",
        -10020,
      ),
    );
  }
  const fileId = id("f");
  const now = Date.now();
  return {
    schemaVersion: "1.0.0",
    fileList: [
      {
        id: fileId,
        name: teamName,
        label: teamName,
        type: "FLOW",
        visible: true,
        graphRawData: { nodes, edges: [] },
        transform: { SCALE_X: 1, SCALE_Y: 1, TRANSLATE_X: 0, TRANSLATE_Y: 0 },
        createdAt: now,
        updatedAt: now,
      },
    ],
    activeFile: teamName,
    activeFileId: fileId,
  };
};
