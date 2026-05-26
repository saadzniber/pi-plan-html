// Pure renderer extracted from pi-plan-html.
// Takes a PlanDoc + options, returns an HTML string.
// No pi imports — runnable from any Node 18+ context.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
// Default design system: ../../design-system relative to this file
// (i.e. <package-root>/design-system).
export const DEFAULT_DESIGN_SYSTEM_DIR = join(HERE, "..", "design-system");

// ----------------------------------------------------------------
// String / HTML helpers
// ----------------------------------------------------------------

function escHtml(s) {
	return String(s)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

const escAttr = escHtml;

function slugify(s) {
	return (
		String(s)
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, 48) || "section"
	);
}

// ----------------------------------------------------------------
// Tiny markdown renderer
// ----------------------------------------------------------------

function renderMarkdown(src) {
	if (!src) return "";
	const lines = String(src).replace(/\r\n/g, "\n").split("\n");
	const out = [];
	let i = 0;

	function inline(s) {
		let t = escHtml(s);
		t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
		t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
		t = t.replace(/__([^_]+)__/g, "<strong>$1</strong>");
		t = t.replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<em>$2</em>");
		t = t.replace(/(^|[\s(])_([^_\n]+)_/g, "$1<em>$2</em>");
		t = t.replace(
			/\[([^\]]+)\]\(([^)\s]+)\)/g,
			(_m, label, url) =>
				`<a href="${escAttr(String(url))}" target="_blank" rel="noopener">${label}</a>`,
		);
		return t;
	}

	while (i < lines.length) {
		const line = lines[i];
		if (/^\s*$/.test(line)) { i++; continue; }

		const h = line.match(/^(#{1,6})\s+(.*)$/);
		if (h) {
			const level = Math.min(h[1].length, 4) + 2;
			out.push(`<h${level}>${inline(h[2])}</h${level}>`);
			i++;
			continue;
		}

		const fence = line.match(/^```(\w+)?\s*$/);
		if (fence) {
			const lang = fence[1] || "";
			const code = [];
			i++;
			while (i < lines.length && !/^```\s*$/.test(lines[i])) {
				code.push(lines[i]); i++;
			}
			i++;
			out.push(renderCodeBlock({ lang, source: code.join("\n") }));
			continue;
		}

		if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*[-:]+\s*\|/.test(lines[i + 1] || "")) {
			const headers = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
			i += 2;
			const rows = [];
			while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
				rows.push(
					lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()),
				);
				i++;
			}
			out.push("<table><thead><tr>");
			headers.forEach((h) => out.push(`<th>${inline(h)}</th>`));
			out.push("</tr></thead><tbody>");
			rows.forEach((r) => {
				out.push("<tr>");
				r.forEach((c) => out.push(`<td>${inline(c)}</td>`));
				out.push("</tr>");
			});
			out.push("</tbody></table>");
			continue;
		}

		if (/^\s*>/.test(line)) {
			const buf = [];
			while (i < lines.length && /^\s*>/.test(lines[i])) {
				buf.push(lines[i].replace(/^\s*>\s?/, ""));
				i++;
			}
			out.push(`<blockquote>${inline(buf.join(" "))}</blockquote>`);
			continue;
		}

		if (/^\s*[-*+]\s+/.test(line)) {
			const items = [];
			while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
				items.push(lines[i].replace(/^\s*[-*+]\s+/, ""));
				i++;
			}
			out.push("<ul>");
			items.forEach((t) => out.push(`<li>${inline(t)}</li>`));
			out.push("</ul>");
			continue;
		}

		if (/^\s*\d+[.)]\s+/.test(line)) {
			const items = [];
			while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
				items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ""));
				i++;
			}
			out.push("<ol>");
			items.forEach((t) => out.push(`<li>${inline(t)}</li>`));
			out.push("</ol>");
			continue;
		}

		const buf = [line];
		i++;
		while (
			i < lines.length &&
			!/^\s*$/.test(lines[i]) &&
			!/^(#{1,6}\s|```|\s*[-*+]\s|\s*\d+[.)]\s|\s*>|\s*\|)/.test(lines[i])
		) {
			buf.push(lines[i]); i++;
		}
		out.push(`<p>${inline(buf.join(" "))}</p>`);
	}

	return out.join("\n");
}

// ----------------------------------------------------------------
// Component renderers
// ----------------------------------------------------------------

function renderChip(label, tone) {
	const toneClass = tone ? ` pds-chip--${escAttr(tone)}` : "";
	return `<span class="pds-chip${toneClass}">${escHtml(label)}</span>`;
}

