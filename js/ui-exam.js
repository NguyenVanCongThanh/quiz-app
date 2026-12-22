/* Renders Exam Setup and Exam Results views. */
(function (global) {
  "use strict";

  function formatDuration(totalSec) {
    const sec = Math.max(0, Math.floor(totalSec || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h > 0 ? h + ":" + pad(m) + ":" + pad(s) : pad(m) + ":" + pad(s);
  }

  function renderExamSetup(container, deck, draftConfig, callbacks) {
    container.replaceChildren();

    const card = document.createElement("div");
    card.className = "card setup-card";

    const title = document.createElement("h1");
    title.className = "setup-title";
    title.textContent = "Thiết lập bài kiểm tra";

    const desc = document.createElement("p");
    desc.className = "setup-desc";
    desc.textContent =
      "Trong lúc làm bài, đáp án đúng/sai và giải thích sẽ được ẩn hoàn toàn để mô phỏng trải nghiệm thi thật. Kết quả chỉ hiển thị sau khi nộp bài.";

    card.appendChild(title);
    card.appendChild(desc);

    // Chapter selection
    const chHead = document.createElement("div");
    chHead.className = "filter-meta-row";
    const chLabel = document.createElement("span");
    chLabel.className = "filter-label";
    chLabel.textContent = "Phạm vi chương";
    const chToggleAll = document.createElement("button");
    chToggleAll.type = "button";
    chToggleAll.className = "text-btn";
    const allChecked = draftConfig.chapterIds.size === deck.chapters.length;
    chToggleAll.textContent = allChecked ? "Bỏ chọn tất cả" : "Chọn tất cả";
    chHead.appendChild(chLabel);
    chHead.appendChild(chToggleAll);
    card.appendChild(chHead);

    const chList = document.createElement("div");
    chList.className = "chapter-checklist";

    const countInfo = document.createElement("p");
    countInfo.className = "filter-count";

    const computePool = () =>
      deck.questions.filter((q) => {
        if (!draftConfig.chapterIds.has(q.chapterId)) return false;
        if (draftConfig.difficulty !== "all" && q.difficulty !== draftConfig.difficulty) return false;
        return true;
      });

    const updateAvailableCount = () => {
      const pool = computePool();
      const target =
        draftConfig.questionCount === "all"
          ? pool.length
          : Math.min(Number(draftConfig.questionCount), pool.length);
      if (pool.length === 0) {
        countInfo.textContent = "Chưa có câu hỏi phù hợp phạm vi đang chọn.";
      } else if (draftConfig.questionCount !== "all" && pool.length < Number(draftConfig.questionCount)) {
        countInfo.textContent =
          "Có sẵn " +
          pool.length +
          " câu hỏi phù hợp phạm vi. Sẽ tạo đề gồm " +
          target +
          " câu (ít hơn mức " +
          draftConfig.questionCount +
          " câu đã chọn).";
      } else {
        countInfo.textContent =
          "Có sẵn " + pool.length + " câu hỏi phù hợp phạm vi. Sẽ tạo đề gồm " + target + " câu.";
      }
      startBtn.disabled = pool.length === 0;
    };

    for (const ch of deck.chapters) {
      const label = document.createElement("label");
      label.className = "check-pill";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = draftConfig.chapterIds.has(ch.id);
      cb.addEventListener("change", () => {
        if (cb.checked) draftConfig.chapterIds.add(ch.id);
        else draftConfig.chapterIds.delete(ch.id);
        chToggleAll.textContent =
          draftConfig.chapterIds.size === deck.chapters.length ? "Bỏ chọn tất cả" : "Chọn tất cả";
        updateAvailableCount();
      });

      const chCount = deck.questions.filter((q) => q.chapterId === ch.id).length;
      const txt = document.createElement("span");
      txt.textContent = "Ch." + ch.number + ": " + ch.shortTitle + " (" + chCount + ")";
      label.appendChild(cb);
      label.appendChild(txt);
      chList.appendChild(label);
    }

    chToggleAll.addEventListener("click", () => {
      const selectAll = draftConfig.chapterIds.size !== deck.chapters.length;
      if (selectAll) {
        deck.chapters.forEach((ch) => draftConfig.chapterIds.add(ch.id));
      } else {
        draftConfig.chapterIds.clear();
      }
      renderExamSetup(container, deck, draftConfig, callbacks);
    });

    card.appendChild(chList);

    // Controls grid
    const grid = document.createElement("div");
    grid.className = "setup-grid";

    // Difficulty filter
    const diffField = document.createElement("div");
    diffField.className = "setup-field";
    const diffLbl = document.createElement("label");
    diffLbl.setAttribute("for", "exam-setup-diff");
    diffLbl.textContent = "Độ khó";
    const diffSel = document.createElement("select");
    diffSel.id = "exam-setup-diff";
    diffSel.className = "select";
    const diffOpts = ["all", ...global.QuizFilters.getUniqueValues(deck.questions, "difficulty")];
    for (const d of diffOpts) {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d === "all" ? "Tất cả mức độ" : d;
      if (d === draftConfig.difficulty) opt.selected = true;
      diffSel.appendChild(opt);
    }
    diffSel.addEventListener("change", () => {
      draftConfig.difficulty = diffSel.value;
      updateAvailableCount();
    });
    diffField.appendChild(diffLbl);
    diffField.appendChild(diffSel);
    grid.appendChild(diffField);

    // Question count
    const cntField = document.createElement("div");
    cntField.className = "setup-field";
    const cntLbl = document.createElement("label");
    cntLbl.setAttribute("for", "exam-setup-count");
    cntLbl.textContent = "Số lượng câu hỏi";
    const cntSel = document.createElement("select");
    cntSel.id = "exam-setup-count";
    cntSel.className = "select";
    for (const n of [10, 20, 40, 60, "all"]) {
      const opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = n === "all" ? "Toàn bộ câu trong phạm vi" : n + " câu";
      if (String(draftConfig.questionCount) === String(n)) opt.selected = true;
      cntSel.appendChild(opt);
    }
    cntSel.addEventListener("change", () => {
      draftConfig.questionCount = cntSel.value === "all" ? "all" : Number(cntSel.value);
      updateAvailableCount();
    });
    cntField.appendChild(cntLbl);
    cntField.appendChild(cntSel);
    grid.appendChild(cntField);

    // Timer
    const timerField = document.createElement("div");
    timerField.className = "setup-field";
    const timerLbl = document.createElement("label");
    timerLbl.setAttribute("for", "exam-setup-timer");
    timerLbl.textContent = "Giới hạn thời gian";
    const timerSel = document.createElement("select");
    timerSel.id = "exam-setup-timer";
    timerSel.className = "select";
    for (const mins of [0, 15, 30, 45, 60, 90]) {
      const opt = document.createElement("option");
      opt.value = String(mins);
      opt.textContent = mins === 0 ? "Không giới hạn" : mins + " phút";
      if (draftConfig.timerMinutes === mins) opt.selected = true;
      timerSel.appendChild(opt);
    }
    timerSel.addEventListener("change", () => {
      draftConfig.timerMinutes = Number(timerSel.value);
    });
    timerField.appendChild(timerLbl);
    timerField.appendChild(timerSel);
    grid.appendChild(timerField);

    // Shuffle toggle
    const shuffleField = document.createElement("div");
    shuffleField.className = "setup-field";
    const shuffleHeading = document.createElement("label");
    shuffleHeading.textContent = "Thứ tự câu hỏi";
    const shuffleRow = document.createElement("label");
    shuffleRow.className = "toggle-row";
    const shuffleCb = document.createElement("input");
    shuffleCb.type = "checkbox";
    shuffleCb.checked = draftConfig.shuffleQuestions;
    shuffleCb.addEventListener("change", () => {
      draftConfig.shuffleQuestions = shuffleCb.checked;
    });
    const shuffleTxt = document.createElement("span");
    shuffleTxt.textContent = "Xáo trộn câu hỏi (giữ nguyên A–D)";
    shuffleRow.appendChild(shuffleCb);
    shuffleRow.appendChild(shuffleTxt);
    shuffleField.appendChild(shuffleHeading);
    shuffleField.appendChild(shuffleRow);
    grid.appendChild(shuffleField);

    card.appendChild(grid);
    card.appendChild(countInfo);

    const actions = document.createElement("div");
    actions.className = "action-bar";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "btn btn-secondary";
    backBtn.textContent = "Về chế độ Luyện tập";
    backBtn.addEventListener("click", callbacks.onBackToPractice);

    const startBtn = document.createElement("button");
    startBtn.type = "button";
    startBtn.className = "btn btn-primary";
    startBtn.textContent = "Bắt đầu làm bài";
    startBtn.addEventListener("click", () => {
      const pool = computePool();
      if (pool.length === 0) return;
      callbacks.onStartExam(pool, draftConfig);
    });

    actions.appendChild(backBtn);
    actions.appendChild(startBtn);
    card.appendChild(actions);

    updateAvailableCount();
    container.appendChild(card);
  }

  function renderExamResults(container, stats, examState, callbacks) {
    container.replaceChildren();

    const card = document.createElement("div");
    card.className = "card setup-card";

    const title = document.createElement("h1");
    title.className = "setup-title";
    title.textContent = "Kết quả bài kiểm tra";

    const desc = document.createElement("p");
    desc.className = "setup-desc";
    const timeStr = formatDuration(examState.elapsedSec);
    desc.textContent =
      "Hoàn thành " + stats.answered + "/" + stats.total + " câu · Thời gian làm bài: " + timeStr + ".";

    card.appendChild(title);
    card.appendChild(desc);

    // KPI Cards
    const kpiGrid = document.createElement("div");
    kpiGrid.className = "kpi-grid";
    const kpis = [
      { label: "Điểm số", value: stats.scorePct + "%", cls: stats.scorePct >= 70 ? "is-success" : stats.scorePct >= 50 ? "is-accent" : "is-danger" },
      { label: "Trả lời đúng", value: stats.correct + "/" + stats.total, cls: "is-success" },
      { label: "Trả lời sai", value: String(stats.wrong), cls: stats.wrong > 0 ? "is-danger" : "" },
      { label: "Bỏ trống", value: String(stats.unanswered), cls: "" },
    ];
    for (const k of kpis) {
      const box = document.createElement("div");
      box.className = "kpi-card";
      const lbl = document.createElement("div");
      lbl.className = "kpi-label";
      lbl.textContent = k.label;
      const val = document.createElement("div");
      val.className = "kpi-value" + (k.cls ? " " + k.cls : "");
      val.textContent = k.value;
      box.appendChild(lbl);
      box.appendChild(val);
      kpiGrid.appendChild(box);
    }
    card.appendChild(kpiGrid);

    // Chapter breakdown bars
    const chTitle = document.createElement("h2");
    chTitle.className = "review-section-title";
    chTitle.textContent = "Kết quả theo từng chương";
    card.appendChild(chTitle);

    const bars = document.createElement("div");
    bars.className = "chapter-bars";
    for (const item of stats.chapterBreakdown) {
      const pct = item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
      const row = document.createElement("div");
      row.className = "ch-bar-row";

      const lbl = document.createElement("div");
      lbl.className = "ch-bar-label";
      lbl.textContent = "Ch." + item.number + ": " + item.shortTitle;

      const track = document.createElement("div");
      track.className = "ch-bar-track";
      const fill = document.createElement("div");
      fill.className =
        "ch-bar-fill " +
        (pct >= 80 ? "is-good" : pct >= 60 ? "is-mid" : pct >= 40 ? "is-low" : "is-bad");
      fill.style.width = pct + "%";
      track.appendChild(fill);

      const val = document.createElement("div");
      val.className = "ch-bar-val";
      val.textContent = item.correct + "/" + item.total + " (" + pct + "%)";

      row.appendChild(lbl);
      row.appendChild(track);
      row.appendChild(val);
      bars.appendChild(row);
    }
    card.appendChild(bars);

    // Action buttons
    const actions = document.createElement("div");
    actions.className = "action-bar";

    const leftGroup = document.createElement("div");
    leftGroup.className = "action-group";

    const reviewAllBtn = document.createElement("button");
    reviewAllBtn.type = "button";
    reviewAllBtn.className = "btn btn-primary";
    reviewAllBtn.textContent = "Xem lại toàn bộ bài";
    reviewAllBtn.addEventListener("click", () => callbacks.onReview("all"));
    leftGroup.appendChild(reviewAllBtn);

    if (stats.wrong + stats.unanswered > 0) {
      const reviewWrongBtn = document.createElement("button");
      reviewWrongBtn.type = "button";
      reviewWrongBtn.className = "btn btn-secondary";
      reviewWrongBtn.textContent = "Xem câu sai (" + stats.wrong + ")";
      reviewWrongBtn.disabled = stats.wrong === 0;
      reviewWrongBtn.addEventListener("click", () => callbacks.onReview("wrong"));
      leftGroup.appendChild(reviewWrongBtn);
    }

    const rightGroup = document.createElement("div");
    rightGroup.className = "action-group";

    if (stats.wrong + stats.unanswered > 0) {
      const retakeWrongBtn = document.createElement("button");
      retakeWrongBtn.type = "button";
      retakeWrongBtn.className = "btn btn-danger-outline";
      retakeWrongBtn.textContent = "Làm lại câu sai & bỏ trống (" + (stats.wrong + stats.unanswered) + ")";
      retakeWrongBtn.addEventListener("click", callbacks.onRetakeWrong);
      rightGroup.appendChild(retakeWrongBtn);
    }

    const newExamBtn = document.createElement("button");
    newExamBtn.type = "button";
    newExamBtn.className = "btn btn-secondary";
    newExamBtn.textContent = "Bài kiểm tra mới";
    newExamBtn.addEventListener("click", callbacks.onNewExam);
    rightGroup.appendChild(newExamBtn);

    actions.appendChild(leftGroup);
    actions.appendChild(rightGroup);
    card.appendChild(actions);

    container.appendChild(card);
  }

  global.QuizExamUI = {
    formatDuration,
    renderExamSetup,
    renderExamResults,
  };
})(window);
