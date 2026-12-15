// Helpers scripts/screenshots.sh injects into the bb page through agent-browser eval.
window.__ir = {
  reply() {
    return [...document.querySelectorAll("[data-markdown-preview]")]
      .filter((el) => el.textContent.includes("Question for you"))
      .pop();
  },
  composer() {
    return document.querySelector("[data-app-composer]");
  },
  // Left edge of the thread pane, right of bb's navigation rail.
  paneLeft() {
    const pane = this.composer()?.closest(".thread-scrollbar");
    return pane ? Math.ceil(pane.getBoundingClientRect().left) : 0;
  },
  // Viewport points at the start and end of a passage of the reply.
  passage(needle) {
    const walker = document.createTreeWalker(this.reply(), NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode()); ) {
      const i = node.data.indexOf(needle);
      if (i < 0) continue;
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + needle.length);
      const rects = [...range.getClientRects()];
      const a = rects[0];
      const b = rects[rects.length - 1];
      return [a.left + 1, a.top + a.height / 2, b.right - 1, b.top + b.height / 2].map(Math.round).join(" ");
    }
    throw new Error("passage not found: " + needle);
  },
  // Center of the composer pill whose label starts like the passage.
  pill(needle) {
    const els = [...this.composer().querySelectorAll("*")].filter(
      (el) => el.children.length === 0 && el.textContent.trim().startsWith(needle.slice(0, 12)),
    );
    if (!els.length) throw new Error("pill not found: " + needle);
    const r = els[0].getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2].map(Math.round).join(" ");
  },
  // Focus the composer with the caret after its last pill.
  caretToEnd() {
    const editor = this.composer().querySelector('[contenteditable="true"]');
    editor.focus();
    const selection = getSelection();
    selection.selectAllChildren(editor);
    selection.collapseToEnd();
    return "ok";
  },
  top(name) {
    return Math.round(this[name]().getBoundingClientRect().top);
  },
  bottom(name) {
    return Math.round(this[name]().getBoundingClientRect().bottom);
  },
  // A transparent frame over the region to capture; agent-browser screenshots it.
  frame(top, bottom) {
    let el = document.getElementById("__ir_frame");
    if (!el) {
      el = document.createElement("div");
      el.id = "__ir_frame";
      el.style.cssText = "position:fixed;pointer-events:none;z-index:2147483647;";
      document.body.appendChild(el);
    }
    const left = this.paneLeft();
    Object.assign(el.style, {
      left: left + "px",
      width: innerWidth - left + "px",
      top: Math.max(0, top) + "px",
      height: Math.min(innerHeight, bottom) - Math.max(0, top) + "px",
    });
    return "ok";
  },
};
"ok";