function renderHeaderChips(chips) {
	if (!chips || !chips.length) return "";
	return chips.map((c) => renderChip(c.label, c.tone)).join("");
}

function renderFiles(files) {
	if (!files || !files.length) return "";
	return `<div class="plan-files">${files
		.map((f) => `<span class="pds-chip">${escHtml(f)}</span>`)
		.join("")}</div>`;
}

const CALLOUT_ICONS = {
	note: "i",
	warn: "!",
	risk: "!",
	danger: "!",
	ok: "✓",
	success: "✓",
};

function renderCallout(c) {
	const tone = (c.tone || "note").toLowerCase();
	const icon = CALLOUT_ICONS[tone] || "•";
	const title = c.title ? `<strong>${escHtml(c.title)}</strong> ` : "";
	return `<aside class="plan-callout plan-callout--${escAttr(tone)}">
  <span class="plan-callout__icon" aria-hidden="true">${icon}</span>
  <div class="plan-callout__body">${title}${renderMarkdown(c.body)}</div>
</aside>`;
}

function renderCodeBlock(c) {
	const lang = (c.lang || "").toLowerCase();
	const langClass = lang ? ` class="language-${escAttr(lang)}"` : "";
	const label = c.label ? escHtml(c.label) : (lang || "code");
	return `<div class="plan-code">
  <div class="plan-code__head"><span>${label}</span><button type="button" class="plan-code__copy">copy</button></div>
  <pre${langClass}><code${langClass}>${escHtml(c.source)}</code></pre>
</div>`;
}

// ----- Mockup -----

let MOCKUP_PRESET_CACHE = null;
function loadMockupPreset(designSystemDir) {
	if (MOCKUP_PRESET_CACHE != null) return MOCKUP_PRESET_CACHE;
	const p = join(designSystemDir, "vendor", "mockup-preset.css");
	try { MOCKUP_PRESET_CACHE = readFileSync(p, "utf8"); }
	catch { MOCKUP_PRESET_CACHE = ""; }
	return MOCKUP_PRESET_CACHE;
}

