/* Pure-DOM Python syntax highlighter (zero innerHTML, zero external dependencies). */
(function (global) {
  "use strict";

  const PY_KEYWORDS = new Set([
    "False", "None", "True", "and", "as", "assert", "async", "await", "break",
    "class", "continue", "def", "del", "elif", "else", "except", "finally",
    "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal",
    "not", "or", "pass", "raise", "return", "try", "while", "with", "yield",
    "match", "case",
  ]);

  const PY_BUILTINS = new Set([
    "abs", "all", "any", "bin", "bool", "bytearray", "bytes", "chr", "classmethod",
    "complex", "dict", "dir", "divmod", "enumerate", "eval", "filter", "float",
    "frozenset", "getattr", "hasattr", "hash", "hex", "id", "input", "int",
    "isinstance", "issubclass", "iter", "len", "list", "map", "max", "min",
    "next", "object", "oct", "open", "ord", "pow", "print", "property", "range",
    "repr", "reversed", "round", "set", "setattr", "slice", "sorted",
    "staticmethod", "str", "sum", "super", "tuple", "type", "vars", "zip",
    "Exception", "ValueError", "TypeError", "KeyError", "IndexError",
    "AttributeError", "ZeroDivisionError", "RuntimeError", "SyntaxError",
    "FileExistsError", "ModuleNotFoundError", "ImportError", "NameError",
  ]);

  function tokenizePython(code) {
    const tokens = [];
    const len = code.length;
    let i = 0;
    let prevSignificant = null;

    const push = (type, text) => {
      if (!text) return;
      tokens.push({ type, text });
      if (type !== "plain" && type !== "comment") {
        prevSignificant = { type, text };
      }
    };

    while (i < len) {
      const ch = code[i];

      // Newline / whitespace
      if (ch === "\n") {
        tokens.push({ type: "newline", text: "\n" });
        i += 1;
        continue;
      }

      if (ch === " " || ch === "\t" || ch === "\r") {
        let end = i + 1;
        while (end < len && (code[end] === " " || code[end] === "\t" || code[end] === "\r")) {
          end += 1;
        }
        tokens.push({ type: "plain", text: code.slice(i, end) });
        i = end;
        continue;
      }

      // Comments
      if (ch === "#") {
        let end = i + 1;
        while (end < len && code[end] !== "\n") {
          end += 1;
        }
        push("comment", code.slice(i, end));
        i = end;
        continue;
      }

      // Decorators
      if (ch === "@" && (i === 0 || code[i - 1] === "\n" || /^[ \t]+$/.test(code.slice(code.lastIndexOf("\n", i - 1) + 1, i)))) {
        let end = i + 1;
        while (end < len && /[A-Za-z0-9_.]/.test(code[end])) {
          end += 1;
        }
        if (end > i + 1) {
          push("decorator", code.slice(i, end));
          i = end;
          continue;
        }
      }

      // String literals (with optional r/b/f/u prefixes)
      let prefixLen = 0;
      if (/[rbfuRBFU]/.test(ch)) {
        if (i + 1 < len && (code[i + 1] === "'" || code[i + 1] === '"')) {
          prefixLen = 1;
        } else if (
          i + 2 < len &&
          /[rbfuRBFU]/.test(code[i + 1]) &&
          (code[i + 2] === "'" || code[i + 2] === '"')
        ) {
          prefixLen = 2;
        }
      }
      if (ch === "'" || ch === '"' || prefixLen > 0) {
        const quoteStart = i + prefixLen;
        const quote = code[quoteStart];
        const isTriple = code.slice(quoteStart, quoteStart + 3) === quote.repeat(3);
        const delim = isTriple ? quote.repeat(3) : quote;
        let end = quoteStart + delim.length;
        while (end < len) {
          if (code[end] === "\\") {
            end += 2;
            continue;
          }
          if (code.slice(end, end + delim.length) === delim) {
            end += delim.length;
            break;
          }
          if (!isTriple && code[end] === "\n") {
            break;
          }
          end += 1;
        }
        push("string", code.slice(i, Math.min(end, len)));
        i = Math.min(end, len);
        continue;
      }

      // Numbers (hex, bin, oct, float, sci, complex)
      if (/[0-9]/.test(ch) || (ch === "." && i + 1 < len && /[0-9]/.test(code[i + 1]))) {
        let end = i;
        if (ch === "0" && i + 1 < len && /[xXbBoO]/.test(code[i + 1])) {
          end += 2;
          while (end < len && /[0-9a-fA-F_]/.test(code[end])) end += 1;
        } else {
          while (end < len && /[0-9_]/.test(code[end])) end += 1;
          if (end < len && code[end] === ".") {
            end += 1;
            while (end < len && /[0-9_]/.test(code[end])) end += 1;
          }
          if (end < len && (code[end] === "e" || code[end] === "E")) {
            let eEnd = end + 1;
            if (eEnd < len && (code[eEnd] === "+" || code[eEnd] === "-")) eEnd += 1;
            if (eEnd < len && /[0-9]/.test(code[eEnd])) {
              end = eEnd;
              while (end < len && /[0-9_]/.test(code[end])) end += 1;
            }
          }
          if (end < len && (code[end] === "j" || code[end] === "J")) end += 1;
        }
        push("number", code.slice(i, end));
        i = end;
        continue;
      }

      // Identifiers / keywords / builtins / blank placeholder
      if (/[A-Za-z_]/.test(ch)) {
        let end = i + 1;
        while (end < len && /[A-Za-z0-9_]/.test(code[end])) end += 1;
        const word = code.slice(i, end);

        if (/^_{4,}$/.test(word)) {
          push("blank", word);
        } else if (prevSignificant && (prevSignificant.text === "def" || prevSignificant.text === "class")) {
          push("func", word);
        } else if (PY_KEYWORDS.has(word)) {
          push("keyword", word);
        } else if (PY_BUILTINS.has(word) && (!prevSignificant || prevSignificant.text !== ".")) {
          push("builtin", word);
        } else {
          push("plain", word);
        }
        i = end;
        continue;
      }

      // Operators
      const three = code.slice(i, i + 3);
      if (three === "**=" || three === "//=" || three === ">>=" || three === "<<=" || three === "...") {
        push("operator", three);
        i += 3;
        continue;
      }
      const two = code.slice(i, i + 2);
      if (
        two === "==" || two === "!=" || two === "<=" || two === ">=" ||
        two === "**" || two === "//" || two === "->" || two === "+=" ||
        two === "-=" || two === "*=" || two === "/=" || two === "%=" ||
        two === "&=" || two === "|=" || two === "^=" || two === ":=" ||
        two === "<<" || two === ">>"
      ) {
        push("operator", two);
        i += 2;
        continue;
      }

      if ("+-*/%@&|^~=<>!".includes(ch)) {
        push("operator", ch);
      } else {
        push("plain", ch);
      }
      i += 1;
    }

    return tokens;
  }

  function renderCodeLines(container, code, language) {
    const normalized = String(code || "").replace(/\n$/, "");
    const linesTokens = [[]];
    const lang = String(language || "text").toLowerCase();

    if (lang === "python" || lang === "py") {
      const tokens = tokenizePython(normalized);
      for (const tok of tokens) {
        if (tok.type === "newline") {
          linesTokens.push([]);
          continue;
        }
        // Triple-quoted strings or comments may embed newlines
        if (tok.text.includes("\n")) {
          const parts = tok.text.split("\n");
          parts.forEach((part, idx) => {
            if (part) {
              linesTokens[linesTokens.length - 1].push({ type: tok.type, text: part });
            }
            if (idx < parts.length - 1) {
              linesTokens.push([]);
            }
          });
        } else {
          linesTokens[linesTokens.length - 1].push(tok);
        }
      }
    } else {
      normalized.split("\n").forEach((line, idx) => {
        if (idx > 0) linesTokens.push([]);
        linesTokens[linesTokens.length - 1].push({ type: "plain", text: line });
      });
    }

    linesTokens.forEach((lineToks, idx) => {
      const lineEl = document.createElement("div");
      lineEl.className = "code-line";

      const lnEl = document.createElement("span");
      lnEl.className = "code-ln";
      lnEl.setAttribute("aria-hidden", "true");
      lnEl.textContent = String(idx + 1);

      const textEl = document.createElement("span");
      textEl.className = "code-text";

      if (lineToks.length === 0) {
        textEl.textContent = "";
      } else {
        for (const tok of lineToks) {
          if (tok.type === "plain") {
            textEl.appendChild(document.createTextNode(tok.text));
          } else {
            const span = document.createElement("span");
            span.className = "tok-" + tok.type;
            span.textContent = tok.text;
            textEl.appendChild(span);
          }
        }
      }

      lineEl.appendChild(lnEl);
      lineEl.appendChild(textEl);
      container.appendChild(lineEl);
    });
  }

  global.QuizSyntax = { renderCodeLines, tokenizePython };
})(window);
