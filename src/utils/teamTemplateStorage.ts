import { currentArt } from "./builtinArt";
import { createOriginalTemplates } from "@/configs/originals";
import type { TeamTemplate, TeamTemplateBundle } from "@/types/teamTemplate";
import {
  createTemplateId,
  parseTemplateBundle,
  validateTeamTemplate,
} from "@/utils/teamTemplate";
import {
  DEFAULT_TEAM_TEMPLATE_ID,
  isBuiltinTeamTemplate,
} from "@/configs/teamTemplates";

export const TEAM_TEMPLATE_STORAGE_KEY = "onmyoji-flow.team-templates.v1";
export interface TeamTemplateLibrary {
  templates: TeamTemplate[];
  defaultId: string;
}

export const readTeamTemplateLibrary = (): TeamTemplateLibrary => {
  const fallback = { templates: [], defaultId: DEFAULT_TEAM_TEMPLATE_ID };
  if (typeof localStorage === "undefined") return fallback;
  const raw = localStorage.getItem(TEAM_TEMPLATE_STORAGE_KEY);
  if (!raw) return fallback;
  const data = JSON.parse(raw, (key, value) =>
    key === "url" && typeof value === "string" ? currentArt(value) : value,
  );
  if (data.version !== 1 || !Array.isArray(data.templates))
    throw new Error("本地模板库格式无效，原数据已保留");
  const templates = data.templates.map(validateTeamTemplate);
  return {
    templates,
    defaultId:
      data.defaultId === "" ||
      isBuiltinTeamTemplate(data.defaultId) ||
      templates.some((item) => item.id === data.defaultId)
        ? data.defaultId
        : DEFAULT_TEAM_TEMPLATE_ID,
  };
};

export const writeTeamTemplateLibrary = (library: TeamTemplateLibrary) => {
  const templates = library.templates.map(validateTeamTemplate);
  localStorage.setItem(
    TEAM_TEMPLATE_STORAGE_KEY,
    JSON.stringify({ version: 1, templates, defaultId: library.defaultId }),
  );
};

export const mergeTeamTemplateImport = (
  library: TeamTemplateLibrary,
  input: unknown,
): TeamTemplateLibrary => {
  const imported = parseTemplateBundle(input);
  const templates = [...library.templates];
  for (const template of imported) {
    if (
      isBuiltinTeamTemplate(template.id) ||
      templates.some((item) => item.id === template.id)
    ) {
      template.id = createTemplateId();
      template.name += "（导入副本）";
    }
    templates.push(template);
  }
  return { ...library, templates };
};

export const createTeamTemplateBundle = (
  templates: TeamTemplate[],
): TeamTemplateBundle => ({
  kind: "onmyoji-flow-team-template-bundle",
  version: 1,
  templates: templates.map(validateTeamTemplate),
});

// Export fresh editable copies, independent of the user’s library and samples.
export function createOriginalBundle() {
  return createTeamTemplateBundle(
    createOriginalTemplates().map((template) => ({
      ...template,
      id: template.id.replace(/^builtin-/, "flow-original-"),
    })),
  );
}
