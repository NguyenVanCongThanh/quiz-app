/* Safe SVG icon factory using createElementNS (no innerHTML). */
(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  const ICON_DEFS = {
    menu: [["line", { x1: 4, y1: 6, x2: 20, y2: 6 }], ["line", { x1: 4, y1: 12, x2: 20, y2: 12 }], ["line", { x1: 4, y1: 18, x2: 20, y2: 18 }]],
    close: [["line", { x1: 6, y1: 6, x2: 18, y2: 18 }], ["line", { x1: 18, y1: 6, x2: 6, y2: 18 }]],
    code: [["polyline", { points: "16 18 22 12 16 6" }], ["polyline", { points: "8 6 2 12 8 18" }]],
    book: [["path", { d: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20" }], ["path", { d: "M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" }]],
    clipboard: [["rect", { x: 8, y: 2, width: 8, height: 4, rx: 1 }], ["path", { d: "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" }], ["path", { d: "m9 14 2 2 4-4" }]],
    info: [["circle", { cx: 12, cy: 12, r: 9 }], ["line", { x1: 12, y1: 16, x2: 12, y2: 12 }], ["circle", { cx: 12, cy: 8, r: 0.6, fill: "currentColor" }]],
    sun: [["circle", { cx: 12, cy: 12, r: 4 }], ["line", { x1: 12, y1: 2, x2: 12, y2: 4 }], ["line", { x1: 12, y1: 20, x2: 12, y2: 22 }], ["line", { x1: 4.93, y1: 4.93, x2: 6.34, y2: 6.34 }], ["line", { x1: 17.66, y1: 17.66, x2: 19.07, y2: 19.07 }], ["line", { x1: 2, y1: 12, x2: 4, y2: 12 }], ["line", { x1: 20, y1: 12, x2: 22, y2: 12 }], ["line", { x1: 4.93, y1: 19.07, x2: 6.34, y2: 17.66 }], ["line", { x1: 17.66, y1: 6.34, x2: 19.07, y2: 4.93 }]],
    moon: [["path", { d: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" }]],
    search: [["circle", { cx: 11, cy: 11, r: 7 }], ["line", { x1: 20, y1: 20, x2: 16.2, y2: 16.2 }]],
    flag: [["path", { d: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" }], ["line", { x1: 4, y1: 22, x2: 4, y2: 15 }]],
    check: [["polyline", { points: "20 6 9 17 4 12" }]],
    x: [["line", { x1: 18, y1: 6, x2: 6, y2: 18 }], ["line", { x1: 6, y1: 6, x2: 18, y2: 18 }]],
    copy: [["rect", { x: 9, y: 9, width: 13, height: 13, rx: 2 }], ["path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" }]],
    wrap: [["line", { x1: 3, y1: 6, x2: 21, y2: 6 }], ["path", { d: "M3 12h15a3 3 0 1 1 0 6h-4" }], ["polyline", { points: "16 16 14 18 16 20" }], ["line", { x1: 3, y1: 18, x2: 10, y2: 18 }]],
    arrowLeft: [["line", { x1: 19, y1: 12, x2: 5, y2: 12 }], ["polyline", { points: "12 19 5 12 12 5" }]],
    arrowRight: [["line", { x1: 5, y1: 12, x2: 19, y2: 12 }], ["polyline", { points: "12 5 19 12 12 19" }]],
    clock: [["circle", { cx: 12, cy: 12, r: 9 }], ["polyline", { points: "12 7 12 12 15.5 14" }]],
    refresh: [["path", { d: "M21 12a9 9 0 1 1-2.64-6.36" }], ["polyline", { points: "21 3 21 9 15 9" }]],
  };

  function createIcon(name, options) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", options && options.filled ? "currentColor" : "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("class", "ui-icon" + (options && options.className ? " " + options.className : ""));
    svg.setAttribute("aria-hidden", "true");

    const shapes = ICON_DEFS[name] || [];
    for (const [tag, attrs] of shapes) {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
      svg.appendChild(el);
    }
    return svg;
  }

  global.QuizIcons = { createIcon };
})(window);
