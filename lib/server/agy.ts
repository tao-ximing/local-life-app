/**
 * 副本：来自 agy-plugin-cc 仓库 plugins/agy/skills/agy-api/agy_api.ts（版本见 VERSION）。
 * 不要只在这里改：改源仓库，再整个文件覆盖过来，并更新源仓库 ARCHITECTURE.md「复制到了哪些项目」那张表。
 */
/**
 * agy_api.ts — 把 agy CLI（Antigravity，用 Gemini 订阅额度）当成一个干净的 LLM API 来调用。
 * TypeScript / Node 版，和同目录的 agy_api.py 做法一样：精简 agent（excludeDefaultComponents + tools: []），
 * agent.md 的正文 = system 指令；每种 system 内容一个工作目录（~/.cache/agy-api/<哈希>/）；prompt 走 stdin。
 * generateJson 传了 schema 时换成 tools: [finish] 的精简 agent，用 agy 的 --json-schema：agy 按 schema 校验，
 * 不合格就让模型在同一轮里重答，结果在 structured_output 里（实测 2026-11-29，agy 1.5.20）。
 * 只依赖 Node 标准库（node:child_process / fs / crypto / os / path），Node 18+。
 *
 * 来源：agy-plugin-cc 仓库 plugins/agy/skills/agy-api/agy_api.ts。项目里用的是复制过去的一份，
 * 改了这里要手动同步过去（反过来也一样）。
 *
 *   import { generate, generateJson, Chat } from "./agy_api";
 *   const r = await generate("……", { system: "……", model: "gemini-4-neon-high" });
 *   const { data } = await generateJson("……", { system: "……", schema: {...} });   // data 是 unknown，调用方自己校验
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export const VERSION = "0.2.1";

const expand = (p: string) => (p.startsWith("~") ? path.join(homedir(), p.slice(1)) : p);

export const DEFAULT_MODEL = process.env.AGY_API_MODEL || "gemini-4-neon-medium";
const HOME = expand(process.env.AGY_API_HOME || "~/.cache/agy-api");
const AGENT = "raw";
const DEFAULT_TIMEOUT_S = 300;

function agyBin(): string {
  if (process.env.AGY_BIN) return process.env.AGY_BIN;
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    const p = path.join(dir, "agy");
    if (dir && existsSync(p)) return p;
  }
  return path.join(homedir(), ".local/bin/agy");   // systemd 服务的 PATH 里通常没有 ~/.local/bin
}

export class AgyError extends Error {}

/** agy stream-json 输出里 event == "result" 那一行的 result 字段。 */
interface AgyResultEvent {
  conversation_id?: string;
  status?: string;
  response?: string;
  error?: string;
  duration_seconds?: number;
  num_turns?: number;
  usage?: Usage;
  structured_output?: unknown;   // 只有带 --json-schema 且校验通过时才有
  finished_reason?: string;      // agy 超时时是 "print_timeout"（status 仍是 SUCCESS）
}

export interface Usage {
  input_tokens?: number;
  output_tokens?: number;
  thinking_tokens?: number;
  cache_read_tokens?: number;
  total_tokens?: number;
}

export interface Result {
  text: string;
  conversationId: string;
  usage: Usage;
  duration: number;
  numTurns: number;
  model: string;
  workspace: string;   // 这次用的工作目录（里面是自动生成的 agent.md），排查问题用
  /** 传了 jsonSchema 且 agy 校验通过时 = structured_output；否则 undefined。 */
  structured?: unknown;
}

export interface Options {
  system?: string;
  model?: string;
  conversationId?: string;   // 接着某次对话继续（system 必须和那次相同）
  timeoutS?: number;
  project?: string;          // agy 的 --project，只用来在 agy 历史里归类，不影响隔离
  /**
   * 透传 agy 的 --json-schema（agent 换成放行 finish 的那个）。校验通过时 Result.structured 是结果；
   * Result.text 可能含被拒的旧答案，不要拿它当结果。schema 满足不了时 agy 重试几轮后仍报 SUCCESS，只是没有结果。
   */
  jsonSchema?: object;
}

