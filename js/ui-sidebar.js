/* Renders sidebar filter selects, question navigation grid, legend, and footer actions. */
(function (global) {
  "use strict";

  function populateSelect(selectEl, items, selectedValue) {
    selectEl.replaceChildren();
    for (const item of items) {
      const opt = document.createElement("option");
      opt.value = item.value;
      opt.textContent = item.label;
      if (item.value === selectedValue) opt.selected = true;
      selectEl.appendChild(opt);
    }
  }

  function renderFilterControls(els, deck, questionsScope, filters, contextMode) {
    const chapterIdsPresent = new Set(questionsScope.map((q) => q.chapterId));
    const chapterItems = [{ value: "all", label: "Tất cả chương (" + questionsScope.length + ")" }];
    for (const ch of deck.chapters) {
      if (chapterIdsPresent.has(ch.id)) {
        const count = questionsScope.filter((q) => q.chapterId === ch.id).length;
        chapterItems.push({
          value: ch.id,
          label: "Chương " + ch.number + ": " + ch.shortTitle + " (" + count + ")",
        });
      }
    }

    const diffOrder = ["Nhận biết", "Thông hiểu", "Vận dụng", "Vận dụng nâng cao"];
    const diffs = global.QuizFilters.getUniqueValues(questionsScope, "difficulty").sort((a, b) => {
      const ia = diffOrder.indexOf(a);
      const ib = diffOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    const diffItems = [
      { value: "all", label: "Tất cả" },
      ...diffs.map((d) => ({ value: d, label: d })),
    ];

    const types = global.QuizFilters.getUniqueValues(questionsScope, "type");
    const typeItems = [
      { value: "all", label: "Tất cả" },
      ...types.map((t) => ({ value: t, label: t })),
    ];

    let statusItems;
    if (contextMode === "exam-active") {
      // Strictly hide Correct/Wrong statuses during an active exam.
      statusItems = [
        { value: "all", label: "Tất cả" },
        { value: "unanswered", label: "Chưa trả lời" },
        { value: "answered", label: "Đã trả lời" },
        { value: "flagged", label: "Đánh dấu ôn lại" },
      ];
    } else if (contextMode === "exam-review") {
      statusItems = [
        { value: "all", label: "Tất cả" },
        { value: "wrong", label: "Làm sai" },
        { value: "unanswered", label: "Bỏ trống" },
        { value: "correct", label: "Làm đúng" },
        { value: "flagged", label: "Đánh dấu ôn lại" },
      ];
    } else {
      statusItems = [
        { value: "all", label: "Tất cả" },
        { value: "unanswered", label: "Chưa kiểm tra" },
        { value: "pending", label: "Đã chọn (chưa check)" },
        { value: "correct", label: "Đã trả lời đúng" },
        { value: "wrong", label: "Đã trả lời sai" },
        { value: "flagged", label: "Đánh dấu ôn lại" },
      ];
    }

    populateSelect(els.chapter, chapterItems, filters.chapterId);
    populateSelect(els.difficulty, diffItems, filters.difficulty);
    populateSelect(els.type, typeItems, filters.type);
    populateSelect(els.status, statusItems, filters.status);

    // Ensure displayed value stays synced if previous status is unavailable in new mode
    if (!statusItems.some((s) => s.value === filters.status)) {
      els.status.value = "all";
    }
    if (els.search.value !== filters.search) {
      els.search.value = filters.search;
    }

    const hasActiveFilter =
      filters.search.trim() !== "" ||
      filters.chapterId !== "all" ||
      filters.difficulty !== "all" ||
      filters.type !== "all" ||
      filters.status !== "all";
    els.clearBtn.classList.toggle("is-hidden", !hasActiveFilter);
  }

  function createNavCell(question, statusInfo, isCurrent, onSelectQuestion) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nav-cell";
    if (statusInfo.state === "correct") btn.classList.add("is-correct");
    else if (statusInfo.state === "wrong") btn.classList.add("is-wrong");
    else if (statusInfo.state === "selected") btn.classList.add("is-selected");
    if (isCurrent) btn.classList.add("is-current");
    if (statusInfo.flagged) btn.classList.add("is-flagged");

    btn.textContent = String(question.number);
    const labelParts = ["Câu " + question.number];
    if (statusInfo.state === "correct") labelParts.push("đúng");
    else if (statusInfo.state === "wrong") labelParts.push("sai");
    else if (statusInfo.state === "selected") labelParts.push("đã chọn");
    else labelParts.push("chưa làm");
    if (statusInfo.flagged) labelParts.push("đã đánh dấu");
    btn.setAttribute("aria-label", labelParts.join(", "));
    if (isCurrent) btn.setAttribute("aria-current", "true");

    btn.addEventListener("click", () => onSelectQuestion(question.id));
    return btn;
  }

  function renderGrid(container, filteredQuestions, deck, currentQuestionId, groupByChapter, getStatusInfo, onSelectQuestion) {
    container.replaceChildren();

    if (filteredQuestions.length === 0) {
      const empty = document.createElement("p");
      empty.className = "filter-count";
      empty.textContent = "Không có câu hỏi phù hợp bộ lọc.";
      container.appendChild(empty);
      return;
    }

    if (!groupByChapter) {
      const grid = document.createElement("div");
      grid.className = "nav-grid";
      for (const q of filteredQuestions) {
        grid.appendChild(createNavCell(q, getStatusInfo(q), q.id === currentQuestionId, onSelectQuestion));
      }
      container.appendChild(grid);
      return;
    }

    const chapterMap = new Map(deck.chapters.map((ch) => [ch.id, ch]));
    const grouped = new Map();
    for (const q of filteredQuestions) {
      if (!grouped.has(q.chapterId)) grouped.set(q.chapterId, []);
      grouped.get(q.chapterId).push(q);
    }

    for (const [chId, qs] of grouped.entries()) {
      const ch = chapterMap.get(chId);
      const groupEl = document.createElement("div");
      groupEl.className = "nav-chapter-group";

      const head = document.createElement("div");
      head.className = "nav-chapter-heading";

      const headText = document.createElement("span");
      headText.className = "nav-chapter-heading-text";
      headText.textContent = ch ? "Ch." + ch.number + " · " + ch.shortTitle : chId;
      headText.title = ch ? "Chương " + ch.number + ": " + ch.title : chId;

      let doneCount = 0;
      for (const q of qs) {
        const st = getStatusInfo(q).state;
        if (st !== "unanswered") doneCount += 1;
      }

      const mini = document.createElement("span");
      mini.className = "nav-chapter-mini";
      mini.textContent = doneCount + "/" + qs.length;

      head.appendChild(headText);
      head.appendChild(mini);
      groupEl.appendChild(head);

      const grid = document.createElement("div");
      grid.className = "nav-grid";
      for (const q of qs) {
        grid.appendChild(createNavCell(q, getStatusInfo(q), q.id === currentQuestionId, onSelectQuestion));
      }
      groupEl.appendChild(grid);
      container.appendChild(groupEl);
    }
  }

  function renderLegend(container, contextMode) {
    container.replaceChildren();
    const items =
      contextMode === "exam-active"
        ? [
            { cls: "", label: "Chưa trả lời" },
            { cls: "is-selected", label: "Đã trả lời" },
            { cls: "is-flagged", label: "Đánh dấu" },
          ]
        : [
            { cls: "", label: "Chưa làm" },
            { cls: "is-selected", label: "Đã chọn" },
            { cls: "is-correct", label: "Đúng" },
            { cls: "is-wrong", label: "Sai" },
            { cls: "is-flagged", label: "Đánh dấu" },
          ];

    for (const item of items) {
      const span = document.createElement("span");
      span.className = "legend-item";
      const dot = document.createElement("span");
      dot.className = "legend-dot" + (item.cls ? " " + item.cls : "");
      dot.setAttribute("aria-hidden", "true");
      span.appendChild(dot);
      span.appendChild(document.createTextNode(item.label));
      container.appendChild(span);
    }
  }

  function renderFooterActions(container, actions) {
    container.replaceChildren();
    for (const act of actions) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-sm btn-block " + (act.className || "btn-secondary");
      if (act.disabled) btn.disabled = true;
      if (act.icon) {
        const iconWrap = document.createElement("span");
        iconWrap.className = "btn-icon";
        iconWrap.appendChild(global.QuizIcons.createIcon(act.icon));
        btn.appendChild(iconWrap);
      }
      btn.appendChild(document.createTextNode(act.label));
      btn.addEventListener("click", act.onClick);
      container.appendChild(btn);
    }
  }

  global.QuizSidebarUI = {
    renderFilterControls,
    renderGrid,
    renderLegend,
    renderFooterActions,
  };
})(window);
