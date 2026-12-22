/* Pure-DOM Markdown renderer (zero innerHTML). Handles code, GFM tables, nested lists, inline code, \$ currency, and LaTeX $...$. */
(function (global) {
  "use strict";

  function copyTextSafe(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "readonly");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error("Copy failed"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function createInlineCodeNode(content) {
    const codeEl = document.createElement("code");
    codeEl.className = "md-inline-code";
    codeEl.textContent = content;

    // Highlight meaningful leading/trailing spaces (e.g. Q10 output options)
    // via CSS pseudo-element so clipboard text remains the real space character.
    if (content.length > 0 && content.startsWith(" ") && content.trim().length > 0) {
      codeEl.classList.add("ws-lead-marker");
      codeEl.setAttribute("title", "Có khoảng trắng ở đầu");
    }
    if (content.length > 0 && content.endsWith(" ") && content.trim().length > 0) {
      codeEl.classList.add("ws-marker");
      codeEl.setAttribute("title", "Có khoảng trắng ở cuối");
    }
    return codeEl;
  }

  function findClosingBacktick(text, startIdx) {
    return text.indexOf("`", startIdx + 1);
  }

  function findClosingDollar(text, startIdx) {
    for (let i = startIdx + 1; i < text.length; i += 1) {
      if (text[i] === "\\") {
        i += 1;
        continue;
      }
      if (text[i] === "$") {
        // Require non-space immediately before closing $
        if (text[i - 1] !== " ") {
          return i;
        }
        return -1;
      }
    }
    return -1;
  }

  function findClosingDelim(text, startIdx, delim) {
    const dLen = delim.length;
    for (let i = startIdx + dLen; i <= text.length - dLen; i += 1) {
      if (text[i] === "`") {
        const endCode = findClosingBacktick(text, i);
        if (endCode !== -1) {
          i = endCode;
          continue;
        }
      }
      if (text.slice(i, i + dLen) === delim) {
        // Avoid matching '**' when searching for single '*'
        if (delim === "*" && (text[i + 1] === "*" || text[i - 1] === "*")) {
          continue;
        }
        return i;
      }
    }
    return -1;
  }

  function renderInline(parent, text) {
    if (!text) return;
    let i = 0;
    let buf = "";

    const flush = () => {
      if (buf) {
        parent.appendChild(document.createTextNode(buf));
        buf = "";
      }
    };

    while (i < text.length) {
      const ch = text[i];

      // 1. Inline code span (highest priority — never interpret $, \, * inside)
      if (ch === "`") {
        const end = findClosingBacktick(text, i);
        if (end !== -1) {
          flush();
          parent.appendChild(createInlineCodeNode(text.slice(i + 1, end)));
          i = end + 1;
          continue;
        }
      }

      // 2. Escaped characters outside code (e.g. \$10 currency in Q86)
      if (ch === "\\" && i + 1 < text.length && "$*_|`\\".includes(text[i + 1])) {
        buf += text[i + 1];
        i += 2;
        continue;
      }

      // 3. Inline LaTeX math $...$
      if (ch === "$" && i + 1 < text.length && text[i + 1] !== " " && text[i + 1] !== "$") {
        const end = findClosingDollar(text, i);
        if (end !== -1) {
          flush();
          const tex = text.slice(i + 1, end);
          parent.appendChild(global.QuizMath.createMathElement(tex));
          i = end + 1;
          continue;
        }
      }

      // 4. Strong **...**
      if (ch === "*" && text[i + 1] === "*") {
        const end = findClosingDelim(text, i, "**");
        if (end > i + 2) {
          flush();
          const strong = document.createElement("strong");
          renderInline(strong, text.slice(i + 2, end));
          parent.appendChild(strong);
          i = end + 2;
          continue;
        }
      }

      // 5. Emphasis *...*
      if (ch === "*" && text[i + 1] !== " " && text[i + 1] !== "*") {
        const end = findClosingDelim(text, i, "*");
        if (end > i + 1) {
          flush();
          const em = document.createElement("em");
          renderInline(em, text.slice(i + 1, end));
          parent.appendChild(em);
          i = end + 1;
          continue;
        }
      }

      buf += ch;
      i += 1;
    }

    flush();
  }

  function splitGfmRow(line) {
    let trimmed = line.trim();
    if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
    if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) trimmed = trimmed.slice(0, -1);

    const cells = [];
    let buf = "";
    for (let i = 0; i < trimmed.length; i += 1) {
      if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
        buf += "|";
        i += 1;
        continue;
      }
      if (trimmed[i] === "|") {
        cells.push(buf.trim());
        buf = "";
        continue;
      }
      buf += trimmed[i];
    }
    cells.push(buf.trim());
    return cells;
  }

  function isTableSeparator(line) {
    return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line.trim());
  }

  function createCodeBlockElement(code, language, options) {
    const wrapDefault = Boolean(options && options.codeWrap);
    const onToggleWrap = options && options.onToggleWrap;
    const onCopy = options && options.onCopy;

    const block = document.createElement("div");
    block.className = "code-block" + (wrapDefault ? " is-wrapped" : "");

    const head = document.createElement("div");
    head.className = "code-header";

    const langBadge = document.createElement("span");
    langBadge.className = "code-lang";
    langBadge.textContent = language || "text";

    const actions = document.createElement("div");
    actions.className = "code-actions";

    const wrapBtn = document.createElement("button");
    wrapBtn.type = "button";
    wrapBtn.className = "code-tool-btn" + (wrapDefault ? " is-active" : "");
    wrapBtn.setAttribute("aria-pressed", String(wrapDefault));
    wrapBtn.appendChild(global.QuizIcons.createIcon("wrap"));
    const wrapLbl = document.createElement("span");
    wrapLbl.textContent = "Wrap";
    wrapBtn.appendChild(wrapLbl);
    wrapBtn.addEventListener("click", () => {
      const next = !block.classList.contains("is-wrapped");
      block.classList.toggle("is-wrapped", next);
      wrapBtn.classList.toggle("is-active", next);
      wrapBtn.setAttribute("aria-pressed", String(next));
      if (typeof onToggleWrap === "function") onToggleWrap(next);
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "code-tool-btn";
    const copyIconWrap = document.createElement("span");
    copyIconWrap.className = "btn-icon";
    copyIconWrap.appendChild(global.QuizIcons.createIcon("copy"));
    const copyLbl = document.createElement("span");
    copyLbl.textContent = "Sao chép";
    copyBtn.appendChild(copyIconWrap);
    copyBtn.appendChild(copyLbl);
    copyBtn.addEventListener("click", () => {
      copyTextSafe(code.replace(/\n$/, ""))
        .then(() => {
          copyIconWrap.replaceChildren(global.QuizIcons.createIcon("check"));
          copyLbl.textContent = "Đã chép";
          if (typeof onCopy === "function") onCopy();
          setTimeout(() => {
            copyIconWrap.replaceChildren(global.QuizIcons.createIcon("copy"));
            copyLbl.textContent = "Sao chép";
          }, 1500);
        })
        .catch(() => {
          copyLbl.textContent = "Lỗi chép";
        });
    });

    actions.appendChild(wrapBtn);
    actions.appendChild(copyBtn);
    head.appendChild(langBadge);
    head.appendChild(actions);

    const scroll = document.createElement("div");
    scroll.className = "code-scroll";

    const pre = document.createElement("pre");
    pre.className = "code-pre";
    const codeEl = document.createElement("code");
    global.QuizSyntax.renderCodeLines(codeEl, code, language);
    pre.appendChild(codeEl);
    scroll.appendChild(pre);

    block.appendChild(head);
    block.appendChild(scroll);
    return block;
  }

  function createTableElement(headers, rows, alignments) {
    const wrap = document.createElement("div");
    wrap.className = "md-table-wrap";
    const table = document.createElement("table");
    table.className = "md-table";

    const thead = document.createElement("thead");
    const trHead = document.createElement("tr");
    headers.forEach((cell, idx) => {
      const th = document.createElement("th");
      if (alignments && alignments[idx] === "right") th.className = "is-right";
      renderInline(th, cell);
      trHead.appendChild(th);
    });
    thead.appendChild(trHead);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    rows.forEach((row) => {
      const tr = document.createElement("tr");
      headers.forEach((_, idx) => {
        const td = document.createElement("td");
        if (alignments && alignments[idx] === "right") td.className = "is-right";
        renderInline(td, row[idx] !== undefined ? row[idx] : "");
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function parseListMarker(line) {
    const match = line.match(/^(\s*)(-|\*|\d+\.)\s+(.*)$/);
    if (!match) return null;
    return {
      indent: match[1].length,
      ordered: /\d+\./.test(match[2]),
      text: match[3],
    };
  }

  function buildListElement(lines, startIdx, baseIndent) {
    const first = parseListMarker(lines[startIdx]);
    const listEl = document.createElement(first.ordered ? "ol" : "ul");
    let i = startIdx;

    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        i += 1;
        continue;
      }
      const marker = parseListMarker(line);
      if (!marker || marker.indent < baseIndent) break;
      if (marker.indent > baseIndent) {
        const nested = buildListElement(lines, i, marker.indent);
        const lastLi = listEl.lastElementChild;
        if (lastLi) {
          lastLi.appendChild(nested.element);
        } else {
          listEl.appendChild(nested.element);
        }
        i = nested.nextIdx;
        continue;
      }
      if (marker.ordered !== first.ordered) break;

      const li = document.createElement("li");
      renderInline(li, marker.text);
      listEl.appendChild(li);
      i += 1;

      // Consume any indented continuation or nested list lines
      while (i < lines.length) {
        if (!lines[i].trim()) {
          // Stop if next non-empty line isn't nested
          let peek = i + 1;
          while (peek < lines.length && !lines[peek].trim()) peek += 1;
          const nextMarker = peek < lines.length ? parseListMarker(lines[peek]) : null;
          if (!nextMarker || nextMarker.indent <= baseIndent) break;
          i = peek;
          continue;
        }
        const nextMarker = parseListMarker(lines[i]);
        if (nextMarker) {
          if (nextMarker.indent > baseIndent) {
            const nested = buildListElement(lines, i, nextMarker.indent);
            li.appendChild(nested.element);
            i = nested.nextIdx;
            continue;
          }
          break;
        }
        const contIndent = lines[i].match(/^(\s*)/)[1].length;
        if (contIndent > baseIndent) {
          li.appendChild(document.createTextNode(" "));
          renderInline(li, lines[i].trim());
          i += 1;
          continue;
        }
        break;
      }
    }

    return { element: listEl, nextIdx: i };
  }

  function renderBlocks(container, markdown, options) {
    const text = String(markdown || "");
    if (!text.trim()) return;
    const lines = text.split(/\r?\n/);
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (!line.trim()) {
        i += 1;
        continue;
      }

      // Fenced code block
      const fenceMatch = line.match(/^```([^\s`]*)\s*$/);
      if (fenceMatch) {
        const lang = fenceMatch[1] || "text";
        const codeLines = [];
        i += 1;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i += 1;
        }
        if (i < lines.length) i += 1;
        container.appendChild(
          createCodeBlockElement(codeLines.join("\n"), lang, options)
        );
        continue;
      }

      // GFM Table
      if (
        line.trim().startsWith("|") &&
        i + 1 < lines.length &&
        isTableSeparator(lines[i + 1])
      ) {
        const headers = splitGfmRow(line);
        const sepCells = splitGfmRow(lines[i + 1]);
        const alignments = sepCells.map((cell) => {
          const c = cell.trim();
          if (c.endsWith(":") && !c.startsWith(":")) return "right";
          return "left";
        });
        const rows = [];
        i += 2;
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          rows.push(splitGfmRow(lines[i]));
          i += 1;
        }
        container.appendChild(createTableElement(headers, rows, alignments));
        continue;
      }

      // Lists (unordered or ordered, including nested)
      const listMarker = parseListMarker(line);
      if (listMarker) {
        const built = buildListElement(lines, i, listMarker.indent);
        container.appendChild(built.element);
        i = built.nextIdx;
        continue;
      }

      // Paragraph
      const paraLines = [];
      while (i < lines.length) {
        const cur = lines[i];
        if (!cur.trim()) break;
        if (/^```/.test(cur)) break;
        if (parseListMarker(cur)) break;
        if (
          cur.trim().startsWith("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1])
        ) {
          break;
        }
        paraLines.push(cur);
        i += 1;
      }
      const p = document.createElement("p");
      paraLines.forEach((pLine, idx) => {
        if (idx > 0) p.appendChild(document.createTextNode(" "));
        renderInline(p, pLine.trim());
      });
      container.appendChild(p);
    }
  }

  global.QuizMarkdown = {
    renderBlocks,
    renderInline,
    createTableElement,
    createCodeBlockElement,
    copyTextSafe,
  };
})(window);
