# AGENTS.md

## 1. Project Baseline

- Project: `onmyoji-flow`
- Package: `@rookie4show/onmyoji-flow`
- Type: standalone app + embeddable Vue component library
- Current branch baseline: `develop` (do not assume release branch without checking)
- Primary workflow: `.github/workflows/build-pages.yml`
- Core docs:
  - Management: `/docs/1management/plan.md`
  - Workflow: `/docs/1management/workflow.md`
  - Refactor design: `/docs/2design/Refactory.md`
  - Data model: `/docs/2design/DataModel.md`

## 2. Session Initialization (Required)

At the start of each new task:

1. Read this `AGENTS.md`.
2. Read relevant docs before changing code:
   - `plan.md` for status and priorities
   - design docs in `docs/2design/`
3. Check current scripts and quality gates in `package.json`.
4. Confirm whether task affects docs, data model, API contract, or CI.
5. For Refactory work, also read:
   - `/docs/2design/Refactory.md`
   - `/docs/1management/refactory-session-log.md` (latest entries only)

### Local development server

- Reuse the existing Flow development server at `http://localhost:5173/` for edits and browser checks. Prefer Vite hot reload. Do not start extra servers or silently switch ports.
- By default use the deployed team-code decoder. Unless local API testing is requested, start Flow from this directory with:

  ```bash
  VITE_TEAM_CODE_SERVICE_URL=https://api.fireschain.org/onmyoji/v1/team-code/decode npm run dev -- --port 5173 --strictPort
  ```

- If 5173 is in use, check the project and the active decoder URL before restarting. Restart only Flow on the same port when needed. Leave unrelated processes alone.

## 3. Documentation Lookup

When documentation lookup is required:

- Use Context7 as primary source of truth.
- Do not rely on assumptions if docs can be retrieved through Context7.
- If Context7 is unavailable, explicitly state fallback source and uncertainty.

## 4. Execution Workflow

Default workflow for feature/fix/refactor tasks:

1. Understand scope and impacted modules.
2. Locate implementation symbols/files before editing.
3. Implement minimal, focused changes.
4. Run relevant checks.
5. Summarize findings and risks.
6. Update docs if required by section 7.

For reviews:

- Findings first, ordered by severity.
- Include exact file references.
- Call out missing tests and behavioral risks.

## 5. Code Change Rules

1. Do not edit unrelated files.
2. Prefer small, reviewable commits.
3. Avoid introducing new global singletons unless required.
4. Keep runtime behavior backward-compatible unless task explicitly allows breaking change.
5. For refactor tasks, preserve existing behavior first; optimize second.

### 编辑器交互分工

- 左侧工作区用于浏览、定位、选择、拖动和触发操作。出图预设以点选和开关为主。避免在每行重复摆放按钮，或让用户在左侧填写文案、精调数值和样式。右键重命名画布或阵容时可就地输入名称。
- 画布元素的文字、位置、尺寸和样式等精细调整统一放在右侧属性栏。选中不同元素时，显示对应的编辑控件。
- AI 助手可输入原文和指令。草稿与攻略的阵容编辑窗口可填写对局适用条件、阵容名称和文字说明。配置页仍使用素材选择、开关和数值控件，搜索仅用于筛选，不把搜索词写成配置。
- 新增入口时先检查已有的双击、右键菜单和属性栏操作，出图预设不再提供「编辑攻略」「编辑文案」或同类重复表单。

## 6. 测试策略与发布检查

### 用例取舍

- 暂停新增低价值测试。先说清哪种真实回归会被发现，再检查已有覆盖。优先保护工作区保存与恢复、旧数据兼容、跨画布隔离、导入导出、公开接口和关键编辑操作。
- 验证用户操作后的结果、可观察状态或数据契约。避免锁定 CSS 类名、DOM 层级、源码片段、私有方法调用顺序及无业务含义的像素值。布局可验证遮挡、裁切、顺序和内容完整性。
- 避免在测试中重写被测算法、只验证模拟对象或重复已有静态检查。相同风险保留最有代表性的路径，保留有独立意义的边界、失败场景和历史回归。清理前确认被替代的保护仍在，不以用例数量、删减比例或覆盖率数字为目标。

### 日常修改

- 按改动及直接受影响的调用方选择测试，例如 `npm test -- src/__tests__/useStore.test.ts src/__tests__/multi-instance-embed-isolation.test.ts`。可用 `npm test -- --changed HEAD` 辅助筛选，动态依赖、配置和跨模块流程需人工补齐。
- 纯文档改动核对内容与命令。样式或文案调整优先在受影响的视口检查实际界面。按风险选择格式、lint、类型检查及相关构建。测试基础设施变更或影响范围无法可靠界定时运行全量测试。
- 检查通过后，只有相关改动、失败或尚未验证的风险才需要重跑或扩大范围。报告实际验证范围、失败或未执行项及影响。

