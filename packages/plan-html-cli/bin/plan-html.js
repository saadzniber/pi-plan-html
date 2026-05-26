#!/usr/bin/env node
// plan-html CLI — render plan-json files into commentable HTML pages.
//
// Usage:
//   plan-html render   <plan.json> [--open] [--out <file>]
//   plan-html validate <plan.json>
//   plan-html extract  <input.md|-> [--out <plan.json>]
//   plan-html --help
//
// `extract` pulls a ```plan-json``` fenced block out of any text input
// (an LLM transcript, a markdown file). Useful when an agent emits the
// plan inside a longer message — pipe the message through `extract`
// then `render`.
//
// `validate` checks every step.diagram for mermaid syntax errors without
// rendering. Exits non-zero on errors. Use in CI or in the SKILL.md
// authoring loop so the agent never ships a broken diagram.

import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { platform } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	DEFAULT_DESIGN_SYSTEM_DIR,
	normalizePlan,
	renderPlanHtml,
} from "../src/render.js";
import { validatePlan, formatValidation } from "../src/validate.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = JSON.parse(readFileSync(join(HERE, "..", "package.json"), "utf8"));

const HELP = `plan-html v${PKG.version}

Render plan-json into commentable HTML pages.

Usage:
  plan-html render   <plan.json> [--open] [--out <file>]
  plan-html validate <plan.json>
  plan-html extract  <input.md|-> [--out <plan.json>]
  plan-html --help
  plan-html --version

Options:
  --open            Open the rendered HTML in the default browser.
  --out <path>      Write to <path> instead of <input>.html / <input>.plan.json.

Examples:
  plan-html render examples/plan.json --open
  plan-html validate examples/plan.json
  cat transcript.md | plan-html extract - --out plan.json && plan-html render plan.json --open
`;

function parseArgs(argv) {
	const args = { _: [], flags: {} };
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === "--help" || a === "-h") args.flags.help = true;
		else if (a === "--version" || a === "-v") args.flags.version = true;
		else if (a === "--open") args.flags.open = true;
		else if (a === "--out") args.flags.out = argv[++i];
		else if (a.startsWith("--")) {
			console.error(`unknown flag: ${a}`);
			process.exit(2);
		} else args._.push(a);
	}
	return args;
}

function openInBrowser(target) {
	const plat = platform();
	let cmd, cmdArgs;
	if (plat === "darwin") { cmd = "open"; cmdArgs = [target]; }
	else if (plat === "win32") { cmd = "cmd"; cmdArgs = ["/c", "start", "", target]; }
	else { cmd = "xdg-open"; cmdArgs = [target]; }
	try { execFile(cmd, cmdArgs, () => {}); } catch {}
}

function readStdin() {
	return new Promise((res, rej) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (c) => { data += c; });
		process.stdin.on("end", () => res(data));
		process.stdin.on("error", rej);
	});
}

const PLAN_FENCE_RE = /```(?:plan-json|json)\s*\n([\s\S]*?)\n```/i;

function extractPlanJson(text) {
	const m = text.match(PLAN_FENCE_RE);
	if (!m) return null;
	try { return JSON.parse(m[1]); } catch { return null; }
}

// Given a path like /foo/bar/2026-05-26-add-auth-v3.json, infer the base
// ("2026-05-26-add-auth") and current version (3).
function inferBaseVersion(inputPath) {
	const fname = inputPath.split(/[\\/]/).pop();
	const m = fname.match(/^(.*)-v(\d+)\.json$/i);
	if (!m) return { base: fname.replace(/\.json$/i, ""), version: 1 };
	return { base: m[1], version: parseInt(m[2], 10) };
}

// Look for <dir>/<base>-v<version-1>.json and return the parsed plan, or null.
function loadPreviousVersion(inputPath, base, version) {
	if (version <= 1) return null;
	const dir = dirname(inputPath);
	const prevPath = join(dir, `${base}-v${version - 1}.json`);
	if (!existsSync(prevPath)) return null;
	try { return JSON.parse(readFileSync(prevPath, "utf8")); }
	catch { return null; }
}

async function cmdRender(args) {
	const input = args._[1];
	if (!input) { console.error("render: missing <plan.json>"); process.exit(2); }
	const inputPath = resolve(input);
	if (!existsSync(inputPath)) {
		console.error(`render: not found: ${inputPath}`);
		process.exit(1);
	}

	const raw = JSON.parse(readFileSync(inputPath, "utf8"));
	const plan = normalizePlan(raw);

	const { base, version } = inferBaseVersion(inputPath);
	const previousPlanRaw = loadPreviousVersion(inputPath, base, version);
	const previousPlan = previousPlanRaw ? normalizePlan(previousPlanRaw) : null;

	const outputPath =
		args.flags.out
			? resolve(args.flags.out)
			: inputPath.replace(/\.json$/i, "") + ".html";

	// Use a path relative to the output HTML so the page works as a file:// URL.
	const assetBase = relative(dirname(outputPath), DEFAULT_DESIGN_SYSTEM_DIR)
		.split(/[\\/]/)
		.join("/") || ".";

	const html = renderPlanHtml(plan, {
		planId: inputPath.split(/[\\/]/).pop().replace(/\.json$/i, ""),
		version,
		assetBase,
		cwd: process.cwd(),
		previousPlan,
		previousVersion: previousPlan ? version - 1 : null,
	});

	writeFileSync(outputPath, html, "utf8");
	console.log(outputPath);

	if (args.flags.open) openInBrowser(outputPath);
}

async function cmdExtract(args) {
	const input = args._[1];
	if (!input) { console.error("extract: missing <input> (use '-' for stdin)"); process.exit(2); }

	const text = input === "-" ? await readStdin() : readFileSync(resolve(input), "utf8");
	const plan = extractPlanJson(text);
	if (!plan) {
		console.error("extract: no ```plan-json``` fence found");
		process.exit(1);
	}

	const out =
		args.flags.out
			? resolve(args.flags.out)
			: input === "-"
				? null
				: resolve(input).replace(/\.[^./]+$/, "") + ".plan.json";

	const serialized = JSON.stringify(plan, null, 2);
	if (out) {
		writeFileSync(out, serialized, "utf8");
		console.log(out);
	} else {
		process.stdout.write(serialized + "\n");
	}
}

async function cmdValidate(args) {
	const input = args._[1];
	if (!input) { console.error("validate: missing <plan.json>"); process.exit(2); }
	const inputPath = resolve(input);
	if (!existsSync(inputPath)) {
		console.error(`validate: not found: ${inputPath}`);
		process.exit(1);
	}
	let raw;
	try { raw = JSON.parse(readFileSync(inputPath, "utf8")); }
	catch (err) {
		console.error(`validate: ${input} is not valid JSON: ${err.message}`);
		process.exit(1);
	}
	const plan = normalizePlan(raw);
	const result = validatePlan(plan);
	console.log(formatValidation(result));
	if (!result.ok) process.exit(1);
}

async function main() {
	const args = parseArgs(process.argv.slice(2));
	if (args.flags.version) { console.log(PKG.version); return; }
	if (args.flags.help || !args._[0]) { console.log(HELP); return; }

	const cmd = args._[0];
	if (cmd === "render") return cmdRender(args);
	if (cmd === "validate") return cmdValidate(args);
	if (cmd === "extract") return cmdExtract(args);

	console.error(`unknown command: ${cmd}`);
	console.error(HELP);
	process.exit(2);
}

main().catch((err) => {
	console.error(err && err.stack ? err.stack : err);
	process.exit(1);
});