/**
 * 每种 system 指令一个工作目录（按内容哈希），里面放精简 agent。agy 只在 cwd 的 .agents/agents/ 里找自定义 agent。
 * structured：agent 只放行 finish 工具（--json-schema 靠它交结果），用另一个目录（哈希里加了标记），
 * 这样 agent.md 写一次就不再改，不传 schema 的调用和以前完全一样。
 */
function workspace(system: string, structured = false): string {
  const key = structured ? `finish\0${system}` : system;
  const dir = path.join(HOME, createHash("sha256").update(key).digest("hex").slice(0, 16));
  const agentDir = path.join(dir, ".agents", "agents", AGENT);
  const file = path.join(agentDir, "agent.md");
  if (!existsSync(file)) {
    mkdirSync(agentDir, { recursive: true, mode: 0o700 });
    const body =
      "---\nname: raw\ndescription: Plain LLM call via agy_api. No tools, no default prompt sections.\n" +
      "mainAgent: true\nexcludeDefaultComponents: true\ninheritCustomizations: false\ninheritMcp: false\n" +
      `tools: [${structured ? "finish" : ""}]\n---\n\n` + system.trim() + "\n";
    const tmpDir = mkdtempSync(path.join(agentDir, ".tmp-"));   // 并发调用各写各的临时文件，再原子替换
    const tmp = path.join(tmpDir, "agent.md");
    writeFileSync(tmp, body, { mode: 0o600 });   // system 里可能有简历等私人内容
    renameSync(tmp, file);
    rmSync(tmpDir, { recursive: true, force: true });
  }
  return dir;
}

/** 一次调用。不传 conversationId 就是一个全新的对话，和其他调用的上下文互不相通。 */
export function generate(prompt: string, opts: Options = {}): Promise<Result> {
  const bin = agyBin();
  if (!existsSync(bin)) return Promise.reject(new AgyError(`找不到 agy（${bin}）`));
  const model = opts.model || DEFAULT_MODEL;
  const timeoutS = opts.timeoutS ?? DEFAULT_TIMEOUT_S;
  const args = ["-p=", "--input-format", "stream-json", "--output-format", "stream-json",
    "--agent", AGENT, "--model", model, "--disable-slash-commands", "--print-timeout", `${timeoutS}s`];
  if (opts.conversationId) args.push("--conversation", opts.conversationId);
  if (opts.project) args.push("--project", opts.project);
  if (opts.jsonSchema !== undefined) args.push("--json-schema=" + JSON.stringify(opts.jsonSchema));
  const ws = workspace(opts.system ?? "", opts.jsonSchema !== undefined);

  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: ws, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const killer = setTimeout(() => child.kill("SIGKILL"), (timeoutS + 30) * 1000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(killer);
      reject(new AgyError(`启动 agy 失败：${e.message}`));
    });
    child.on("close", (code, signal) => {
      clearTimeout(killer);
      if (signal === "SIGKILL") return reject(new AgyError(`超时（${timeoutS}s）`));
      let res: AgyResultEvent | null = null;
      for (const line of stdout.split("\n")) {
        try {
          const ev = JSON.parse(line) as { event?: string; result?: AgyResultEvent };
          if (ev?.event === "result" && ev.result) res = ev.result;
        } catch {
          /* 不是 JSON 的行跳过 */
        }
      }
      if (!res) return reject(new AgyError(`没有拿到结果（退出码 ${code}）：${(stderr || stdout).slice(-500)}`));
      if (res.finished_reason === "print_timeout")   // agy 超时后仍报 SUCCESS，response 不完整（可能是空的）
        return reject(new AgyError(`超时（${timeoutS}s）`));
      if (res.status !== "SUCCESS")
        return reject(new AgyError(`agy ${res.status}: ${res.error || res.response}`.slice(0, 500)));
      resolve({
        text: res.response ?? "",
        conversationId: res.conversation_id ?? "",
        usage: res.usage ?? {},
        duration: res.duration_seconds ?? 0,
        numTurns: res.num_turns ?? 0,
        model,
        workspace: ws,
        structured: res.structured_output,
      });
    });
    child.stdin.end(JSON.stringify({ event: "user", message: { role: "user", content: prompt } }) + "\n");
  });
}

