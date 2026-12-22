/**
 * 插件逻辑测试：node --test test/plugin.test.ts
 * 只用标准库，不依赖 OpenCode 运行时；工具与钩子用假 ctx 驱动。
 */
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import plugin, {
  PENDING_TTL_MS,
  PLUGIN_ID,
  TOOL_NAME,
  getPendingRegistry,
  isFresh,
  normalizeSummary,
} from "../index.ts";

type ToolDef = {
  name: string;
  description: string;
  input: {
    required: string[];
    properties: Record<string, unknown>;
  };
  execute: (
    input: unknown,
    context: { sessionID?: string },
  ) => Promise<{ content: string }>;
};

type CompactionHook = (event: { sessionID: string; result?: { summary: string } }) => void | Promise<void>;

function createCtx(options: {
  compactImpl?: (input: { sessionID: string }) => Promise<unknown>;
  noTool?: boolean;
  noCompact?: boolean;
  noHook?: boolean;
} = {}) {
  let tool: ToolDef | undefined;
  const hooks: { compaction?: CompactionHook } = {};
  const compactCalls: Array<{ sessionID: string }> = [];
  const registrations = { tool: 0, hook: 0 };

  const ctx = {
    options: {},
    location: { directory: "C:/repo" },
    ...(options.noTool
      ? {}
      : {
          tool: {
            async transform(cb: (editor: { add: (t: ToolDef) => void }) => void) {
              registrations.tool++;
              cb({ add(t) { tool = t; } });
              return { dispose: async () => {} };
            },
          },
        }),
    session: {
      ...(options.noCompact
        ? {}
        : {
            async compact(input: { sessionID: string }) {
              compactCalls.push(input);
              return options.compactImpl ? options.compactImpl(input) : {};
            },
          }),
      ...(options.noHook
        ? {}
        : {
            async hook(name: "compaction", cb: CompactionHook) {
              if (name === "compaction") hooks.compaction = cb;
              registrations.hook++;
              return { dispose: async () => {} };
            },
          }),
    },
  };

  return { ctx, get tool() { return tool; }, hooks, compactCalls, registrations };
}

async function setup(options: Parameters<typeof createCtx>[0] = {}) {
  const fake = createCtx(options);
  await plugin.setup(fake.ctx as never);
  return fake;
}

beforeEach(() => {
  getPendingRegistry().clear();
});

test("插件元数据与摘要校验", () => {
  assert.equal(plugin.id, PLUGIN_ID);
  assert.equal(TOOL_NAME, "context_checkpoint");
  assert.equal(normalizeSummary({ summary: "  检查点  " }), "检查点");
  assert.throws(() => normalizeSummary({ summary: "   " }), /非空/);
  assert.throws(() => normalizeSummary({}), /非空/);
  assert.equal(isFresh(1000, 1000 + PENDING_TTL_MS), true);
  assert.equal(isFresh(1000, 1000 + PENDING_TTL_MS + 1), false);
});

test("工具调用会请求压缩，compaction 钩子使用检查点摘要并清理", async () => {
  const fake = await setup();
  assert.ok(fake.tool);
  assert.equal(fake.tool!.name, TOOL_NAME);
  assert.deepEqual(fake.tool!.input.required, ["summary"]);
  assert.equal(fake.registrations.tool, 1);
  assert.equal(fake.registrations.hook, 1);

  const summary = "## 检查点\n- 目标：继续实现\n- 下一步：跑测试";
  const result = await fake.tool!.execute({ summary: `  ${summary}  ` }, { sessionID: "ses_1" });
  assert.match(result.content, /压缩/);
  assert.deepEqual(fake.compactCalls, [{ sessionID: "ses_1" }]);

  const event: { sessionID: string; result?: { summary: string } } = { sessionID: "ses_1" };
  await fake.hooks.compaction!(event);
  assert.equal(event.result?.summary, summary);

  const second: { sessionID: string; result?: { summary: string } } = { sessionID: "ses_1" };
  await fake.hooks.compaction!(second);
  assert.equal(second.result, undefined);
});

test("空摘要被拒绝且不会请求压缩或留下待用摘要", async () => {
  const fake = await setup();
  await assert.rejects(
    fake.tool!.execute({ summary: "  " }, { sessionID: "ses_2" }),
    /非空/,
  );
  assert.deepEqual(fake.compactCalls, []);
  const event: { sessionID: string; result?: { summary: string } } = { sessionID: "ses_2" };
  await fake.hooks.compaction!(event);
  assert.equal(event.result, undefined);
});

test("compact 失败时清理待用摘要并抛出错误", async () => {
  const fake = await setup({
    compactImpl: async () => {
      throw new Error("compact failed");
    },
  });
  await assert.rejects(
    fake.tool!.execute({ summary: "检查点" }, { sessionID: "ses_3" }),
    /compact failed/,
  );
  assert.equal(fake.compactCalls.length, 1);
  const event: { sessionID: string; result?: { summary: string } } = { sessionID: "ses_3" };
  await fake.hooks.compaction!(event);
  assert.equal(event.result, undefined);
});

test("热重载的两个实例共享待用检查点（工具与钩子可落在不同实例）", async () => {
  const first = await setup();
  const second = await setup();
  await first.tool!.execute({ summary: "跨实例检查点" }, { sessionID: "ses_shared" });

  const event: { sessionID: string; result?: { summary: string } } = { sessionID: "ses_shared" };
  await second.hooks.compaction!(event);
  assert.equal(event.result?.summary, "跨实例检查点");

  const next: { sessionID: string; result?: { summary: string } } = { sessionID: "ses_shared" };
  await first.hooks.compaction!(next);
  assert.equal(next.result, undefined);
});

test("过期检查点不会覆盖后续压缩", async () => {
  const realNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    const fake = await setup();
    await fake.tool!.execute({ summary: "旧检查点" }, { sessionID: "ses_old" });
    now += PENDING_TTL_MS + 1;
    const event: { sessionID: string; result?: { summary: string } } = { sessionID: "ses_old" };
    await fake.hooks.compaction!(event);
    assert.equal(event.result, undefined);
  } finally {
    Date.now = realNow;
  }
});

test("缺少 compaction 钩子时仍注册工具并提示内置摘要回退", async () => {
  const fake = await setup({ noHook: true });
  assert.ok(fake.tool);
  assert.equal(fake.registrations.tool, 1);
  const result = await fake.tool!.execute({ summary: "检查点" }, { sessionID: "ses_4" });
  assert.match(result.content, /内置摘要/);
  assert.deepEqual(fake.compactCalls, [{ sessionID: "ses_4" }]);
});

test("缺少必要 API 时静默跳过，不抛错", async () => {
  const noTool = await setup({ noTool: true });
  assert.equal(noTool.tool, undefined);
  assert.equal(noTool.registrations.hook, 0);

  const noCompact = await setup({ noCompact: true });
  assert.equal(noCompact.tool, undefined);
  assert.equal(noCompact.registrations.hook, 0);
});
