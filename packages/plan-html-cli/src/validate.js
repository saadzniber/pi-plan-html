// Lightweight Mermaid syntax validator.
//
// This is NOT a full mermaid parser — it catches the most common
// model-authored errors without pulling in mermaid's 3 MB bundle or
// the 11 MB @mermaid-js/parser package.
//
// What it checks (cheap, high-signal):
//   1. First non-empty line declares a known diagram type
//   2. For sequenceDiagram: arrow syntax on each interaction line
//
// We deliberately don't try to balance brackets / parens — many mermaid
// types (erDiagram, stateDiagram) use unbalanced punctuation in their
// grammar and the false-positive rate is too high. The browser-side
// try/catch in runtime.js handles everything this misses.

const KNOWN_TYPES = [
	"flowchart",
	"graph",
	"sequenceDiagram",
	"classDiagram",
	"stateDiagram",
	"stateDiagram-v2",
	"erDiagram",
	"gantt",
	"pie",
	"journey",
	"gitGraph",
	"requirementDiagram",
	"mindmap",
	"timeline",
	"quadrantChart",
	"sankey",
	"sankey-beta",
	"C4Context",
	"C4Container",
	"C4Component",
];

// Each entry is the literal arrow string mermaid accepts in sequenceDiagram.
const VALID_SEQ_ARROWS = [
	"->>", "-->>", "->", "-->",
	"-x", "--x", "-)", "--)",
	"<<-", "<<--", "<-", "<--",
];

// Sorted longest-first so we match e.g. `->>` before `->`.
const SEQ_ARROW_RE = new RegExp(
	"(" + [...VALID_SEQ_ARROWS]
		.sort((a, b) => b.length - a.length)
		.map((s) => s.replace(/[-\\^$*+?.()|[\]{}]/g, "\\$&"))
		.join("|") + ")"
);

// Detect a line that looks like an interaction (identifier ARROW identifier).
// We require an arrow-ish char run between two word-ish tokens.
const SEQ_INTERACTION_RE = /^[\s]*[A-Za-z0-9_]+\s*([-<>x()][-<>x()]*[-<>x()])\s*[A-Za-z0-9_]/;

const SEQ_KEYWORDS = /^\s*(participant|actor|note|loop|alt|else|opt|par|and|critical|break|rect|end|activate|deactivate|autonumber|title|sequenceDiagram|box|link|links|properties|details|create|destroy)\b/i;

function firstNonEmptyLine(src) {
	for (const line of src.split("\n")) {
		const t = line.trim();
		if (t) return t;
	}
	return "";
}

function checkSequenceArrows(src) {
	const errors = [];
	const lines = src.split("\n");
	for (let i = 0; i < lines.length; i++) {
		const raw = lines[i];
		const line = raw.trim();
		if (!line || line.startsWith("%%")) continue;
		if (SEQ_KEYWORDS.test(line)) continue;

		const m = line.match(SEQ_INTERACTION_RE);
		if (!m) continue;

		// Find the actual arrow substring — longest match wins.
		const candidate = m[1];
		const arrow = VALID_SEQ_ARROWS
			.sort((a, b) => b.length - a.length)
			.find((a) => candidate.includes(a));

		if (!arrow) {
			// Could not pick a valid arrow out of the candidate run.
			errors.push({
				line: i + 1,
				col: raw.indexOf(candidate) + 1,
				message:
					`Could not parse sequence arrow '${candidate}'. ` +
					`Valid arrows: ${VALID_SEQ_ARROWS.join(", ")}.`,
			});
		}
	}
	return errors;
}

/**
 * Validate a single diagram source string.
 * Returns an array of { line, col?, message } errors. Empty array = valid.
 */
export function validateDiagram(src) {
	if (typeof src !== "string" || !src.trim()) return [];

	const first = firstNonEmptyLine(src);
	// Take first word; allow `flowchart LR` style modifiers afterwards.
	const firstWord = first.split(/\s+/)[0];

	if (!KNOWN_TYPES.includes(firstWord)) {
		return [{
			line: 1,
			message:
				`Diagram must start with a recognized type. Got '${firstWord}'. ` +
				`Expected one of: ${KNOWN_TYPES.slice(0, 8).join(", ")}…`,
		}];
	}

	if (firstWord === "sequenceDiagram") {
		return checkSequenceArrows(src);
	}

	return [];
}

/**
 * Validate every diagram in a plan. Returns { ok, errors }.
 */
export function validatePlan(plan) {
	const out = { ok: true, errors: [] };
	(plan.steps || []).forEach((step, i) => {
		if (!step.diagram) return;
		const errors = validateDiagram(step.diagram);
		if (errors.length) {
			out.ok = false;
			out.errors.push({
				stepKey: step.key || `step-${i}`,
				stepTitle: step.title || `Step ${i + 1}`,
				stepIndex: i,
				errors,
			});
		}
	});
	return out;
}

/**
 * Format a validation result for terminal output.
 */
export function formatValidation(result) {
	if (result.ok) return "✓ All diagrams parse OK.";
	const lines = [];
	lines.push(`✗ ${result.errors.length} diagram${result.errors.length === 1 ? "" : "s"} failed validation:\n`);
	result.errors.forEach((e) => {
		lines.push(`  step ${e.stepIndex + 1} · ${e.stepKey} — ${e.stepTitle}`);
		e.errors.forEach((err) => {
			const loc = err.col != null ? `${err.line}:${err.col}` : `${err.line}`;
			lines.push(`    line ${loc}: ${err.message}`);
		});
		lines.push("");
	});
	return lines.join("\n");
}
