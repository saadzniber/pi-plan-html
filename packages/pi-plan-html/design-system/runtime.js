/* ============================================================
   plan-design-system / runtime.js
   Browser-side: comments, export, mermaid bootstrap, code copy.
   ============================================================ */

(function () {
  "use strict";

  const meta = window.PLAN_META || {};
  const STORAGE_KEY = "pds.comments." + (meta.planId || "default");
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  // ---------- Persistence ----------
  function loadComments() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  }
  function saveComments(state) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch { /* ignore */ }
  }

  let comments = loadComments(); // { [stepKey]: [{ id, text, ts }] }

  function totalCount() {
    return Object.values(comments).reduce((n, arr) => n + (arr ? arr.length : 0), 0);
  }

  // ---------- Toast ----------
  let toastTimer = null;
  function toast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  // ---------- Comments UI ----------
  function renderCommentBlock(section) {
    const key = section.getAttribute("data-step-key");
    const list = comments[key] || [];
    const block = section.querySelector(":scope > .plan-comments");
    if (!block) return;
    const ul = block.querySelector(".plan-comments__list");
    ul.innerHTML = "";
    list.forEach((c, idx) => {
      const li = document.createElement("li");
      li.className = "plan-comments__item";
      li.innerHTML = `
        <span class="who">#${idx + 1}</span>
        <span class="text"></span>
        <button class="del" type="button" title="Delete">×</button>`;
      li.querySelector(".text").textContent = c.text;
      li.querySelector(".del").addEventListener("click", () => {
        comments[key] = (comments[key] || []).filter(x => x.id !== c.id);
        saveComments(comments);
        renderCommentBlock(section);
        refreshCounts();
      });
      ul.appendChild(li);
    });
    // Button count
    const btn = section.querySelector(":scope > .plan-panel__item-head > .comment-btn, :scope > .plan-section__head .comment-btn, :scope > .comment-btn");
    if (btn) btn.setAttribute("data-count", String(list.length));
  }

  function refreshCounts() {
    const total = totalCount();
    const elDisplay = $("#comment-count-display");
    if (elDisplay) {
      elDisplay.innerHTML = `<strong>${total}</strong> comment${total === 1 ? "" : "s"}`;
    }
    // Toc counts
    $$(".plan-toc__item").forEach(li => {
      const key = li.getAttribute("data-step-key");
      const c = (comments[key] || []).length;
      const count = li.querySelector(".count");
      if (count) count.setAttribute("data-count", String(c));
      if (count) count.textContent = c > 0 ? String(c) : "";
    });
  }

  function wireSection(section) {
    const key = section.getAttribute("data-step-key");
    const isPanelItem = section.classList.contains("plan-panel__item");
    const placeholder = isPanelItem
      ? (section.closest(".plan-panel--risks")
          ? "Comment on this risk — how do you want to mitigate it?"
          : "Answer this question…")
      : "Add a comment to this section…";

    // The comment block is added once
    if (!section.querySelector(":scope > .plan-comments")) {
      const block = document.createElement("div");
      block.className = "plan-comments";
      block.innerHTML = `
        <ul class="plan-comments__list"></ul>
        <form class="plan-comments__form" data-step-key="${key}">
          <textarea placeholder="${placeholder}" rows="2"></textarea>
          <button type="submit">Add</button>
        </form>`;
      section.appendChild(block);

      block.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        const ta = block.querySelector("textarea");
        const text = (ta.value || "").trim();
        if (!text) return;
        const arr = comments[key] || (comments[key] = []);
        arr.push({ id: cryptoId(), text, ts: Date.now() });
        saveComments(comments);
        ta.value = "";
        renderCommentBlock(section);
        refreshCounts();
      });
    }

    const btn = section.querySelector(":scope > .plan-panel__item-head > .comment-btn, :scope > .plan-section__head .comment-btn, :scope > .comment-btn");
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const block = section.querySelector(":scope > .plan-comments");
        block.classList.toggle("open");
        if (block.classList.contains("open")) {
          const ta = block.querySelector("textarea");
          ta && ta.focus();
        }
      });
    }

    renderCommentBlock(section);
  }

  function cryptoId() {
    try {
      return crypto.randomUUID().slice(0, 8);
    } catch {
      return Math.random().toString(36).slice(2, 10);
    }
  }

  // ---------- Show / hide all ----------
  function toggleAll() {
    const anyOpen = $$(".plan-comments.open").length > 0;
    $$(".plan-comments").forEach(b => {
      if (anyOpen) b.classList.remove("open");
      else b.classList.add("open");
    });
    const btn = $("#toggle-all-comments");
    if (btn) btn.textContent = anyOpen ? "Show all" : "Hide all";
  }

  // ---------- Diagram zoom modal ----------
  //
  // Single shared modal. Each .plan-diagram gets a small "Expand" button
  // that pulls the SVG into the modal viewport and lets the user
  // wheel-zoom + drag-pan.
  let diagramModal = null;
  const diagramZoomState = { scale: 1, x: 0, y: 0, dragging: false, lastX: 0, lastY: 0 };

  function ensureDiagramModal() {
    if (diagramModal) return diagramModal;
    const root = document.createElement("div");
    root.className = "diagram-modal";
    root.innerHTML = `
      <div class="diagram-modal__stage" role="dialog" aria-modal="true" aria-label="Diagram fullscreen">
        <div class="diagram-modal__head">
          <span class="diagram-modal__label">diagram</span>
          <span class="spacer"></span>
          <button type="button" class="diagram-modal__btn" data-act="zoom-out">−</button>
          <button type="button" class="diagram-modal__btn" data-act="reset">100%</button>
          <button type="button" class="diagram-modal__btn" data-act="zoom-in">+</button>
          <button type="button" class="diagram-modal__btn diagram-modal__close" data-act="close" aria-label="Close">×</button>
        </div>
        <div class="diagram-modal__viewport">
          <div class="diagram-modal__inner"></div>
          <div class="diagram-modal__hint">scroll to zoom · drag to pan · ESC to close</div>
        </div>
      </div>`;
    document.body.appendChild(root);

    const stage = root.querySelector(".diagram-modal__stage");
    const viewport = root.querySelector(".diagram-modal__viewport");
    const inner = root.querySelector(".diagram-modal__inner");

    function apply() {
      inner.style.transform =
        `translate(${diagramZoomState.x}px, ${diagramZoomState.y}px) scale(${diagramZoomState.scale})`;
      const reset = stage.querySelector('[data-act="reset"]');
      if (reset) reset.textContent = Math.round(diagramZoomState.scale * 100) + "%";
    }

    function setScale(s, cx, cy) {
      const prev = diagramZoomState.scale;
      const next = Math.max(0.3, Math.min(8, s));
      if (next === prev) return;
      // Zoom around point (cx, cy) relative to viewport
      const rect = viewport.getBoundingClientRect();
      const vx = (cx == null ? rect.width / 2 : cx - rect.left);
      const vy = (cy == null ? rect.height / 2 : cy - rect.top);
      diagramZoomState.x = vx - (vx - diagramZoomState.x) * (next / prev);
      diagramZoomState.y = vy - (vy - diagramZoomState.y) * (next / prev);
      diagramZoomState.scale = next;
      apply();
    }

    function reset() {
      diagramZoomState.scale = 1;
      diagramZoomState.x = 0;
      diagramZoomState.y = 0;
      apply();
    }

    viewport.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      setScale(diagramZoomState.scale * factor, e.clientX, e.clientY);
    }, { passive: false });

    viewport.addEventListener("pointerdown", (e) => {
      diagramZoomState.dragging = true;
      diagramZoomState.lastX = e.clientX;
      diagramZoomState.lastY = e.clientY;
      viewport.classList.add("panning");
      viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener("pointermove", (e) => {
      if (!diagramZoomState.dragging) return;
      diagramZoomState.x += e.clientX - diagramZoomState.lastX;
      diagramZoomState.y += e.clientY - diagramZoomState.lastY;
      diagramZoomState.lastX = e.clientX;
      diagramZoomState.lastY = e.clientY;
      apply();
    });
    function endDrag(e) {
      if (!diagramZoomState.dragging) return;
      diagramZoomState.dragging = false;
      viewport.classList.remove("panning");
      try { viewport.releasePointerCapture(e.pointerId); } catch {}
    }
    viewport.addEventListener("pointerup", endDrag);
    viewport.addEventListener("pointercancel", endDrag);
    viewport.addEventListener("pointerleave", endDrag);

    stage.querySelector('[data-act="close"]').addEventListener("click", closeDiagramModal);
    stage.querySelector('[data-act="reset"]').addEventListener("click", reset);
    stage.querySelector('[data-act="zoom-in"]').addEventListener("click",
      () => setScale(diagramZoomState.scale * 1.2));
    stage.querySelector('[data-act="zoom-out"]').addEventListener("click",
      () => setScale(diagramZoomState.scale / 1.2));

    // Click backdrop to close
    root.addEventListener("click", (e) => { if (e.target === root) closeDiagramModal(); });
    document.addEventListener("keydown", (e) => {
      if (root.classList.contains("open") && e.key === "Escape") closeDiagramModal();
    });

    diagramModal = root;
    diagramModal._inner = inner;
    diagramModal._labelEl = root.querySelector(".diagram-modal__label");
    diagramModal._reset = reset;
    return diagramModal;
  }

  function openDiagramModal(svg, label) {
    const modal = ensureDiagramModal();
    modal._inner.innerHTML = "";
    // Clone the SVG so removing the modal doesn't strip it from the source diagram
    const clone = svg.cloneNode(true);
    clone.removeAttribute("style"); // reset any inline width/height
    clone.style.maxWidth = "none";
    clone.style.height = "auto";
    modal._inner.appendChild(clone);
    modal._labelEl.textContent = label || "diagram";
    modal._reset();
    modal.classList.add("open");
  }

  function closeDiagramModal() {
    if (diagramModal) diagramModal.classList.remove("open");
  }

  function wireDiagramZoom() {
    $$(".plan-diagram").forEach((wrap) => {
      if (wrap.dataset.zoomBound) return;
      wrap.dataset.zoomBound = "1";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "plan-diagram__zoom";
      btn.title = "View fullscreen";
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg><span>expand</span>`;
      wrap.appendChild(btn);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const svg = wrap.querySelector("svg");
        if (!svg) return;
        // Find the step title for a friendly label
        const section = wrap.closest(".plan-section");
        const title = section ? (section.querySelector(".plan-section__title") || {}).textContent : "";
        openDiagramModal(svg, title || "diagram");
      });
    });
  }

  // ---------- Code copy buttons ----------
  function wireCodeCopy() {
    $$(".plan-code").forEach(box => {
      const btn = box.querySelector(".plan-code__copy");
      if (!btn || btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", async () => {
        const code = box.querySelector("pre code");
        if (!code) return;
        try {
          await navigator.clipboard.writeText(code.textContent || "");
          btn.classList.add("copied");
          btn.textContent = "copied";
          setTimeout(() => { btn.classList.remove("copied"); btn.textContent = "copy"; }, 1200);
        } catch {
          toast("Copy failed");
        }
      });
    });
  }

  // ---------- Export feedback ----------
  function buildFeedbackMarkdown() {
    const lines = [];
    lines.push(`# Feedback on plan v${meta.version || "?"}`);
    lines.push("");
    lines.push(`_Plan: ${meta.title || "(untitled)"}_`);
    lines.push(`_Generated: ${new Date().toISOString()}_`);
    lines.push("");
    let any = false;
    function pushList(arr) {
      arr.forEach(c => lines.push(`- ${c.text.replace(/\n/g, "\n  ")}`));
    }

    // Steps
    (meta.steps || []).forEach((step, idx) => {
      const arr = comments[step.key] || [];
      if (!arr.length) return;
      any = true;
      lines.push(`## Step ${idx + 1} — ${step.title}`);
      pushList(arr);
      lines.push("");
    });

    // Risks — answers/mitigations
    const risks = meta.risks || [];
    const riskItems = risks
      .map((r, i) => ({ ...r, key: r.key || `risk-${i}`, arr: comments[r.key || `risk-${i}`] || [] }))
      .filter(r => r.arr.length);
    if (riskItems.length) {
      any = true;
      lines.push(`## Risks — mitigations / responses`);
      riskItems.forEach(r => {
        lines.push(`### ${r.text || r.key}`);
        pushList(r.arr);
        lines.push("");
      });
    }

    // Open questions — answers
    const qs = meta.questions || [];
    const qItems = qs
      .map((q, i) => ({ ...q, key: q.key || `question-${i}`, arr: comments[q.key || `question-${i}`] || [] }))
      .filter(q => q.arr.length);
    if (qItems.length) {
      any = true;
      lines.push(`## Open questions — answers`);
      qItems.forEach(q => {
        lines.push(`### ${q.text || q.key}`);
        pushList(q.arr);
        lines.push("");
      });
    }

    const general = comments["__general"] || [];
    if (general.length) {
      any = true;
      lines.push(`## General`);
      pushList(general);
      lines.push("");
    }
    if (!any) lines.push("_(no comments — nothing to feed back)_");
    return lines.join("\n");
  }

  async function postFeedbackToServer(md) {
    const url = (meta && meta.feedbackUrl) || "";
    const token = (meta && meta.feedbackToken) || "";
    const cwd = (meta && meta.cwd) || "";
    if (!url || !cwd) return { ok: false, reason: "no-server" };
    try {
      const ctrl = ("AbortController" in window) ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 2500) : null;
      const r = await fetch(url, {
        method: "POST",
        mode: "cors",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + token,
        },
        body: JSON.stringify({ cwd, markdown: md }),
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (timer) clearTimeout(timer);
      if (!r.ok) {
        let detail = "";
        try { detail = (await r.json()).error || ""; } catch { /* */ }
        return { ok: false, reason: `http-${r.status}`, detail };
      }
      const j = await r.json().catch(() => ({}));
      return { ok: true, path: j.path || ".pi/plans/feedback.md" };
    } catch (err) {
      return { ok: false, reason: "network", detail: String(err && err.message || err) };
    }
  }

  async function exportFeedback() {
    const md = buildFeedbackMarkdown();
    const filename = "feedback.md";

    // 1. Primary path — POST to the local feedback server.
    const r = await postFeedbackToServer(md);
    if (r.ok) {
      toast(`feedback.md saved → ${r.path.replace(meta && meta.cwd ? meta.cwd : "", "")
        .replace(/^\//, "")} · run /iterate in pi`);
      return;
    }

    // 2. Fallback A — File System Access API (Chromium browsers).
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{
            description: "Markdown",
            accept: { "text/markdown": [".md"] }
          }],
        });
        const writable = await handle.createWritable();
        await writable.write(md);
        await writable.close();
        toast("feedback.md saved — run /iterate in pi");
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    // 3. Fallback B — classic download (Safari/Firefox without FS Access).
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast("feedback.md downloaded — drop it in .pi/plans/ (pi not running)");
  }

  // ---------- Mockup iframe auto-resize ----------
  function wireMockupResize() {
    function setHeight(id, h) {
      const iframe = document.querySelector(`iframe[data-mock-id="${CSS.escape(id)}"]`);
      if (!iframe) return;
      const px = Math.max(60, Math.min(4000, Number(h) || 0));
      iframe.style.height = px + "px";
    }
    window.addEventListener("message", (e) => {
      const d = e.data;
      if (!d || typeof d !== "object" || d.type !== "mock-height") return;
      setHeight(d.id, d.h);
    });
    // Nudge each mockup once after the page settles, in case
    // the iframe's load fired before our listener attached.
    window.addEventListener("load", () => {
      $$(".mock-frame__iframe").forEach((iframe) => {
        try {
          iframe.contentWindow &&
            iframe.contentWindow.postMessage({ type: "mock-remeasure" }, "*");
        } catch { /* ignore */ }
      });
    });
  }

  // ---------- Scroll-spy for TOC ----------
  function wireScrollSpy() {
    const sections = $$(".plan-section");
    if (!sections.length || !("IntersectionObserver" in window)) return;
    const tocItems = new Map();
    $$(".plan-toc__item").forEach(li => tocItems.set(li.getAttribute("data-step-key"), li));
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        const key = e.target.getAttribute("data-step-key");
        tocItems.forEach(li => li.classList.remove("plan-toc__item--active"));
        const active = tocItems.get(key);
        if (active) active.classList.add("plan-toc__item--active");
      });
    }, { rootMargin: "-30% 0px -60% 0px", threshold: 0 });
    sections.forEach(s => io.observe(s));
  }

  // ---------- Version diff ----------
  //
  // Toggles a "diff vs v(N-1)" view inside the same page. The previous
  // plan-json is embedded into the page at render time (window.PREVIOUS_PLAN),
  // so this works equally from disk and from the pi feedback server.
  //
  // Diff granularity: per-step (matched by `step.key`), then line-level
  // diff on body text. Reordered keys show a "moved" badge.
  const PLAN_DATA_EL = document.getElementById("plan-data");
  let currentPlan = null;
  try { currentPlan = PLAN_DATA_EL ? JSON.parse(PLAN_DATA_EL.textContent || "null") : null; }
  catch { currentPlan = null; }
  const previousPlan = (typeof window !== "undefined" && window.PREVIOUS_PLAN) || null;

  function lineDiff(oldText, newText) {
    // Simple line-LCS — good enough for prose markdown bodies in plans.
    // Returns an array of { type: "same"|"add"|"del", text }.
    const a = (oldText || "").split("\n");
    const b = (newText || "").split("\n");
    const n = a.length, m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const out = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { out.push({ type: "same", text: a[i] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ type: "del", text: a[i] }); i++; }
      else { out.push({ type: "add", text: b[j] }); j++; }
    }
    while (i < n) { out.push({ type: "del", text: a[i++] }); }
    while (j < m) { out.push({ type: "add", text: b[j++] }); }
    return out;
  }

  function diffBlockHtml(oldText, newText) {
    if (!oldText && !newText) return "";
    const diff = lineDiff(oldText, newText);
    const hasChange = diff.some(d => d.type !== "same");
    if (!hasChange) return "";
    const rows = diff.map(d => {
      const cls = d.type === "add" ? "diff-line diff-line--add"
        : d.type === "del" ? "diff-line diff-line--del"
        : "diff-line diff-line--same";
      const marker = d.type === "add" ? "+" : d.type === "del" ? "−" : " ";
      const safe = (d.text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return `<div class="${cls}"><span class="diff-line__marker">${marker}</span><span class="diff-line__text">${safe}</span></div>`;
    }).join("");
    return `<div class="plan-diff-block">${rows}</div>`;
  }

  function annotateSectionWithDiff(section, oldStep, newStep, status) {
    if (section.dataset.diffAnnotated) return;
    section.dataset.diffAnnotated = "1";

    // Header badge
    const head = section.querySelector(".plan-section__head");
    if (head && !head.querySelector(".diff-badge") && status) {
      const badge = document.createElement("span");
      badge.className = `diff-badge diff-badge--${status.type}`;
      badge.textContent = status.text;
      head.querySelector(".plan-section__actions").insertAdjacentElement("beforebegin", badge);
    }
    section.classList.add("plan-section--diff", "plan-section--diff-" + (status ? status.type : "same"));

    // Body diff (only if we have both versions)
    if (oldStep && newStep) {
      const body = section.querySelector(".plan-section__body");
      const diffHtml = diffBlockHtml(oldStep.body || "", newStep.body || "");
      if (diffHtml) {
        const wrap = document.createElement("div");
        wrap.className = "plan-section__diff";
        wrap.innerHTML = `<div class="plan-section__diff-label">body diff vs v${(window.PLAN_META && window.PLAN_META.previousVersion) || "?"}</div>${diffHtml}`;
        body.appendChild(wrap);
      }
    }
  }

  function renderRemovedStepsPanel(removedSteps) {
    if (!removedSteps.length) return;
    let host = document.querySelector(".plan-body");
    if (!host) return;
    const wrap = document.createElement("section");
    wrap.className = "plan-removed-panel";
    wrap.innerHTML = `<h2 class="plan-removed-panel__title">Removed since v${(window.PLAN_META && window.PLAN_META.previousVersion) || "?"}</h2>` +
      removedSteps.map(s => `<div class="plan-removed-panel__item"><strong>${s.title || s.key}</strong>${s.body ? `<div class="muted">${s.body.split("\n")[0].slice(0, 180)}</div>` : ""}</div>`).join("");
    host.appendChild(wrap);
  }

  let diffMode = false;
  function applyDiff() {
    if (!currentPlan || !previousPlan) return;
    const oldByKey = new Map((previousPlan.steps || []).map(s => [s.key, s]));
    const newByKey = new Map((currentPlan.steps || []).map(s => [s.key, s]));
    const newOrder = (currentPlan.steps || []).map(s => s.key);
    const oldOrder = (previousPlan.steps || []).map(s => s.key);

    (currentPlan.steps || []).forEach((newStep, idx) => {
      const oldStep = oldByKey.get(newStep.key);
      const section = document.getElementById("step-" + newStep.key);
      if (!section) return;
      if (!oldStep) {
        annotateSectionWithDiff(section, null, newStep, { type: "add", text: "new" });
      } else {
        const oldIdx = oldOrder.indexOf(newStep.key);
        if (oldIdx !== idx) {
          annotateSectionWithDiff(section, oldStep, newStep,
            { type: "move", text: `moved from #${oldIdx + 1}` });
        } else if ((oldStep.body || "") !== (newStep.body || "") ||
                   (oldStep.title || "") !== (newStep.title || "")) {
          annotateSectionWithDiff(section, oldStep, newStep,
            { type: "change", text: "changed" });
        } else {
          annotateSectionWithDiff(section, oldStep, newStep, { type: "same", text: "unchanged" });
        }
      }
    });

    const removed = (previousPlan.steps || []).filter(s => !newByKey.has(s.key));
    renderRemovedStepsPanel(removed);

    document.body.classList.add("plan--diff-mode");
  }

  function clearDiff() {
    document.body.classList.remove("plan--diff-mode");
    $$(".plan-section--diff").forEach((sec) => {
      sec.classList.remove("plan-section--diff", "plan-section--diff-add",
        "plan-section--diff-change", "plan-section--diff-move", "plan-section--diff-same");
      delete sec.dataset.diffAnnotated;
      sec.querySelectorAll(".diff-badge, .plan-section__diff").forEach(el => el.remove());
    });
    document.querySelectorAll(".plan-removed-panel").forEach(el => el.remove());
  }

  function toggleDiff() {
    diffMode = !diffMode;
    const btn = $("#toggle-diff");
    if (diffMode) {
      applyDiff();
      if (btn) btn.textContent = `Hide diff`;
    } else {
      clearDiff();
      if (btn) btn.textContent = `Diff vs v${(window.PLAN_META && window.PLAN_META.previousVersion) || "?"}`;
    }
  }

  function wireDiff() {
    const btn = $("#toggle-diff");
    if (!btn) return;
    if (!previousPlan) { btn.hidden = true; return; }
    btn.hidden = false;
    btn.textContent = `Diff vs v${(window.PLAN_META && window.PLAN_META.previousVersion) || "?"}`;
    btn.addEventListener("click", toggleDiff);
  }

  // ---------- Share menu (PDF / Markdown / Rich Text / standalone HTML) ----------
  function planToMarkdown() {
    if (!currentPlan) return "";
    const out = [];
    out.push(`# ${currentPlan.title || "Plan"}`);
    out.push("");
    if (currentPlan.context) { out.push(currentPlan.context); out.push(""); }

    (currentPlan.steps || []).forEach((s, i) => {
      out.push(`## ${i + 1}. ${s.title}`);
      out.push("");
      if (s.body) { out.push(s.body); out.push(""); }
      if (s.files && s.files.length) {
        out.push("**Files**:");
        s.files.forEach(f => out.push(`- \`${f}\``));
        out.push("");
      }
      if (s.callouts && s.callouts.length) {
        s.callouts.forEach(c => {
          out.push(`> **${(c.title || (c.tone || "note")).toUpperCase()}**: ${c.body}`);
        });
        out.push("");
      }
      if (s.code && s.code.length) {
        s.code.forEach(c => {
          out.push("```" + (c.lang || ""));
          out.push(c.source);
          out.push("```");
          out.push("");
        });
      }
      if (s.verification) { out.push(`**Verify**: ${s.verification}`); out.push(""); }

      const cs = comments[s.key] || [];
      if (cs.length) {
        out.push("**Comments**:");
        cs.forEach(c => out.push(`- 💬 ${c.text}`));
        out.push("");
      }
    });

    if (currentPlan.risks && currentPlan.risks.length) {
      out.push("## Risks");
      currentPlan.risks.forEach((r, i) => {
        out.push(`- ${r}`);
        const cs = comments[`risk-${i}`] || [];
        cs.forEach(c => out.push(`  - 💬 ${c.text}`));
      });
      out.push("");
    }
    if (currentPlan.open_questions && currentPlan.open_questions.length) {
      out.push("## Open questions");
      currentPlan.open_questions.forEach((q, i) => {
        out.push(`- ${q}`);
        const cs = comments[`question-${i}`] || [];
        cs.forEach(c => out.push(`  - 💬 ${c.text}`));
      });
      out.push("");
    }

    return out.join("\n");
  }

  async function copyAsMarkdown() {
    try {
      await navigator.clipboard.writeText(planToMarkdown());
      toast("copied as markdown — paste into Google Docs / Notion / Slack");
    } catch {
      toast("clipboard blocked — try the Download HTML option");
    }
  }

  async function copyAsRichText() {
    // Compose a minimal HTML representation that pastes well into rich-text editors.
    const md = planToMarkdown();
    // Use a tiny inline conversion: headings, bold, lists, code fences.
    const html = mdToInlineHtml(md);
    const plain = md;
    try {
      if (window.ClipboardItem) {
        const item = new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        });
        await navigator.clipboard.write([item]);
        toast("copied as rich text — paste into Gmail / Google Docs / Word");
      } else {
        await navigator.clipboard.writeText(plain);
        toast("rich text not supported in this browser — markdown copied instead");
      }
    } catch {
      toast("clipboard blocked — try the Download HTML option");
    }
  }

  function mdToInlineHtml(md) {
    const lines = md.split("\n");
    const out = [];
    let inCode = false;
    let inList = false;
    function closeList() { if (inList) { out.push("</ul>"); inList = false; } }
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith("```")) {
        if (inCode) { out.push("</code></pre>"); inCode = false; }
        else { closeList(); out.push('<pre style="background:#f6f8fa;padding:12px;border-radius:6px;font-family:monospace;font-size:13px"><code>'); inCode = true; }
        continue;
      }
      if (inCode) { out.push(escForHtml(line)); continue; }
      if (/^#\s/.test(line)) { closeList(); out.push(`<h1 style="font-size:24px;font-weight:600">${escForHtml(line.replace(/^#\s/, ""))}</h1>`); continue; }
      if (/^##\s/.test(line)) { closeList(); out.push(`<h2 style="font-size:18px;font-weight:600;margin-top:18px">${escForHtml(line.replace(/^##\s/, ""))}</h2>`); continue; }
      if (/^- /.test(line)) {
        if (!inList) { out.push('<ul style="margin:8px 0 8px 20px">'); inList = true; }
        const itemText = line.replace(/^- /, "");
        out.push(`<li>${inlineMd(itemText)}</li>`);
        continue;
      }
      closeList();
      if (line.trim() === "") { out.push("<br>"); continue; }
      out.push(`<p style="margin:6px 0">${inlineMd(line)}</p>`);
    }
    closeList();
    if (inCode) out.push("</code></pre>");
    return `<div style="font-family:-apple-system,BlinkMacSystemFont,Inter,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.55;color:#222">${out.join("\n")}</div>`;
  }
  function inlineMd(s) {
    let t = escForHtml(s);
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/`([^`]+)`/g, '<code style="background:#f0f1f3;padding:1px 5px;border-radius:4px;font-family:monospace;font-size:0.9em">$1</code>');
    return t;
  }

  async function downloadStandaloneHtml() {
    // Take the current document, inline all external CSS / JS, drop <script src=...>
    // so the file works on a different machine with no network.
    const html = await buildStandaloneHtml();
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safe = (currentPlan && currentPlan.title || "plan")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
    a.href = url;
    a.download = `${safe}-v${(window.PLAN_META && window.PLAN_META.version) || 1}.standalone.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast("standalone HTML downloaded");
  }

  async function buildStandaloneHtml() {
    // Clone the document so we don't disturb the live page.
    const doc = document.cloneNode(true);

    // Inline each <link rel="stylesheet" href="..."> as a <style> block.
    const links = [...doc.querySelectorAll('link[rel="stylesheet"]')];
    for (const link of links) {
      try {
        const r = await fetch(link.href);
        const css = await r.text();
        const style = doc.createElement("style");
        style.textContent = css;
        link.parentNode.replaceChild(style, link);
      } catch { /* leave the link if fetch fails */ }
    }

    // Strip <script src> (mermaid, prism, runtime) — diagrams in the page
    // have already been rendered to SVG. The download is a snapshot, not interactive.
    [...doc.querySelectorAll("script[src]")].forEach(s => s.remove());

    // Strip the iframe srcdoc-based mockups? Leave them — they're self-contained.
    // Strip the action bar so the standalone file doesn't show non-working controls.
    const bar = doc.querySelector(".plan-actionbar");
    if (bar) bar.remove();
    const shareMenu = doc.querySelector(".share-menu");
    if (shareMenu) shareMenu.remove();
    const diagramModal = doc.querySelector(".diagram-modal");
    if (diagramModal) diagramModal.remove();
    // Hide comment buttons too — they don't work without runtime.js.
    [...doc.querySelectorAll(".comment-btn")].forEach(b => b.remove());

    return "<!doctype html>\n" + doc.documentElement.outerHTML;
  }

  function wireShare() {
    const btn = $("#open-share");
    const menu = $("#share-menu");
    if (!btn || !menu) return;
    let open = false;
    function setOpen(v) {
      open = v;
      menu.hidden = !v;
      requestAnimationFrame(() => menu.classList.toggle("open", v));
      btn.setAttribute("aria-expanded", v ? "true" : "false");
    }
    btn.addEventListener("click", () => setOpen(!open));
    document.addEventListener("click", (e) => {
      if (!open) return;
      if (menu.contains(e.target) || btn.contains(e.target)) return;
      setOpen(false);
    });
    menu.addEventListener("click", async (e) => {
      const item = e.target.closest("[data-act]");
      if (!item) return;
      const act = item.dataset.act;
      setOpen(false);
      if (act === "pdf") window.print();
      else if (act === "md") await copyAsMarkdown();
      else if (act === "rtf") await copyAsRichText();
      else if (act === "html") await downloadStandaloneHtml();
    });
  }

  // ---------- Mermaid (with per-diagram error catching) ----------
  function escForHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  async function safeMermaidRun() {
    if (!window.mermaid || typeof window.mermaid.render !== "function") return;
    const nodes = $$(".plan-diagram pre.mermaid, .plan-diagram .mermaid");
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const wrap = node.closest(".plan-diagram");
      const src = (node.textContent || "").trim();
      if (!src) continue;
      const id = "mmd-" + Date.now().toString(36) + "-" + i;
      try {
        const { svg } = await window.mermaid.render(id, src);
        // Replace the <pre> with the rendered SVG, keeping any siblings
        // (like the zoom button we add later).
        node.outerHTML = svg;
      } catch (err) {
        if (!wrap) continue;
        const msg = (err && (err.message || err.str || String(err))) || "Unknown mermaid error";
        wrap.classList.add("plan-diagram--error");
        // Preserve any pre-existing zoom button by stripping just the failed pre.
        node.outerHTML = `
          <div class="plan-diagram-error__head">
            <span aria-hidden="true">⚠</span>
            <span>Diagram syntax error</span>
          </div>
          <div class="plan-diagram-error__msg">${escForHtml(msg).split("\n")[0]}</div>
          <pre class="plan-diagram-error__src">${escForHtml(src)}</pre>`;
      }
    }
  }

  // ---------- Init ----------
  function init() {
    // Mermaid init (if loaded)
    if (window.mermaid && typeof window.mermaid.initialize === "function") {
      try {
        const dark = matchMedia("(prefers-color-scheme: dark)").matches;
        window.mermaid.initialize({
          startOnLoad: false,
          theme: dark ? "dark" : "neutral",
          themeVariables: {
            fontFamily: getComputedStyle(document.documentElement)
              .getPropertyValue("--pds-font-mono").trim() || "monospace",
          },
        });
        // Render each diagram in its own try/catch so a single broken
        // diagram doesn't kill the others. Errors show a styled callout
        // with the parser message + the source.
        safeMermaidRun();
      } catch (e) { /* ignore */ }
    }

    // Sections + panel items (any element with a step key)
    $$("[data-step-key]").forEach(wireSection);

    // Code copy
    wireCodeCopy();

    // Diagram zoom buttons (after mermaid has rendered SVGs)
    wireDiagramZoom();
    // Re-scan after a tick in case mermaid is still painting
    setTimeout(wireDiagramZoom, 400);
    setTimeout(wireDiagramZoom, 1200);

    // Top-level controls
    const exportBtn = $("#export-feedback");
    if (exportBtn) exportBtn.addEventListener("click", exportFeedback);
    const toggleBtn = $("#toggle-all-comments");
    if (toggleBtn) toggleBtn.addEventListener("click", toggleAll);

    // Keyboard shortcut
    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        exportFeedback();
      }
    });

    refreshCounts();
    wireScrollSpy();
    wireMockupResize();
    wireDiff();
    wireShare();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