/** 从回答里取出 JSON（容忍 ```json 代码块和前后的多余文字）。 */
export function parseJson(text: string): unknown {
  let t = text.trim();
  if (t.startsWith("```")) t = t.slice(t.indexOf("\n") + 1, t.lastIndexOf("```"));
  const starts = [t.indexOf("{"), t.indexOf("[")].filter((i) => i >= 0);
  if (!starts.length) throw new Error("回答里没有 JSON");
  const i = Math.min(...starts);
  const j = t.lastIndexOf(t[i] === "{" ? "}" : "]");
  return JSON.parse(t.slice(i, j + 1));
}

function jsonInstruction() {
  return "Reply with only one JSON value (no code fence, no other text).";
}

export interface JsonOptions extends Omit<Options, "conversationId" | "jsonSchema"> {
  /** JSON Schema。传了就走 agy 的 --json-schema（agy 自己校验，prompt 原样发送）；不传就在提示里要求只回 JSON、自己解析。 */
  schema?: object;
  retries?: number;  // 不可用时在同一对话里再要一次的次数，默认 1
  /** 额外校验（比如 zod 的 safeParse）；返回错误信息字符串就算失败，会触发重答。 */
  validate?: (data: unknown) => string | null;
}

/** 返回 { data, result }。两种情况都再检查一遍 schema 顶层的 required 键和 validate。 */
export async function generateJson(prompt: string, opts: JsonOptions = {}): Promise<{ data: unknown; result: Result }> {
  const { schema, retries = 1, validate, ...base } = opts;
  const structured = schema !== undefined;
  const ask = (p: string, conversationId?: string) =>
    generate(p, { ...base, conversationId, ...(structured ? { jsonSchema: schema } : {}) });
  const extract = (r: Result): unknown => {
    if (!structured) return parseJson(r.text);
    if (r.structured === undefined) throw new Error("没有调用 finish 交回符合 schema 的结果");
    return r.structured;
  };
  const again = (problem: string) =>
    `That reply was not usable (${problem}). ` +
    (structured ? "Call the finish tool with a result that matches the schema." : jsonInstruction());
  let r = await ask(structured ? prompt : `${prompt}\n\n---\n\n${jsonInstruction()}`);
  for (let attempt = 0; ; attempt++) {
    let problem: string;
    try {
      const data = extract(r);
      const required = (schema as { required?: string[] } | undefined)?.required ?? [];
      const missing = required.filter((k) => !data || typeof data !== "object" || !(k in (data as object)));
      problem = missing.length ? `缺少字段 ${missing.join(", ")}` : (validate?.(data) ?? "");
      if (!problem) return { data, result: r };
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
    if (attempt >= retries) throw new AgyError(`JSON 不可用（${problem}）：${r.text.slice(0, 300)}`);
    r = await ask(again(problem), r.conversationId);
  }
}

/** 多轮对话：同一个 system，自动带上 conversationId。 */
export class Chat {
  conversationId?: string;
  last?: Result;
  constructor(private opts: Omit<Options, "conversationId"> = {}, conversationId?: string) {
    this.conversationId = conversationId;
  }
  async send(prompt: string): Promise<string> {
    this.last = await generate(prompt, { ...this.opts, conversationId: this.conversationId });
    this.conversationId = this.last.conversationId;
    return this.last.text;
  }
}