function escSrcdoc(s) {
	return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function stripScripts(html) {
	return html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");
}

let MOCK_ID_COUNTER = 0;
function nextMockId() {
	MOCK_ID_COUNTER += 1;
	return `mk${Date.now().toString(36)}${MOCK_ID_COUNTER.toString(36)}`;
}

const MOCK_RESIZE_SCRIPT = `
(function(){
  var id = ${JSON.stringify("__MOCK_ID__")};
  function h(){ return document.documentElement.scrollHeight || document.body.scrollHeight || 0; }
  function post(){ try { parent.postMessage({type:"mock-height", id:id, h:h()}, "*"); } catch(e){} }
  window.addEventListener("load", post);
  window.addEventListener("resize", post);
  if (window.ResizeObserver) {
    try { new ResizeObserver(post).observe(document.body); } catch(e){}
  }
  setTimeout(post, 50);
  setTimeout(post, 250);
  setTimeout(post, 800);
  window.addEventListener("message", function(e){
    if (e && e.data && e.data.type === "mock-remeasure") post();
  });
})();`;

function buildMockSrcdoc(mock, mockId, designSystemDir) {
	const preset = loadMockupPreset(designSystemDir);
	const userCss = (mock.css || "").trim();
	const userHtml = stripScripts(mock.html || "");
	const script = MOCK_RESIZE_SCRIPT.replace("__MOCK_ID__", mockId);
	return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors *;">
<style>${preset}</style>
${userCss ? `<style>${userCss}</style>` : ""}
</head>
<body>
${userHtml}
<script>${script}</script>
</body>
</html>`;
}

function renderMockupString(m) {
	return `<div class="plan-mockup">
  <div class="plan-mockup__label">Mockup</div>
  <pre>${escHtml(m)}</pre>
</div>`;
}

function renderMockupObject(m, designSystemDir) {
	const validFrames = ["window", "browser", "phone", "none"];
	const frame = m.frame || "window";
	const safeFrame = validFrames.includes(frame) ? frame : "window";
	const requested = m.viewport || "auto";
	const viewport =
		requested === "auto" ? (safeFrame === "phone" ? "mobile" : "desktop") : requested;
	const title = m.title || "";
	const mockId = nextMockId();
	const srcdoc = buildMockSrcdoc(m, mockId, designSystemDir);

	let chrome;
	if (safeFrame === "browser") {
		chrome = `<div class="mock-frame__chrome">
      <span class="mock-frame__dots"><span></span><span></span><span></span></span>
      <span class="mock-frame__urlbar">${escHtml(title || "preview")}</span>
    </div>`;
	} else if (safeFrame === "window") {
		chrome = `<div class="mock-frame__chrome">
      <span class="mock-frame__dots"><span></span><span></span><span></span></span>
      <span class="mock-frame__title">${escHtml(title)}</span>
      <span class="mock-frame__dots" aria-hidden="true" style="visibility:hidden"><span></span><span></span><span></span></span>
    </div>`;
	} else if (safeFrame === "phone") {
		chrome = `<div class="mock-frame__chrome"></div>`;
	} else {
		chrome = "";
	}

	return `<figure class="mock-frame mock-frame--${escAttr(safeFrame)}" data-viewport="${escAttr(viewport)}">
  <div class="mock-frame__label">Mockup${title ? ` · ${escHtml(title)}` : ""}</div>
  <div class="mock-frame__shell">
    ${chrome}
    <iframe
      class="mock-frame__iframe"
      data-mock-id="${escAttr(mockId)}"
      sandbox="allow-scripts"
      loading="lazy"
      title="${escAttr(title || "mockup")}"
      srcdoc="${escSrcdoc(srcdoc)}"
    ></iframe>
  </div>
</figure>`;
}

function renderMockup(m, designSystemDir) {
	if (!m) return "";
	if (typeof m === "string") return renderMockupString(m);
	if (typeof m === "object" && typeof m.html === "string") {
		return renderMockupObject(m, designSystemDir);
	}
	return "";
}

function renderDiagram(d) {
	if (!d) return "";
	return `<div class="plan-diagram"><pre class="mermaid">${escHtml(d)}</pre></div>`;
}

function renderStep(step, index, designSystemDir) {
	const num = String(index + 1).padStart(2, "0");
	const bodyHtml = renderMarkdown(step.body || "");
	const files = renderFiles(step.files);
	const callouts = (step.callouts || []).map(renderCallout).join("\n");
	const code = (step.code || []).map(renderCodeBlock).join("\n");
	const mockup = renderMockup(step.mockup, designSystemDir);
	const diagram = renderDiagram(step.diagram);
	const verification = step.verification
		? renderCallout({ tone: "ok", title: "Verify", body: step.verification })
		: "";

	return `<section class="plan-section" id="step-${escAttr(step.key)}" data-step-key="${escAttr(step.key)}">
  <div class="plan-section__head">
    <span class="plan-section__num">${num}</span>
    <h2 class="plan-section__title">${escHtml(step.title)}</h2>
    <span class="plan-section__actions">
      <button type="button" class="comment-btn" data-count="0" title="Add a comment">💬 comment</button>
    </span>
  </div>
  <div class="plan-section__body">
    ${files}
    ${bodyHtml}
    ${callouts}
    ${code}
    ${mockup}
    ${diagram}
    ${verification}
  </div>
</section>`;
}

function renderPanelItems(items, keyPrefix, markerFn) {
	return items
		.map((text, i) => {
			const key = `${keyPrefix}-${i}`;
			return `<li class="plan-panel__item" data-step-key="${escAttr(key)}">
  <div class="plan-panel__item-head">
    <span class="plan-panel__item-marker">${markerFn(i)}</span>
    <div class="plan-panel__item-text">${renderMarkdown(text)}</div>
    <button type="button" class="comment-btn" data-count="0" title="Add a comment / answer">💬 comment</button>
  </div>
</li>`;
		})
		.join("\n");
}

function renderRisks(risks) {
	if (!risks || !risks.length) return "";
	return `<aside class="plan-panel plan-panel--risks">
  <h2 class="plan-panel__title">Risks</h2>
  <ul class="plan-panel__list">
${renderPanelItems(risks, "risk", () => "!")}
  </ul>
</aside>`;
}

function renderOpenQuestions(qs) {
	if (!qs || !qs.length) return "";
	return `<aside class="plan-panel plan-panel--questions">
  <h2 class="plan-panel__title">Open Questions</h2>
  <ul class="plan-panel__list">
${renderPanelItems(qs, "question", () => "?")}
  </ul>
</aside>`;
}

function renderToc(plan) {
	return plan.steps
		.map((s, i) => {
			const n = String(i + 1).padStart(2, "0");
			return `<li class="plan-toc__item" data-step-key="${escAttr(s.key)}">
        <a href="#step-${escAttr(s.key)}">
          <span>${n}. ${escHtml(s.title)}</span>
          <span class="count" data-count="0"></span>
        </a>
      </li>`;
		})
		.join("\n");
}

// ----------------------------------------------------------------
// Top-level
// ----------------------------------------------------------------

/**
 * Normalize a parsed plan-json: ensure required fields, unique step keys.
 */
export function normalizePlan(raw) {
	const data = { ...raw };
	if (typeof data.title !== "string") data.title = "Plan";
	if (typeof data.context !== "string") data.context = "";
	if (!Array.isArray(data.steps)) data.steps = [];
	data.steps.forEach((s, i) => {
		if (typeof s.title !== "string" || !s.title) s.title = `Step ${i + 1}`;
		if (typeof s.key !== "string" || !s.key) s.key = slugify(s.title);
	});
	const seen = new Set();
	data.steps.forEach((s) => {
		let k = s.key;
		let n = 2;
		while (seen.has(k)) k = `${s.key}-${n++}`;
		s.key = k;
		seen.add(k);
	});
	return data;
}

/**
 * Render a normalized PlanDoc to HTML.
 *
 * options:
 *   planId          — unique id for the rendered page (default: derived from title + timestamp)
 *   version         — version number (default: 1)
 *   assetBase       — relative or absolute path used for asset URLs in the page (default: design system dir)
 *   cwd             — repo root, embedded in plan meta (default: process.cwd())
 *   feedbackUrl     — optional feedback server endpoint (CLI omits by default)
 *   feedbackToken   — optional feedback server token
 *   designSystemDir — override path to design-system/ (default: bundled)
 *   previousPlan    — optional PlanDoc of the previous version (embedded so runtime.js
 *                     can power the in-page Diff toggle without a fetch)
 *   previousVersion — number to display for the previous plan (default: version-1)
 */
export function renderPlanHtml(plan, options = {}) {
	const designSystemDir = options.designSystemDir || DEFAULT_DESIGN_SYSTEM_DIR;
	const tplPath = join(designSystemDir, "template.html");
	if (!existsSync(tplPath)) {
		throw new Error(
			`plan-html: design system template not found at ${tplPath}. ` +
				"Did the design-system files get installed?",
		);
	}
	const template = readFileSync(tplPath, "utf8");

	const planId = options.planId || `${slugify(plan.title)}-${Date.now()}`;
	const version = options.version || 1;
	const assetBase = options.assetBase || designSystemDir;
	const cwd = options.cwd || process.cwd();

	const body = plan.steps.map((s, i) => renderStep(s, i, designSystemDir)).join("\n\n");
	const hasPrev = !!(options.previousPlan && typeof options.previousPlan === "object");
	const meta = {
		planId,
		version,
		title: plan.title,
		steps: plan.steps.map((s) => ({ key: s.key, title: s.title })),
		risks: (plan.risks || []).map((text, i) => ({ key: `risk-${i}`, text })),
		questions: (plan.open_questions || []).map((text, i) => ({ key: `question-${i}`, text })),
		cwd,
		feedbackUrl: options.feedbackUrl || "",
		feedbackToken: options.feedbackToken || "",
		hasPrevious: hasPrev,
		previousVersion: hasPrev ? (options.previousVersion ?? Math.max(1, version - 1)) : null,
	};

	return template
		.replace(/\{\{TITLE\}\}/g, escHtml(plan.title))
		.replace(/\{\{VERSION\}\}/g, String(version))
		.replace(/\{\{GENERATED_AT\}\}/g, new Date().toLocaleString())
		.replace(/\{\{CONTEXT\}\}/g, escHtml(plan.context))
		.replace(/\{\{HEADER_CHIPS\}\}/g, renderHeaderChips(plan.header_chips))
		.replace(/\{\{TOC\}\}/g, renderToc(plan))
		.replace(/\{\{BODY\}\}/g, body)
		.replace(/\{\{RISKS\}\}/g, renderRisks(plan.risks))
		.replace(/\{\{OPEN_QUESTIONS\}\}/g, renderOpenQuestions(plan.open_questions))
		.replace(/\{\{PLAN_JSON\}\}/g, JSON.stringify(plan).replace(/</g, "\\u003c"))
		.replace(/\{\{PLAN_META\}\}/g, JSON.stringify(meta).replace(/</g, "\\u003c"))
		.replace(/\{\{PREVIOUS_PLAN\}\}/g, hasPrev
			? JSON.stringify(options.previousPlan).replace(/</g, "\\u003c")
			: "null")
		.replace(/\{\{ASSET_BASE\}\}/g, assetBase);
}