### 发布前

- 对最终待发布版本执行无文件或用例过滤的 `npm test`，以及 `npm run lint`、`npm run typecheck`、`npm run format:check`。按发布目标执行 `npm run build:pages`、`npm run build:app` 或 `npm run build:lib`。
- Pages 工作流在构建前执行全量测试，npm 包在 `prepublishOnly` 执行全量测试。任一必要检查失败或未完成时暂停发布并说明原因。

## 7. Documentation Synchronization Rules

Update docs whenever behavior/contract changes:

1. `docs/2design/DataModel.md`:
   - RootDocument/schema changes
   - migration or persistence behavior changes
2. `docs/2design/ComponentArchitecture.md`:
   - embed API, mode behavior, state isolation changes
3. `docs/3build/*`:
   - package name, usage import path, build artifacts, integration steps
4. `docs/1management/plan.md`:
   - only after explicit user confirmation that task is completed

Also keep naming consistent:

- use `onmyoji-flow` and `@rookie4show/onmyoji-flow` as canonical identifiers
- remove stale `yys-editor` naming unless documenting historical context

## 8. Progress Update Rules

Project progress is tracked in:

- `/docs/1management/plan.md`

When user explicitly states a task or step is completed (for example: "当前任务完成", "这一步做完了", "可以更新进度了"):

The agent MUST:

1. Identify corresponding step/module in `plan.md`.
2. Update completion status or percentage for that specific step.
3. Recalculate and update overall progress accordingly.
4. Keep all unrelated progress entries unchanged.

The agent MUST NOT:

- Update progress proactively without explicit user confirmation.
- Guess completion status from implicit signals.
- Modify unrelated sections in `plan.md`.

If mapping is ambiguous:

- Ask for clarification before updating progress.

## 9. Safety and Git Constraints

1. Never use destructive commands such as `git reset --hard` unless user explicitly asks.
2. Never revert user changes unrelated to current task.
3. If unexpected workspace changes are detected during task execution, stop and ask user how to proceed.
4. Use non-interactive git commands.

## 10. Definition of Done (DoD)

A task is done only when all are true:

1. Requested code/doc changes are implemented.
2. Relevant tests/checks were run (or inability is reported).
3. Risks/regressions are documented.
4. Required documentation is updated.
5. Output includes clear file references and next-step suggestions when appropriate.

## 11. Codex Cross-Session Consistency Protocol (Refactory Mandatory)

This section is mandatory when the user asks to execute refactor work based on `docs/2design/Refactory.md`.

### 11.1 Start-of-Session Contract

In the first working response, the agent MUST explicitly state:

1. `Refactory Scope`: `Phase` + concrete task (from Refactory document wording).
2. `In Scope Files`: exact files expected to change.
3. `Out of Scope`: what will NOT be touched in this session.
4. `Validation Plan`: which checks will be run before completion.

If scope is unclear, the agent should choose a minimal safe scope and proceed.

### 11.2 Atomic Unit and Sequencing

1. Prefer atomic refactor units for reviewability.
2. If user explicitly requests multiple units, execute them sequentially with clear per-unit scope, checks, and outcomes.
3. Do not silently bundle unrelated cleanup into one unit.

### 11.3 Style Consistency Rules

1. Prefer existing local patterns over introducing new abstractions.
2. Do not mix competing styles in the same module (naming, state management, error handling).
3. Keep terminology consistent with project baseline:
   - product name: `onmyoji-flow`
   - package name: `@rookie4show/onmyoji-flow`
4. Avoid adding ad-hoc debug logs in production paths.

### 11.4 Mandatory Handoff Log Update

For every Refactory session, the agent MUST append one entry to:

- `/docs/1management/refactory-session-log.md`

Entry must include:

1. Date (YYYY-MM-DD)
2. Session goal
3. In-scope files changed
4. Decisions made
5. Checks executed and results
6. Remaining risks / next recommended unit

If no file changes were made, record why.

### 11.5 Completion Contract for Refactory Session

A Refactory session is complete only if all are true:

1. The scoped unit is finished or explicitly blocked.
2. Relevant checks are run (or blocker clearly stated).
3. `refactory-session-log.md` is updated.
4. Final response contains:
   - changed files
   - what was intentionally not changed
   - exact next unit recommendation

