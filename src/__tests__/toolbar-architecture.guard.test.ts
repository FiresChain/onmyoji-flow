import { parse } from "@vue/compiler-sfc";
import ts from "typescript";
import { expect, it } from "vitest";
import toolbarSource from "@/components/Toolbar.vue?raw";

it("keeps asset storage, rule persistence and team decoding outside the toolbar view", () => {
  const { descriptor, errors } = parse(toolbarSource);
  expect(errors).toEqual([]);
  const scripts = [descriptor.script, descriptor.scriptSetup].filter(Boolean);
  expect(scripts.length).toBeGreaterThan(0);
  const serviceModules = [
    "customAssets",
    "groupRulesConfigSource",
    "teamCodeService",
  ];
  const directDependencies = scripts.flatMap(({ content }) => {
    const script = ts.createSourceFile(
      "Toolbar.ts",
      content,
      ts.ScriptTarget.Latest,
    );
    return script.statements
      .filter(ts.isImportDeclaration)
      .filter((statement) => !statement.importClause?.isTypeOnly)
      .map(({ moduleSpecifier }) =>
        ts.isStringLiteral(moduleSpecifier) ? moduleSpecifier.text : "",
      )
      .filter((specifier) =>
        serviceModules.includes(
          specifier
            .split("/")
            .pop()
            .replace(/\.[jt]s$/, ""),
        ),
      );
  });

  expect(directDependencies).toEqual([]);
});
