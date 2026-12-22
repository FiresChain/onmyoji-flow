import { ESLint } from "eslint";
import { expect, it } from "vitest";

it("工作区规则会拒绝绕过切换流程的写入和清空同源存储", async () => {
  const lint = new ESLint({ rulePaths: ["./eslint-rules"] });
  const [result] = await lint.lintText(
    `function setActiveFile(id: string) {
       activeFileId.value = id;
       fileList.value = [];
       localStorage.clear();
     }`,
    { filePath: "src/ts/useStore.ts" },
  );
  expect(result.messages.map(({ ruleId }) => ruleId)).toEqual(
    expect.arrayContaining([
      "active-file-id-boundary",
      "file-list-boundary",
      "no-restricted-properties",
    ]),
  );
});
