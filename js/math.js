/* Pure-DOM inline LaTeX math renderer (zero innerHTML, zero external fonts). */
(function (global) {
  "use strict";

  const GREEK_AND_SYMBOLS = {
    alpha: "α",
    beta: "β",
    gamma: "γ",
    delta: "δ",
    epsilon: "ε",
    theta: "θ",
    lambda: "λ",
    mu: "μ",
    pi: "π",
    rho: "ρ",
    sigma: "σ",
    tau: "τ",
    phi: "φ",
    omega: "ω",
    Sigma: "Σ",
    Delta: "Δ",
    Omega: "Ω",
    in: "∈",
    notin: "∉",
    times: "×",
    cdot: "·",
    neq: "≠",
    ne: "≠",
    le: "≤",
    leq: "≤",
    ge: "≥",
    geq: "≥",
    approx: "≈",
    to: "→",
    infty: "∞",
    pm: "±",
    "|": "‖",
    "{": "{",
    "}": "}",
  };

  const BLACKBOARD = {
    R: "ℝ",
    N: "ℕ",
    Z: "ℤ",
    Q: "ℚ",
    C: "ℂ",
  };

  function readBraced(expr, startIdx) {
    if (expr[startIdx] !== "{") return null;
    let depth = 0;
    for (let i = startIdx; i < expr.length; i += 1) {
      if (expr[i] === "\\") {
        i += 1;
        continue;
      }
      if (expr[i] === "{") depth += 1;
      else if (expr[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          return {
            content: expr.slice(startIdx + 1, i),
            nextIdx: i + 1,
          };
        }
      }
    }
    return { content: expr.slice(startIdx + 1), nextIdx: expr.length };
  }

  function readAtom(expr, idx) {
    while (idx < expr.length && expr[idx] === " ") idx += 1;
    if (idx >= expr.length) return null;

    if (expr[idx] === "{") {
      const braced = readBraced(expr, idx);
      const frag = document.createDocumentFragment();
      parseMathInto(frag, braced.content);
      return { node: frag, nextIdx: braced.nextIdx };
    }

    if (expr[idx] === "\\") {
      const next = expr[idx + 1];
      if (!next) return { node: document.createTextNode("\\"), nextIdx: idx + 1 };

      if (!/[A-Za-z]/.test(next)) {
        const sym = GREEK_AND_SYMBOLS[next] || next;
        const span = document.createElement("span");
        span.textContent = sym;
        return { node: span, nextIdx: idx + 2 };
      }

      let end = idx + 1;
      while (end < expr.length && /[A-Za-z]/.test(expr[end])) end += 1;
      const cmd = expr.slice(idx + 1, end);

      if (cmd === "text" || cmd === "mathrm") {
        let j = end;
        while (j < expr.length && expr[j] === " ") j += 1;
        const braced = readBraced(expr, j);
        const span = document.createElement("span");
        span.textContent = braced ? braced.content : "";
        return { node: span, nextIdx: braced ? braced.nextIdx : end };
      }

      if (cmd === "mathbb") {
        let j = end;
        while (j < expr.length && expr[j] === " ") j += 1;
        const braced = readBraced(expr, j);
        const span = document.createElement("span");
        const ch = braced ? braced.content.trim() : "";
        span.textContent = BLACKBOARD[ch] || ch;
        return { node: span, nextIdx: braced ? braced.nextIdx : end };
      }

      if (cmd === "hat" || cmd === "bar") {
        let j = end;
        while (j < expr.length && expr[j] === " ") j += 1;
        const inner = readAtom(expr, j);
        const span = document.createElement("span");
        span.className = cmd === "hat" ? "math-accent-hat" : "math-accent-bar";
        if (inner) span.appendChild(inner.node);
        return { node: span, nextIdx: inner ? inner.nextIdx : end };
      }

      if (cmd === "sum") {
        const wrap = document.createElement("span");
        wrap.className = "math-sum";
        const sym = document.createElement("span");
        sym.className = "math-sum-sym";
        sym.textContent = "∑";
        wrap.appendChild(sym);
        return { node: wrap, nextIdx: end };
      }

      if (cmd === "frac") {
        let j = end;
        while (j < expr.length && expr[j] === " ") j += 1;
        const num = readBraced(expr, j);
        let k = num ? num.nextIdx : j;
        while (k < expr.length && expr[k] === " ") k += 1;
        const den = readBraced(expr, k);
        const span = document.createElement("span");
        span.textContent = "(";
        if (num) parseMathInto(span, num.content);
        span.appendChild(document.createTextNode(")/("));
        if (den) parseMathInto(span, den.content);
        span.appendChild(document.createTextNode(")"));
        return { node: span, nextIdx: den ? den.nextIdx : k };
      }

      if (Object.prototype.hasOwnProperty.call(GREEK_AND_SYMBOLS, cmd)) {
        const sym = GREEK_AND_SYMBOLS[cmd];
        const span = document.createElement("span");
        if (["in", "notin", "times", "cdot", "neq", "ne", "le", "leq", "ge", "geq", "approx", "to"].includes(cmd)) {
          span.className = "math-op";
        }
        span.textContent = sym;
        return { node: span, nextIdx: end };
      }

      return { node: document.createTextNode(cmd), nextIdx: end };
    }

    const ch = expr[idx];
    if (/[A-Za-z]/.test(ch)) {
      const v = document.createElement("var");
      v.textContent = ch;
      return { node: v, nextIdx: idx + 1 };
    }

    if ("=<>+-".includes(ch)) {
      const span = document.createElement("span");
      span.className = "math-op";
      span.textContent = ch === "-" ? "−" : ch;
      return { node: span, nextIdx: idx + 1 };
    }

    return { node: document.createTextNode(ch), nextIdx: idx + 1 };
  }

  function parseMathInto(parent, expr) {
    let i = 0;
    while (i < expr.length) {
      if (expr[i] === " ") {
        i += 1;
        continue;
      }

      if (expr[i] === "_" || expr[i] === "^") {
        const tag = expr[i] === "_" ? "sub" : "sup";
        const arg = readAtom(expr, i + 1);
        const el = document.createElement(tag);
        if (arg) {
          el.appendChild(arg.node);
          i = arg.nextIdx;
        } else {
          i += 1;
        }
        parent.appendChild(el);
        continue;
      }

      const atom = readAtom(expr, i);
      if (!atom) break;
      parent.appendChild(atom.node);
      i = atom.nextIdx;
    }
  }

  function createMathElement(tex) {
    const span = document.createElement("span");
    span.className = "math-inline";
    span.setAttribute("data-tex", tex);
    parseMathInto(span, tex);
    return span;
  }

  global.QuizMath = { createMathElement };
})(window);
