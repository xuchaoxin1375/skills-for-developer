/**
 * context-checkpoint（OpenCode 插件）
 *
 * 给模型一个 `context_checkpoint` 工具：在长任务的阶段边界提交模型自己写的检查点摘要，
 * 然后请求 OpenCode 压缩旧上下文；`compaction` 钩子用这份摘要替代默认摘要生成，
 * 让压缩保留任务真正需要的状态。
 *
 * 何时调用由 `skills/context-checkpoint` 负责；本插件只做机械执行：
 *   1. 保存按会话隔离的待用摘要（带 TTL，避免旧摘要污染后续压缩）；
 *   2. 调用 `ctx.session.compact({ sessionID })` 请求原生压缩；
 *   3. 在 compaction 钩子里把摘要写回 `event.result`，跳过默认摘要模型调用。
 *
 * 明确不做的事：不自动判断 token 阈值或阶段、不创建新会话、不做会话历史迁移。
 */

import { appendFileSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const PLUGIN_ID = "context-checkpoint";
export const TOOL_NAME = "context_checkpoint";
export const PENDING_TTL_MS = 10 * 60 * 1000;

export interface PendingCheckpoint {
  summary: string;
  at: number;
}

export interface CompactionEvent {
  readonly sessionID: string;
  result?: {
    summary: string;
    [key: string]: unknown;
  };
}

interface Registration {
  dispose?: () => Promise<void> | void;
}

interface PluginCtx {
  options?: unknown;
  location?: { directory?: string };
  tool?: {
    transform?: (callback: (editor: { add: (tool: unknown) => void }) => void) => Promise<Registration>;
  };
  session?: {
    compact?: (input: { sessionID: string }) => Promise<unknown>;
    hook?: (
      name: "compaction",
      callback: (event: CompactionEvent) => void | Promise<void>,
    ) => Promise<Registration>;
  };
}

interface ToolInvocationContext {
  sessionID?: string;
}

/**
 * 进程级待用摘要表。
 *
 * 宿主可能在热重载期间同时保留旧、新两个实例，工具与 compaction 钩子不一定由同一个
 * 实例处理；共享同一张表可避免钩子落在没有摘要的实例上。键使用 Symbol.for，
 * 不占用宿主放在 `globalThis[插件 id]` 上的字符串键（见 docs/plugins.md 的装载规则）。
 */
const PENDING_KEY = Symbol.for("opencode.plugin-registry.context-checkpoint.pending");

export function getPendingRegistry(): Map<string, PendingCheckpoint> {
  const scope = globalThis as unknown as Record<symbol, unknown>;
  const existing = scope[PENDING_KEY];
  if (existing instanceof Map) return existing as Map<string, PendingCheckpoint>;
  const created = new Map<string, PendingCheckpoint>();
  scope[PENDING_KEY] = created;
  return created;
}

/** 诊断日志文件：宿主静默吞掉装载失败，这里留一条可查的痕迹。 */
const DIAG_FILE = join(tmpdir(), "opencode", "context-checkpoint.log");
const DIAG_MAX_BYTES = 256 * 1024;

export function writeDiagnostic(line: string): void {
  try {
    mkdirSync(dirname(DIAG_FILE), { recursive: true });
    const size = existsSync(DIAG_FILE) ? statSync(DIAG_FILE).size : 0;
    if (size > DIAG_MAX_BYTES) {
      writeFileSync(DIAG_FILE, "", "utf8");
    }
    appendFileSync(DIAG_FILE, `${new Date().toISOString()} ${line}\n`, "utf8");
  } catch {
    /* 诊断通道失败不影响插件主流程 */
  }
}

export function isFresh(at: number, now = Date.now()): boolean {
  const age = now - at;
  return age >= 0 && age <= PENDING_TTL_MS;
}

export function normalizeSummary(input: unknown): string {
  const value =
    typeof input === "object" && input !== null && "summary" in input
      ? (input as { summary?: unknown }).summary
      : undefined;
  const summary = typeof value === "string" ? value.trim() : "";
  if (!summary) {
    throw new Error("context_checkpoint 需要非空的 summary（检查点摘要）");
  }
  return summary;
}

const TOOL_DESCRIPTION = [
  "在长任务的阶段边界提交检查点摘要并压缩旧上下文。",
  "仅在一个可验证阶段完成（例如计划确认、功能切片实现并验证、重构步骤完成、调查结论落盘），",
  "且接下来继续同一任务但旧细节开始拖重时调用；不要在步骤中途或刚压缩后立即重复调用。",
  "调用后继续按检查点执行下一步。",
].join("");

const plugin = {
  id: PLUGIN_ID,
  async setup(ctx: PluginCtx) {
    const pending = getPendingRegistry();
    const hasTool = typeof ctx?.tool?.transform === "function";
    const hasCompact = typeof ctx?.session?.compact === "function";
    const hasHook = typeof ctx?.session?.hook === "function";
    writeDiagnostic(
      `setup hasTool=${hasTool} hasCompact=${hasCompact} hasHook=${hasHook} ` +
        `location=${ctx?.location?.directory ?? "unknown"} ctxKeys=${Object.keys(ctx ?? {}).join(",")}`,
    );

    if (!hasTool || !hasCompact) {
      writeDiagnostic("skip: tool.transform or session.compact unavailable");
      return;
    }

    let hookReady = false;
    if (hasHook) {
      try {
        await ctx.session!.hook!("compaction", (event) => {
          const sessionID = event?.sessionID;
          if (typeof sessionID !== "string") return;
          const entry = pending.get(sessionID);
          if (!entry) return;
          pending.delete(sessionID);

          if (!isFresh(entry.at)) {
            writeDiagnostic(`stale checkpoint ignored session=${sessionID} ageMs=${Date.now() - entry.at}`);
            return;
          }

          event.result = { ...(event.result ?? {}), summary: entry.summary };
          writeDiagnostic(`summary applied session=${sessionID} chars=${entry.summary.length}`);
        });
        hookReady = true;
      } catch (error) {
        writeDiagnostic(
          `compaction hook registration failed error=${error instanceof Error ? error.message : String(error)}`,
        );
      }
    } else {
      writeDiagnostic("compaction hook unavailable; compact will use built-in summary");
    }

    await ctx.tool!.transform!((editor) => {
      editor.add({
        name: TOOL_NAME,
        description: TOOL_DESCRIPTION,
        input: {
          type: "object",
          properties: {
            summary: {
              type: "string",
              description:
                "自包含的检查点摘要：目标、已完成与验证结果、关键决策与约束、下一步、关键文件与位置、风险与未决项。不要粘贴对话流水账或大段原始输出。",
            },
          },
          required: ["summary"],
          additionalProperties: false,
        },
        execute: async (input: unknown, context: ToolInvocationContext) => {
          const summary = normalizeSummary(input);
          const sessionID = context?.sessionID;
          if (typeof sessionID !== "string" || !sessionID) {
            throw new Error("context_checkpoint 缺少 sessionID");
          }

          if (hookReady) pending.set(sessionID, { summary, at: Date.now() });
          try {
            await ctx.session!.compact!({ sessionID });
          } catch (error) {
            const current = pending.get(sessionID);
            if (current?.summary === summary) pending.delete(sessionID);
            writeDiagnostic(
              `compact failed session=${sessionID} error=${error instanceof Error ? error.message : String(error)}`,
            );
            throw error;
          }

          writeDiagnostic(
            `checkpoint queued session=${sessionID} chars=${summary.length} hook=${hookReady}`,
          );
          return {
            content: hookReady
              ? "已保存检查点并请求压缩上下文；压缩会在下一个 step boundary 用这份检查点摘要生效。按检查点里的下一步继续当前任务，不要重复调用本工具。"
              : "已请求压缩上下文；当前版本未注册 compaction 钩子，压缩将使用内置摘要。请保留上面的检查点摘要并按它继续。",
          };
        },
      });
    });
  },
};

export default plugin;
