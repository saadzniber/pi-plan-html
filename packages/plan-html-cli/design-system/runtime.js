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
    const block = section.querySelector(".plan-comments");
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
    const btn = section.querySelector(".comment-btn");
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

    // The comment block is added once
    if (!section.querySelector(".plan-comments")) {
      const block = document.createElement("div");
      block.className = "plan-comments";
      block.innerHTML = `
        <ul class="plan-comments__list"></ul>
        <form class="plan-comments__form" data-step-key="${key}">
          <textarea placeholder="Add a comment to this section…" rows="2"></textarea>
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

    const btn = section.querySelector(".comment-btn");
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const block = section.querySelector(".plan-comments");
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
    (meta.steps || []).forEach((step, idx) => {
      const arr = comments[step.key] || [];
      if (!arr.length) return;
      any = true;
      lines.push(`## Step ${idx + 1} — ${step.title}`);
      arr.forEach(c => lines.push(`- ${c.text.replace(/\n/g, "\n  ")}`));
      lines.push("");
    });
    const general = comments["__general"] || [];
    if (general.length) {
      any = true;
      lines.push(`## General`);
      general.forEach(c => lines.push(`- ${c.text.replace(/\n/g, "\n  ")}`));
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
        window.mermaid.run({ querySelector: ".plan-diagram pre.mermaid, .plan-diagram .mermaid" });
      } catch (e) { /* ignore */ }
    }

    // Sections
    $$(".plan-section").forEach(wireSection);

    // Code copy
    wireCodeCopy();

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
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
