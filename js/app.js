/* Main application controller: wires data, state, modes, timer, shortcuts, and UI views. */
(function (global) {
  "use strict";

  const state = {
    manifest: null,
    deck: null,
    questionMap: new Map(),
    chapterMap: new Map(),
    prefs: null,
    mode: "practice",         // "practice" | "exam"
    examSubView: "setup",     // "setup" | "active" | "results" | "review"
    practice: null,
    exam: null,
    examFilters: null,
    examDraftConfig: null,
    history: [],
    timerHandle: null,
    infoTab: "appendix",
    infoReturnFocus: null,
    drawerReturnFocus: null,
    searchDebounceHandle: null,
  };

  const dom = {};

  function cacheDom() {
    dom.workspace = document.querySelector(".workspace");
    dom.mainContent = document.getElementById("main-content");
    dom.brandIcon = document.getElementById("brand-icon");
    dom.brandTitle = document.getElementById("brand-title");
    dom.deckSubtitle = document.getElementById("deck-subtitle");
    dom.deckSwitcherWrap = document.getElementById("deck-switcher-wrap");
    dom.deckSwitcher = document.getElementById("deck-switcher");

    dom.btnToggleDrawer = document.getElementById("btn-toggle-drawer");
    dom.btnCloseDrawer = document.getElementById("btn-close-drawer");
    dom.sidebar = document.getElementById("sidebar");
    dom.sidebarBackdrop = document.getElementById("sidebar-backdrop");

    dom.btnModePractice = document.getElementById("btn-mode-practice");
    dom.btnModeExam = document.getElementById("btn-mode-exam");
    dom.iconModePractice = document.getElementById("icon-mode-practice");
    dom.iconModeExam = document.getElementById("icon-mode-exam");

    dom.examTimerPill = document.getElementById("exam-timer-pill");
    dom.headerStats = document.getElementById("header-stats");
    dom.mobileHeaderStats = document.getElementById("mobile-header-stats");
    dom.headerProgressFill = document.getElementById("header-progress-fill");
    dom.btnOpenInfo = document.getElementById("btn-open-info");
    dom.btnToggleTheme = document.getElementById("btn-toggle-theme");

    dom.sidebarSearchSection = document.getElementById("sidebar-search-section");
    dom.sidebarFilters = document.getElementById("sidebar-filters");
    dom.iconSearch = document.getElementById("icon-search");
    dom.filterSearch = document.getElementById("filter-search");
    dom.filterChapter = document.getElementById("filter-chapter");
    dom.filterDifficulty = document.getElementById("filter-difficulty");
    dom.filterType = document.getElementById("filter-type");
    dom.filterStatus = document.getElementById("filter-status");
    dom.filterCount = document.getElementById("filter-count");
    dom.btnClearFilters = document.getElementById("btn-clear-filters");
    dom.btnToggleGroup = document.getElementById("btn-toggle-group");
    dom.gridContainer = document.getElementById("question-grid-container");
    dom.navLegend = document.getElementById("nav-legend");
    dom.sidebarFooter = document.getElementById("sidebar-footer");

    dom.viewPractice = document.getElementById("view-practice");
    dom.viewExamSetup = document.getElementById("view-exam-setup");
    dom.viewExamActive = document.getElementById("view-exam-active");
    dom.viewExamResults = document.getElementById("view-exam-results");

    dom.infoModal = document.getElementById("info-modal");
    dom.btnCloseInfo = document.getElementById("btn-close-info");
    dom.infoModalBody = document.getElementById("info-modal-body");
    dom.infoTabButtons = Array.from(document.querySelectorAll("#info-modal .tab-btn"));
  }

  function applyIcons() {
    dom.brandIcon.replaceChildren(global.QuizIcons.createIcon("code"));
    dom.btnToggleDrawer.replaceChildren(global.QuizIcons.createIcon("menu"));
    dom.btnCloseDrawer.replaceChildren(global.QuizIcons.createIcon("close"));
    dom.iconModePractice.replaceChildren(global.QuizIcons.createIcon("book"));
    dom.iconModeExam.replaceChildren(global.QuizIcons.createIcon("clipboard"));
    dom.btnOpenInfo.replaceChildren(global.QuizIcons.createIcon("info"));
    dom.btnCloseInfo.replaceChildren(global.QuizIcons.createIcon("close"));
    dom.iconSearch.replaceChildren(global.QuizIcons.createIcon("search"));
    applyThemeIcon();
  }

  function applyThemeIcon() {
    const isDark = state.prefs.theme === "dark";
    document.documentElement.setAttribute("data-theme", state.prefs.theme);
    dom.btnToggleTheme.replaceChildren(
      global.QuizIcons.createIcon(isDark ? "sun" : "moon")
    );
    dom.btnToggleTheme.setAttribute(
      "title",
      isDark ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối"
    );
  }

  function closeDrawer(skipFocusRestore) {
    const wasOpen = dom.sidebar.classList.contains("is-open");
    dom.sidebar.classList.remove("is-open");
    dom.sidebarBackdrop.hidden = true;
    dom.btnToggleDrawer.setAttribute("aria-expanded", "false");
    if (dom.mainContent) dom.mainContent.inert = false;
    if (wasOpen && !skipFocusRestore) {
      const target = state.drawerReturnFocus || dom.btnToggleDrawer;
      if (target && target.isConnected && typeof target.focus === "function") {
        target.focus();
      }
    }
    state.drawerReturnFocus = null;
  }

  function openDrawer() {
    state.drawerReturnFocus = document.activeElement;
    dom.sidebar.classList.add("is-open");
    dom.sidebarBackdrop.hidden = false;
    dom.btnToggleDrawer.setAttribute("aria-expanded", "true");
    if (dom.mainContent) dom.mainContent.inert = true;
    if (dom.btnCloseDrawer && typeof dom.btnCloseDrawer.focus === "function") {
      dom.btnCloseDrawer.focus();
    }
  }

  function shuffleArray(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function getExamQuestions() {
    if (!state.exam) return [];
    return state.exam.questionIds
      .map((id) => state.questionMap.get(id))
      .filter(Boolean);
  }

  function stopTimer() {
    if (state.timerHandle !== null) {
      window.clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
    dom.examTimerPill.classList.add("is-hidden");
    dom.examTimerPill.classList.remove("is-warning");
  }

  function updateTimerDisplay() {
    if (!state.exam || state.exam.status !== "in_progress") {
      stopTimer();
      return;
    }
    const elapsedSec = Math.floor((Date.now() - state.exam.startedAt) / 1000);
    if (state.exam.durationSec) {
      const remaining = Math.max(0, state.exam.durationSec - elapsedSec);
      dom.examTimerPill.replaceChildren(
        global.QuizIcons.createIcon("clock"),
        document.createTextNode(global.QuizExamUI.formatDuration(remaining))
      );
      dom.examTimerPill.classList.remove("is-hidden");
      dom.examTimerPill.classList.toggle("is-warning", remaining <= 60);
      if (remaining === 0) {
        submitExamNow(true);
      }
    } else if (state.mode === "exam" && state.examSubView === "active") {
      dom.examTimerPill.replaceChildren(
        global.QuizIcons.createIcon("clock"),
        document.createTextNode(global.QuizExamUI.formatDuration(elapsedSec))
      );
      dom.examTimerPill.classList.remove("is-hidden");
      dom.examTimerPill.classList.remove("is-warning");
    } else {
      dom.examTimerPill.classList.add("is-hidden");
    }
  }

  function ensureTimerRunning() {
    if (!state.exam || state.exam.status !== "in_progress") {
      stopTimer();
      return;
    }
    updateTimerDisplay();
    if (state.timerHandle === null) {
      state.timerHandle = window.setInterval(updateTimerDisplay, 1000);
    }
  }

  function activeFiltersRef() {
    return state.mode === "practice" ? state.practice.filters : state.examFilters;
  }

  function appendSrOnly(parent, text) {
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = text;
    parent.appendChild(sr);
  }

  function renderStatsInto(container) {
    container.replaceChildren();

    if (state.mode === "practice") {
      const stats = global.QuizFilters.computePracticeStats(
        state.deck.questions,
        state.practice.answers
      );
      const doneChip = document.createElement("span");
      doneChip.className = "stat-chip";
      doneChip.textContent = stats.checked + "/" + stats.total;
      appendSrOnly(doneChip, " câu đã kiểm tra");
      const okChip = document.createElement("span");
      okChip.className = "stat-chip is-correct";
      okChip.textContent = "✓ " + stats.correct;
      appendSrOnly(okChip, " đúng");
      const badChip = document.createElement("span");
      badChip.className = "stat-chip is-wrong";
      badChip.textContent = "✕ " + stats.wrong;
      appendSrOnly(badChip, " sai");
      container.appendChild(doneChip);
      const sep = document.createElement("span");
      sep.setAttribute("aria-hidden", "true");
      sep.textContent = "·";
      container.appendChild(sep);
      container.appendChild(okChip);
      container.appendChild(badChip);
      return Math.max(0, Math.min(1, stats.completion / 100));
    }
    if (state.exam && state.exam.status === "in_progress") {
      const eq = getExamQuestions();
      const answered = eq.filter((q) => Boolean(state.exam.answers[q.id])).length;
      const chip = document.createElement("span");
      chip.className = "stat-chip is-answered";
      chip.textContent = "Đã trả lời " + answered + "/" + eq.length;
      container.appendChild(chip);
      return eq.length > 0 ? answered / eq.length : 0;
    }
    if (state.exam && state.exam.status === "submitted") {
      const eq = getExamQuestions();
      const stats = global.QuizFilters.computeExamStats(
        eq,
        state.exam,
        state.deck.chapters
      );
      const chip = document.createElement("span");
      chip.className = "stat-chip " + (stats.scorePct >= 60 ? "is-correct" : "is-wrong");
      chip.textContent = "Điểm: " + stats.correct + "/" + stats.total + " (" + stats.scorePct + "%)";
      container.appendChild(chip);
      return 1;
    }
    const chip = document.createElement("span");
    chip.className = "filter-count";
    chip.textContent = "Chưa bắt đầu";
    container.appendChild(chip);
    return 0;
  }

  function renderHeader() {
    dom.btnModePractice.classList.toggle("is-active", state.mode === "practice");
    dom.btnModePractice.setAttribute("aria-pressed", String(state.mode === "practice"));
    dom.btnModeExam.classList.toggle("is-active", state.mode === "exam");
    dom.btnModeExam.setAttribute("aria-pressed", String(state.mode === "exam"));

    const ratio = renderStatsInto(dom.headerStats);
    if (dom.mobileHeaderStats) {
      renderStatsInto(dom.mobileHeaderStats);
      const inExamSetup = state.mode === "exam" && (!state.exam || state.examSubView === "setup");
      dom.mobileHeaderStats.classList.toggle("is-hidden", inExamSetup);
    }
    dom.headerProgressFill.style.transform = "scaleX(" + ratio + ")";
  }

  function scrollCurrentNavIntoView() {
    const activeCell = dom.gridContainer && dom.gridContainer.querySelector(".nav-cell.is-current");
    if (activeCell && typeof activeCell.scrollIntoView === "function") {
      activeCell.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function scrollQuestionTop() {
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderAll() {
    renderHeader();
    dom.btnToggleGroup.textContent = state.prefs.groupByChapter ? "Theo chương" : "Lưới phẳng";

    const inExamSetup = state.mode === "exam" && (!state.exam || state.examSubView === "setup");
    dom.workspace.classList.toggle("is-setup", inExamSetup);
    dom.btnToggleDrawer.classList.toggle("is-hidden", inExamSetup);
    dom.btnToggleGroup.classList.toggle("is-hidden", inExamSetup);
    dom.sidebarSearchSection.classList.toggle("is-hidden", inExamSetup);
    dom.sidebarFilters.classList.toggle("is-hidden", inExamSetup);
    if (inExamSetup && dom.sidebar.classList.contains("is-open")) {
      closeDrawer(true);
    }

    dom.viewPractice.classList.toggle("is-hidden", state.mode !== "practice");
    dom.viewExamSetup.classList.toggle(
      "is-hidden",
      !(state.mode === "exam" && state.examSubView === "setup")
    );
    dom.viewExamActive.classList.toggle(
      "is-hidden",
      !(state.mode === "exam" && (state.examSubView === "active" || state.examSubView === "review"))
    );
    dom.viewExamResults.classList.toggle(
      "is-hidden",
      !(state.mode === "exam" && state.examSubView === "results")
    );

    const filterEls = {
      search: dom.filterSearch,
      chapter: dom.filterChapter,
      difficulty: dom.filterDifficulty,
      type: dom.filterType,
      status: dom.filterStatus,
      clearBtn: dom.btnClearFilters,
    };

    if (state.mode === "practice") {
      renderPracticeMode(filterEls);
    } else {
      renderExamMode(filterEls);
    }

    if (!inExamSetup) {
      scrollCurrentNavIntoView();
    }

    ensureTimerRunning();
  }

  function renderPracticeMode(filterEls) {
    const scope = state.deck.questions;
    const filters = state.practice.filters;
    const stats = global.QuizFilters.computePracticeStats(scope, state.practice.answers);

    global.QuizSidebarUI.renderFilterControls(filterEls, state.deck, scope, filters, "practice");

    const filtered = global.QuizFilters.filterPracticeQuestions(
      scope,
      filters,
      state.practice.answers
    );
    dom.filterCount.textContent = "Hiển thị " + filtered.length + "/" + scope.length + " câu";

    let currentIdx = filtered.findIndex((q) => q.id === state.practice.currentQuestionId);
    if (currentIdx === -1 && filtered.length > 0) {
      currentIdx = 0;
      state.practice.currentQuestionId = filtered[0].id;
      global.QuizStore.savePracticeState(state.deck.id, state.practice);
    }
    const currentQuestion = currentIdx >= 0 ? filtered[currentIdx] : null;

    global.QuizSidebarUI.renderGrid(
      dom.gridContainer,
      filtered,
      state.deck,
      currentQuestion ? currentQuestion.id : null,
      state.prefs.groupByChapter,
      (q) => {
        const rec = state.practice.answers[q.id];
        if (!rec) return { state: "unanswered", flagged: false };
        if (rec.checked) {
          return { state: rec.isCorrect ? "correct" : "wrong", flagged: rec.flagged };
        }
        return { state: rec.selected ? "selected" : "unanswered", flagged: rec.flagged };
      },
      (qId) => {
        state.practice.currentQuestionId = qId;
        global.QuizStore.savePracticeState(state.deck.id, state.practice);
        closeDrawer();
        renderAll();
        scrollQuestionTop();
      }
    );

    global.QuizSidebarUI.renderLegend(dom.navLegend, "practice");

    global.QuizSidebarUI.renderFooterActions(dom.sidebarFooter, [
      {
        label: "Làm lại câu sai (" + stats.wrong + ")",
        icon: "refresh",
        disabled: stats.wrong === 0,
        onClick: handleRetryWrongPractice,
      },
      {
        label: "Đặt lại tiến độ luyện tập",
        className: "btn-danger-outline",
        disabled: stats.checked === 0 && stats.pending === 0 && stats.flagged === 0,
        onClick: handleResetPractice,
      },
    ]);

    let banner = null;
    if (state.exam && state.exam.status === "in_progress") {
      const eq = getExamQuestions();
      const done = eq.filter((q) => Boolean(state.exam.answers[q.id])).length;
      banner = {
        text: "Bạn đang có bài kiểm tra làm dở (" + done + "/" + eq.length + " câu). Tiến độ Luyện tập và Kiểm tra được lưu riêng biệt.",
        warn: true,
        actionLabel: "Quay lại bài thi",
        onAction: () => {
          state.mode = "exam";
          state.examSubView = "active";
          state.prefs.lastMode = "exam";
          global.QuizStore.savePrefs(state.prefs);
          renderAll();
        },
      };
    }

    const rec = currentQuestion ? state.practice.answers[currentQuestion.id] : null;

    global.QuizQuestionUI.renderQuestionCard(dom.viewPractice, {
      question: currentQuestion,
      chapter: currentQuestion ? state.chapterMap.get(currentQuestion.chapterId) : null,
      mode: "practice",
      positionIndex: Math.max(0, currentIdx),
      totalVisible: filtered.length,
      selectedKey: rec ? rec.selected : null,
      isChecked: Boolean(rec && rec.checked),
      isFlagged: Boolean(rec && rec.flagged),
      codeWrap: state.prefs.codeWrap,
      canPrev: currentIdx > 0,
      canNext: currentIdx >= 0 && currentIdx < filtered.length - 1,
      banner,
      callbacks: {
        onSelectOption: (qId, key) => {
          const prev = state.practice.answers[qId] || {
            selected: null,
            checked: false,
            isCorrect: null,
            flagged: false,
            attempts: 0,
            updatedAt: Date.now(),
          };
          if (prev.checked) return;
          prev.selected = key;
          prev.updatedAt = Date.now();
          state.practice.answers[qId] = prev;
          global.QuizStore.savePracticeState(state.deck.id, state.practice);
          renderAll();
        },
        onCheck: (qId) => {
          const q = state.questionMap.get(qId);
          const prev = state.practice.answers[qId];
          if (!q || !prev || !prev.selected) return;
          prev.checked = true;
          prev.isCorrect = prev.selected === q.answer;
          prev.attempts = (prev.attempts || 0) + 1;
          prev.updatedAt = Date.now();
          global.QuizStore.savePracticeState(state.deck.id, state.practice);
          renderAll();
        },
        onRetrySingle: (qId) => {
          const prev = state.practice.answers[qId];
          if (!prev) return;
          prev.selected = null;
          prev.checked = false;
          prev.isCorrect = null;
          prev.updatedAt = Date.now();
          global.QuizStore.savePracticeState(state.deck.id, state.practice);
          renderAll();
        },
        onToggleFlag: (qId) => {
          const prev = state.practice.answers[qId] || {
            selected: null,
            checked: false,
            isCorrect: null,
            flagged: false,
            attempts: 0,
            updatedAt: Date.now(),
          };
          prev.flagged = !prev.flagged;
          prev.updatedAt = Date.now();
          state.practice.answers[qId] = prev;
          global.QuizStore.savePracticeState(state.deck.id, state.practice);
          renderAll();
        },
        onPrev: () => {
          if (currentIdx > 0) {
            state.practice.currentQuestionId = filtered[currentIdx - 1].id;
            global.QuizStore.savePracticeState(state.deck.id, state.practice);
            renderAll();
            scrollQuestionTop();
          }
        },
        onNext: () => {
          if (currentIdx >= 0 && currentIdx < filtered.length - 1) {
            state.practice.currentQuestionId = filtered[currentIdx + 1].id;
            global.QuizStore.savePracticeState(state.deck.id, state.practice);
            renderAll();
            scrollQuestionTop();
          }
        },
        onToggleWrap: handleToggleWrap,
        onCopyCode: () => global.QuizModals.showToast("Đã sao chép đoạn mã"),
        onClearFilters: clearCurrentFilters,
      },
    });
  }

  function renderExamMode(filterEls) {
    if (!state.exam || state.examSubView === "setup") {
      // Show full deck grid lightly disabled? Better: show clean exam summary/hint in sidebar
      global.QuizSidebarUI.renderFilterControls(
        filterEls,
        state.deck,
        state.deck.questions,
        state.examFilters,
        "exam-active"
      );
      dom.filterCount.textContent = "Đang thiết lập đề thi";
      dom.gridContainer.replaceChildren();
      const hint = document.createElement("p");
      hint.className = "filter-count";
      hint.textContent = "Chọn phạm vi ở màn hình chính và bấm “Bắt đầu làm bài” để mở danh sách câu thi.";
      dom.gridContainer.appendChild(hint);
      global.QuizSidebarUI.renderLegend(dom.navLegend, "exam-active");
      global.QuizSidebarUI.renderFooterActions(dom.sidebarFooter, []);

      global.QuizExamUI.renderExamSetup(dom.viewExamSetup, state.deck, state.examDraftConfig, {
        onBackToPractice: () => {
          state.mode = "practice";
          state.prefs.lastMode = "practice";
          global.QuizStore.savePrefs(state.prefs);
          renderAll();
        },
        onStartExam: startExamFromPool,
      });
      return;
    }

    const eq = getExamQuestions();
    const isReview = state.exam.status === "submitted";
    const contextMode = isReview ? "exam-review" : "exam-active";

    global.QuizSidebarUI.renderFilterControls(
      filterEls,
      state.deck,
      eq,
      state.examFilters,
      contextMode
    );

    const filtered = global.QuizFilters.filterExamQuestions(
      eq,
      state.examFilters,
      state.exam,
      isReview
    );
    dom.filterCount.textContent = "Hiển thị " + filtered.length + "/" + eq.length + " câu thi";

    let currentIdx = filtered.findIndex((q) => q.id === state.exam.currentQuestionId);
    if (currentIdx === -1 && filtered.length > 0) {
      currentIdx = 0;
      state.exam.currentQuestionId = filtered[0].id;
      global.QuizStore.saveExamState(state.deck.id, state.exam);
    }
    const currentQuestion = currentIdx >= 0 ? filtered[currentIdx] : null;

    global.QuizSidebarUI.renderGrid(
      dom.gridContainer,
      filtered,
      state.deck,
      currentQuestion ? currentQuestion.id : null,
      state.prefs.groupByChapter,
      (q) => {
        const picked = state.exam.answers[q.id] || null;
        const flagged = Boolean(state.exam.flagged[q.id]);
        if (isReview) {
          if (!picked) return { state: "unanswered", flagged };
          return { state: picked === q.answer ? "correct" : "wrong", flagged };
        }
        return { state: picked ? "selected" : "unanswered", flagged };
      },
      (qId) => {
        state.exam.currentQuestionId = qId;
        if (isReview) state.examSubView = "review";
        global.QuizStore.saveExamState(state.deck.id, state.exam);
        closeDrawer();
        renderAll();
        scrollQuestionTop();
      }
    );

    global.QuizSidebarUI.renderLegend(dom.navLegend, contextMode);

    if (!isReview) {
      global.QuizSidebarUI.renderFooterActions(dom.sidebarFooter, [
        {
          label: "Nộp bài kiểm tra",
          className: "btn-primary",
          onClick: handleConfirmSubmitExam,
        },
        {
          label: "Hủy bài kiểm tra",
          className: "btn-danger-outline",
          onClick: handleConfirmCancelExam,
        },
      ]);
    } else {
      global.QuizSidebarUI.renderFooterActions(dom.sidebarFooter, [
        {
          label: "Xem bảng kết quả",
          onClick: () => {
            state.examSubView = "results";
            renderAll();
          },
        },
        {
          label: "Bài kiểm tra mới",
          className: "btn-primary",
          onClick: startNewExamSetup,
        },
      ]);
    }

    if (state.examSubView === "results" && isReview) {
      const stats = global.QuizFilters.computeExamStats(eq, state.exam, state.deck.chapters);
      global.QuizExamUI.renderExamResults(dom.viewExamResults, stats, state.exam, {
        onReview: (statusFilter) => {
          state.examFilters = global.QuizStore.defaultFilters();
          state.examFilters.status = statusFilter;
          state.examSubView = "review";
          const list = global.QuizFilters.filterExamQuestions(eq, state.examFilters, state.exam, true);
          if (list.length > 0) state.exam.currentQuestionId = list[0].id;
          global.QuizStore.saveExamState(state.deck.id, state.exam);
          renderAll();
        },
        onRetakeWrong: () => {
          const wrongPool = eq.filter((q) => state.exam.answers[q.id] !== q.answer);
          if (wrongPool.length > 0) {
            startExamFromPool(wrongPool, {
              shuffleQuestions: false,
              timerMinutes: 0,
            });
          }
        },
        onNewExam: startNewExamSetup,
      });
      return;
    }

    const picked = currentQuestion ? state.exam.answers[currentQuestion.id] || null : null;
    const flagged = currentQuestion ? Boolean(state.exam.flagged[currentQuestion.id]) : false;

    global.QuizQuestionUI.renderQuestionCard(dom.viewExamActive, {
      question: currentQuestion,
      chapter: currentQuestion ? state.chapterMap.get(currentQuestion.chapterId) : null,
      mode: isReview ? "exam-review" : "exam-active",
      positionIndex: Math.max(0, currentIdx),
      totalVisible: filtered.length,
      selectedKey: picked,
      isChecked: isReview,
      isFlagged: flagged,
      codeWrap: state.prefs.codeWrap,
      canPrev: currentIdx > 0,
      canNext: currentIdx >= 0 && currentIdx < filtered.length - 1,
      banner: isReview
        ? {
            text: "Đang xem lại bài kiểm tra đã nộp — đáp án và giải thích đã được mở.",
            warn: false,
            actionLabel: "Bảng kết quả",
            onAction: () => {
              state.examSubView = "results";
              renderAll();
            },
          }
        : null,
      callbacks: {
        onSelectOption: (qId, key) => {
          if (isReview) return;
          if (state.exam.answers[qId] === key) {
            delete state.exam.answers[qId];
          } else {
            state.exam.answers[qId] = key;
          }
          global.QuizStore.saveExamState(state.deck.id, state.exam);
          renderAll();
        },
        onToggleFlag: (qId) => {
          if (state.exam.flagged[qId]) delete state.exam.flagged[qId];
          else state.exam.flagged[qId] = true;
          global.QuizStore.saveExamState(state.deck.id, state.exam);
          renderAll();
        },
        onSubmitExam: handleConfirmSubmitExam,
        onBackToResults: () => {
          state.examSubView = "results";
          renderAll();
        },
        onPrev: () => {
          if (currentIdx > 0) {
            state.exam.currentQuestionId = filtered[currentIdx - 1].id;
            global.QuizStore.saveExamState(state.deck.id, state.exam);
            renderAll();
            scrollQuestionTop();
          }
        },
        onNext: () => {
          if (currentIdx >= 0 && currentIdx < filtered.length - 1) {
            state.exam.currentQuestionId = filtered[currentIdx + 1].id;
            global.QuizStore.saveExamState(state.deck.id, state.exam);
            renderAll();
            scrollQuestionTop();
          }
        },
        onToggleWrap: handleToggleWrap,
        onCopyCode: () => global.QuizModals.showToast("Đã sao chép đoạn mã"),
        onClearFilters: clearCurrentFilters,
      },
    });
  }

  function startExamFromPool(pool, cfg) {
    const ordered = cfg.shuffleQuestions ? shuffleArray(pool) : pool.slice();
    const limit =
      cfg.questionCount && cfg.questionCount !== "all"
        ? Math.min(Number(cfg.questionCount), ordered.length)
        : ordered.length;
    const pickedQuestions = ordered.slice(0, limit);

    state.exam = {
      status: "in_progress",
      questionIds: pickedQuestions.map((q) => q.id),
      currentQuestionId: pickedQuestions[0].id,
      answers: {},
      flagged: {},
      shuffleQuestions: Boolean(cfg.shuffleQuestions),
      durationSec: cfg.timerMinutes > 0 ? cfg.timerMinutes * 60 : null,
      startedAt: Date.now(),
      submittedAt: null,
      elapsedSec: 0,
    };
    state.examFilters = global.QuizStore.defaultFilters();
    state.examSubView = "active";
    state.mode = "exam";
    state.prefs.lastMode = "exam";
    global.QuizStore.savePrefs(state.prefs);
    global.QuizStore.saveExamState(state.deck.id, state.exam);
    global.QuizModals.showToast("Bắt đầu bài kiểm tra (" + pickedQuestions.length + " câu)");
    renderAll();
  }

  async function startNewExamSetup(skipConfirm) {
    if (!skipConfirm && state.exam && state.exam.status === "submitted") {
      const ok = await global.QuizModals.openConfirm({
        title: "Tạo bài kiểm tra mới?",
        message: "Bảng xem lại bài kiểm tra vừa nộp sẽ bị đóng để thiết lập đề mới.",
        detail: "Điểm số vẫn được lưu trong mục Lịch sử thi.",
        confirmLabel: "Tạo bài mới",
      });
      if (!ok) return;
    }
    state.exam = null;
    state.examFilters = global.QuizStore.defaultFilters();
    state.examSubView = "setup";
    global.QuizStore.saveExamState(state.deck.id, null);
    stopTimer();
    renderAll();
  }

  function submitExamNow(autoByTimer) {
    if (!state.exam || state.exam.status !== "in_progress") return;
    const elapsedSec = Math.floor((Date.now() - state.exam.startedAt) / 1000);
    state.exam.status = "submitted";
    state.exam.submittedAt = Date.now();
    state.exam.elapsedSec = state.exam.durationSec
      ? Math.min(elapsedSec, state.exam.durationSec)
      : elapsedSec;
    state.examFilters = global.QuizStore.defaultFilters();
    state.examSubView = "results";
    global.QuizStore.saveExamState(state.deck.id, state.exam);

    const eq = getExamQuestions();
    const stats = global.QuizFilters.computeExamStats(eq, state.exam, state.deck.chapters);
    state.history = global.QuizStore.appendHistory(state.deck.id, {
      submittedAt: state.exam.submittedAt,
      total: stats.total,
      correct: stats.correct,
      wrong: stats.wrong,
      unanswered: stats.unanswered,
      scorePct: stats.scorePct,
      elapsedSec: state.exam.elapsedSec,
    });

    stopTimer();
    global.QuizModals.showToast(
      autoByTimer ? "Hết giờ! Bài kiểm tra đã được tự động nộp." : "Đã nộp bài kiểm tra."
    );
    renderAll();
  }

  async function handleConfirmSubmitExam() {
    if (!state.exam || state.exam.status !== "in_progress") return;
    const eq = getExamQuestions();
    const unanswered = eq.filter((q) => !state.exam.answers[q.id]).length;
    const flagged = eq.filter((q) => Boolean(state.exam.flagged[q.id])).length;

    const details = [];
    if (unanswered > 0) details.push("Còn " + unanswered + " câu chưa trả lời.");
    if (flagged > 0) details.push("Có " + flagged + " câu đang đánh dấu.");

    const ok = await global.QuizModals.openConfirm({
      title: "Nộp bài kiểm tra?",
      message: "Sau khi nộp, bạn sẽ không thể sửa đáp án và sẽ xem được kết quả kèm giải thích.",
      detail: details.length > 0 ? details.join(" ") : "Bạn đã trả lời đầy đủ tất cả câu hỏi.",
      confirmLabel: "Nộp bài ngay",
    });
    if (ok) submitExamNow(false);
  }

  async function handleConfirmCancelExam() {
    const ok = await global.QuizModals.openConfirm({
      title: "Hủy bài kiểm tra đang làm?",
      message: "Toàn bộ đáp án tạm của phiên kiểm tra này sẽ bị xóa.",
      confirmLabel: "Hủy bài thi",
      danger: true,
    });
    if (ok) {
      startNewExamSetup(true);
      global.QuizModals.showToast("Đã hủy phiên kiểm tra");
    }
  }

  async function handleRetryWrongPractice() {
    const wrongIds = state.deck.questions
      .filter((q) => {
        const rec = state.practice.answers[q.id];
        return rec && rec.checked && rec.isCorrect === false;
      })
      .map((q) => q.id);
    if (wrongIds.length === 0) return;

    const ok = await global.QuizModals.openConfirm({
      title: "Làm lại " + wrongIds.length + " câu sai?",
      message: "Hệ thống sẽ xóa trạng thái trả lời của các câu sai để bạn làm lại (vẫn giữ cờ đánh dấu).",
      confirmLabel: "Làm lại ngay",
    });
    if (!ok) return;

    for (const id of wrongIds) {
      const rec = state.practice.answers[id];
      rec.selected = null;
      rec.checked = false;
      rec.isCorrect = null;
      rec.updatedAt = Date.now();
    }
    state.practice.filters = global.QuizStore.defaultFilters();
    state.practice.currentQuestionId = wrongIds[0];
    global.QuizStore.savePracticeState(state.deck.id, state.practice);
    closeDrawer();
    renderAll();
    global.QuizModals.showToast("Đã đặt lại " + wrongIds.length + " câu sai");
  }

  async function handleResetPractice() {
    const ok = await global.QuizModals.openConfirm({
      title: "Đặt lại toàn bộ tiến độ luyện tập?",
      message: "Mọi câu đã trả lời và cờ đánh dấu trong chế độ Luyện tập của bộ đề này sẽ bị xóa.",
      detail: "Phiên Kiểm tra và lịch sử thi không bị ảnh hưởng.",
      confirmLabel: "Đặt lại",
      danger: true,
    });
    if (!ok) return;

    state.practice = global.QuizStore.defaultPracticeState();
    cancelPendingSearch();
    state.practice.currentQuestionId = state.deck.questions[0] ? state.deck.questions[0].id : null;
    global.QuizStore.savePracticeState(state.deck.id, state.practice);
    closeDrawer();
    renderAll();
    global.QuizModals.showToast("Đã đặt lại tiến độ luyện tập");
  }

  function cancelPendingSearch() {
    if (state.searchDebounceHandle !== null) {
      window.clearTimeout(state.searchDebounceHandle);
      state.searchDebounceHandle = null;
    }
  }

  function clearCurrentFilters() {
    cancelPendingSearch();
    if (state.mode === "practice") {
      state.practice.filters = global.QuizStore.defaultFilters();
      global.QuizStore.savePracticeState(state.deck.id, state.practice);
    } else {
      state.examFilters = global.QuizStore.defaultFilters();
    }
    renderAll();
  }

  function handleToggleWrap(nextWrap) {
    state.prefs.codeWrap = Boolean(nextWrap);
    global.QuizStore.savePrefs(state.prefs);
    // Sync any other code blocks currently mounted
    document.querySelectorAll(".code-block").forEach((el) => {
      el.classList.toggle("is-wrapped", state.prefs.codeWrap);
      const wrapBtn = el.querySelector(".code-tool-btn");
      if (wrapBtn) {
        wrapBtn.classList.toggle("is-active", state.prefs.codeWrap);
        wrapBtn.setAttribute("aria-pressed", String(state.prefs.codeWrap));
      }
    });
  }

  function closeInfoModal() {
    if (dom.infoModal.classList.contains("is-hidden")) return;
    dom.infoModal.classList.add("is-hidden");
    const target = state.infoReturnFocus || dom.btnOpenInfo;
    if (target && target.isConnected && typeof target.focus === "function") {
      target.focus();
    }
    state.infoReturnFocus = null;
  }

  function openInfoModal(tabName, moveFocusToTab) {
    const wasHidden = dom.infoModal.classList.contains("is-hidden");
    if (wasHidden) {
      state.infoReturnFocus = document.activeElement;
    }
    state.infoTab = tabName || state.infoTab || "appendix";
    let activeBtn = null;
    dom.infoTabButtons.forEach((btn) => {
      const active = btn.dataset.tab === state.infoTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      btn.setAttribute("tabindex", active ? "0" : "-1");
      if (active) activeBtn = btn;
    });
    if (activeBtn && activeBtn.id) {
      dom.infoModalBody.setAttribute("aria-labelledby", activeBtn.id);
    }
    global.QuizModals.renderInfoTab(dom.infoModalBody, state.infoTab, {
      deck: state.deck,
      history: state.history,
      onExport: handleExportBackup,
      onImport: handleImportBackup,
    });
    dom.infoModal.classList.remove("is-hidden");
    if ((wasHidden || moveFocusToTab) && activeBtn) {
      activeBtn.focus();
    }
  }

  function handleExportBackup() {
    const payload = global.QuizStore.exportBackup(state.deck.id);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "quiz-backup-" + state.deck.id + "-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    global.QuizModals.showToast("Đã xuất file sao lưu tiến độ");
  }

  function handleImportBackup(file) {
    const reader = new FileReader();
    reader.onload = async () => {
      let parsed;
      try {
        parsed = JSON.parse(String(reader.result || ""));
        if (!parsed || typeof parsed !== "object") {
          throw new Error("Cấu trúc JSON không hợp lệ.");
        }
      } catch (err) {
        global.QuizModals.showToast("Lỗi nhập file: " + err.message);
        return;
      }

      const ok = await global.QuizModals.openConfirm({
        title: "Ghi đè tiến độ bằng file sao lưu?",
        message: "Nhập file JSON này sẽ ghi đè toàn bộ tiến độ Luyện tập và lịch sử thi hiện tại của bộ đề này.",
        detail: "Tệp đang chọn: " + (file && file.name ? file.name : "backup.json"),
        confirmLabel: "Nhập và ghi đè",
        danger: true,
      });
      if (!ok) return;

      try {
        global.QuizStore.importBackup(parsed, state.deck.id);
        state.practice = global.QuizStore.loadPracticeState(state.deck.id);
        state.history = global.QuizStore.loadHistory(state.deck.id);
        renderAll();
        openInfoModal("shortcuts");
        global.QuizModals.showToast("Đã khôi phục tiến độ từ file JSON");
      } catch (err) {
        global.QuizModals.showToast("Lỗi nhập file: " + err.message);
      }
    };
    reader.readAsText(file, "utf-8");
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = (el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
  }

  function handleGlobalKeydown(ev) {
    const confirmOpen = !document.getElementById("confirm-modal").classList.contains("is-hidden");
    if (confirmOpen) return;

    if (!dom.infoModal.classList.contains("is-hidden")) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeInfoModal();
        return;
      }
      global.QuizModals.trapFocusKeydown(ev, dom.infoModal);
      return;
    }

    if (dom.sidebar.classList.contains("is-open")) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeDrawer();
        return;
      }
      global.QuizModals.trapFocusKeydown(ev, dom.sidebar);
      return;
    }

    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (isEditableTarget(ev.target)) return;

    const inExamSetup = state.mode === "exam" && (!state.exam || state.examSubView === "setup");
    const inExamResults = state.mode === "exam" && state.examSubView === "results";
    if (inExamSetup || inExamResults) return;

    const filtered =
      state.mode === "practice"
        ? global.QuizFilters.filterPracticeQuestions(
            state.deck.questions,
            state.practice.filters,
            state.practice.answers
          )
        : global.QuizFilters.filterExamQuestions(
            getExamQuestions(),
            state.examFilters,
            state.exam,
            state.exam.status === "submitted"
          );
    if (filtered.length === 0) return;

    const curId =
      state.mode === "practice" ? state.practice.currentQuestionId : state.exam.currentQuestionId;
    const curIdx = filtered.findIndex((q) => q.id === curId);
    const curQ = curIdx >= 0 ? filtered[curIdx] : filtered[0];

    const key = ev.key.toLowerCase();
    const optionKeyMap = { a: "A", b: "B", c: "C", d: "D", "1": "A", "2": "B", "3": "C", "4": "D" };

    if (optionKeyMap[key]) {
      const choice = optionKeyMap[key];
      if (state.mode === "practice") {
        const rec = state.practice.answers[curQ.id] || {
          selected: null,
          checked: false,
          isCorrect: null,
          flagged: false,
          attempts: 0,
          updatedAt: Date.now(),
        };
        if (!rec.checked) {
          ev.preventDefault();
          rec.selected = choice;
          rec.updatedAt = Date.now();
          state.practice.answers[curQ.id] = rec;
          global.QuizStore.savePracticeState(state.deck.id, state.practice);
          renderAll();
        }
      } else if (state.exam && state.exam.status === "in_progress") {
        ev.preventDefault();
        if (state.exam.answers[curQ.id] === choice) {
          delete state.exam.answers[curQ.id];
        } else {
          state.exam.answers[curQ.id] = choice;
        }
        global.QuizStore.saveExamState(state.deck.id, state.exam);
        renderAll();
      }
      return;
    }

    if (ev.key === "ArrowLeft" || key === "k") {
      if (curIdx > 0) {
        ev.preventDefault();
        const prevId = filtered[curIdx - 1].id;
        if (state.mode === "practice") {
          state.practice.currentQuestionId = prevId;
          global.QuizStore.savePracticeState(state.deck.id, state.practice);
        } else {
          state.exam.currentQuestionId = prevId;
          global.QuizStore.saveExamState(state.deck.id, state.exam);
        }
        renderAll();
      }
      return;
    }

    if (ev.key === "ArrowRight" || key === "j") {
      if (curIdx >= 0 && curIdx < filtered.length - 1) {
        ev.preventDefault();
        const nextId = filtered[curIdx + 1].id;
        if (state.mode === "practice") {
          state.practice.currentQuestionId = nextId;
          global.QuizStore.savePracticeState(state.deck.id, state.practice);
        } else {
          state.exam.currentQuestionId = nextId;
          global.QuizStore.saveExamState(state.deck.id, state.exam);
        }
        renderAll();
      }
      return;
    }

    if (ev.key === "Enter" && state.mode === "practice") {
      const rec = state.practice.answers[curQ.id];
      if (rec && rec.selected && !rec.checked) {
        ev.preventDefault();
        rec.checked = true;
        rec.isCorrect = rec.selected === curQ.answer;
        rec.attempts = (rec.attempts || 0) + 1;
        rec.updatedAt = Date.now();
        global.QuizStore.savePracticeState(state.deck.id, state.practice);
        renderAll();
      }
      return;
    }

    if (key === "f") {
      ev.preventDefault();
      if (state.mode === "practice") {
        const rec = state.practice.answers[curQ.id] || {
          selected: null,
          checked: false,
          isCorrect: null,
          flagged: false,
          attempts: 0,
          updatedAt: Date.now(),
        };
        rec.flagged = !rec.flagged;
        rec.updatedAt = Date.now();
        state.practice.answers[curQ.id] = rec;
        global.QuizStore.savePracticeState(state.deck.id, state.practice);
      } else if (state.exam) {
        if (state.exam.flagged[curQ.id]) delete state.exam.flagged[curQ.id];
        else state.exam.flagged[curQ.id] = true;
        global.QuizStore.saveExamState(state.deck.id, state.exam);
      }
      renderAll();
    }
  }

  function bindEvents() {
    dom.btnToggleDrawer.addEventListener("click", openDrawer);
    dom.btnCloseDrawer.addEventListener("click", closeDrawer);
    dom.sidebarBackdrop.addEventListener("click", closeDrawer);

    dom.btnToggleTheme.addEventListener("click", () => {
      state.prefs.theme = state.prefs.theme === "dark" ? "light" : "dark";
      global.QuizStore.savePrefs(state.prefs);
      applyThemeIcon();
    });

    dom.btnModePractice.addEventListener("click", () => {
      if (state.mode === "practice") return;
      cancelPendingSearch();
      state.mode = "practice";
      state.prefs.lastMode = "practice";
      global.QuizStore.savePrefs(state.prefs);
      renderAll();
    });

    dom.btnModeExam.addEventListener("click", () => {
      if (state.mode === "exam") return;
      cancelPendingSearch();
      state.mode = "exam";
      state.prefs.lastMode = "exam";
      global.QuizStore.savePrefs(state.prefs);
      if (!state.exam) state.examSubView = "setup";
      else if (state.exam.status === "in_progress") state.examSubView = "active";
      else state.examSubView = "results";
      renderAll();
    });

    dom.btnToggleGroup.addEventListener("click", () => {
      state.prefs.groupByChapter = !state.prefs.groupByChapter;
      global.QuizStore.savePrefs(state.prefs);
      renderAll();
    });

    const onFilterChange = (field, value) => {
      const f = activeFiltersRef();
      f[field] = value;
      if (state.mode === "practice") {
        global.QuizStore.savePracticeState(state.deck.id, state.practice);
      }
      renderAll();
    };

    const onSearchInput = () => {
      const val = dom.filterSearch.value;
      const f = activeFiltersRef();
      f.search = val;
      if (state.searchDebounceHandle !== null) {
        window.clearTimeout(state.searchDebounceHandle);
      }
      state.searchDebounceHandle = window.setTimeout(() => {
        state.searchDebounceHandle = null;
        if (state.mode === "practice") {
          global.QuizStore.savePracticeState(state.deck.id, state.practice);
          const scope = state.deck.questions;
          const filtered = global.QuizFilters.filterPracticeQuestions(
            scope,
            state.practice.filters,
            state.practice.answers
          );
          dom.filterCount.textContent = "Hiển thị " + filtered.length + "/" + scope.length + " câu";
          const hasActive =
            val.trim() !== "" ||
            state.practice.filters.chapterId !== "all" ||
            state.practice.filters.difficulty !== "all" ||
            state.practice.filters.type !== "all" ||
            state.practice.filters.status !== "all";
          dom.btnClearFilters.classList.toggle("is-hidden", !hasActive);
          const prevId = state.practice.currentQuestionId;
          const stillVisible = filtered.some((q) => q.id === prevId);
          if (!stillVisible) {
            renderAll();
          } else {
            global.QuizSidebarUI.renderGrid(
              dom.gridContainer,
              filtered,
              state.deck,
              prevId,
              state.prefs.groupByChapter,
              (q) => {
                const rec = state.practice.answers[q.id];
                if (!rec) return { state: "unanswered", flagged: false };
                if (rec.checked) {
                  return { state: rec.isCorrect ? "correct" : "wrong", flagged: rec.flagged };
                }
                return { state: rec.selected ? "selected" : "unanswered", flagged: rec.flagged };
              },
              (qId) => {
                state.practice.currentQuestionId = qId;
                global.QuizStore.savePracticeState(state.deck.id, state.practice);
                closeDrawer();
                renderAll();
                scrollQuestionTop();
              }
            );
          }
        } else {
          renderAll();
        }
      }, 140);
    };

    dom.filterSearch.addEventListener("input", onSearchInput);
    dom.filterChapter.addEventListener("change", () => onFilterChange("chapterId", dom.filterChapter.value));
    dom.filterDifficulty.addEventListener("change", () => onFilterChange("difficulty", dom.filterDifficulty.value));
    dom.filterType.addEventListener("change", () => onFilterChange("type", dom.filterType.value));
    dom.filterStatus.addEventListener("change", () => onFilterChange("status", dom.filterStatus.value));
    dom.btnClearFilters.addEventListener("click", clearCurrentFilters);

    dom.btnOpenInfo.addEventListener("click", () => openInfoModal(state.infoTab));
    dom.btnCloseInfo.addEventListener("click", closeInfoModal);
    dom.infoModal.addEventListener("click", (ev) => {
      if (ev.target === dom.infoModal) closeInfoModal();
    });
    dom.infoTabButtons.forEach((btn, idx) => {
      btn.addEventListener("click", () => openInfoModal(btn.dataset.tab));
      btn.addEventListener("keydown", (ev) => {
        const len = dom.infoTabButtons.length;
        let nextIdx = null;
        if (ev.key === "ArrowRight") nextIdx = (idx + 1) % len;
        else if (ev.key === "ArrowLeft") nextIdx = (idx - 1 + len) % len;
        else if (ev.key === "Home") nextIdx = 0;
        else if (ev.key === "End") nextIdx = len - 1;
        if (nextIdx !== null) {
          ev.preventDefault();
          openInfoModal(dom.infoTabButtons[nextIdx].dataset.tab, true);
        }
      });
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 1024 && dom.sidebar.classList.contains("is-open")) {
        closeDrawer(true);
      }
    });

    dom.deckSwitcher.addEventListener("change", () => {
      const entry = state.manifest.decks.find((d) => d.id === dom.deckSwitcher.value);
      if (entry) loadAndActivateDeck(entry);
    });

    document.addEventListener("keydown", handleGlobalKeydown);
  }

  async function loadAndActivateDeck(deckEntry) {
    cancelPendingSearch();
    stopTimer();
    const deck = await global.QuizDataLoader.loadDeck(deckEntry);
    state.deck = deck;
    state.questionMap = new Map(deck.questions.map((q) => [q.id, q]));
    state.chapterMap = new Map(deck.chapters.map((ch) => [ch.id, ch]));

    state.prefs.lastDeckId = deck.id;
    global.QuizStore.savePrefs(state.prefs);

    state.practice = global.QuizStore.loadPracticeState(deck.id);
    if (
      !state.practice.currentQuestionId ||
      !state.questionMap.has(state.practice.currentQuestionId)
    ) {
      state.practice.currentQuestionId = deck.questions[0] ? deck.questions[0].id : null;
    }

    state.exam = global.QuizStore.loadExamState(deck.id);
    state.examFilters = global.QuizStore.defaultFilters();
    state.examDraftConfig = {
      chapterIds: new Set(deck.chapters.map((ch) => ch.id)),
      difficulty: "all",
      questionCount: Math.min(40, deck.questions.length),
      timerMinutes: 30,
      shuffleQuestions: false,
    };
    state.history = global.QuizStore.loadHistory(deck.id);

    state.mode = state.prefs.lastMode === "exam" ? "exam" : "practice";
    if (!state.exam) state.examSubView = "setup";
    else if (state.exam.status === "in_progress") state.examSubView = "active";
    else state.examSubView = "results";

    dom.brandTitle.textContent = deckEntry.shortTitle || deck.title;
    dom.deckSubtitle.textContent =
      deck.questions.length + " câu · " + deck.chapters.length + " chương";
    document.title = (deckEntry.shortTitle || deck.title) + " — Ôn tập trắc nghiệm";

    renderAll();
  }

  async function init() {
    cacheDom();
    state.prefs = global.QuizStore.loadPrefs();
    applyIcons();
    bindEvents();

    try {
      state.manifest = await global.QuizDataLoader.loadManifest();
      if (state.manifest.decks.length > 1) {
        dom.deckSwitcherWrap.classList.remove("is-hidden");
        dom.deckSwitcher.replaceChildren();
        for (const d of state.manifest.decks) {
          const opt = document.createElement("option");
          opt.value = d.id;
          opt.textContent = d.shortTitle || d.title;
          dom.deckSwitcher.appendChild(opt);
        }
      }

      const preferred =
        state.manifest.decks.find((d) => d.id === state.prefs.lastDeckId) ||
        state.manifest.decks.find((d) => d.id === state.manifest.defaultDeckId) ||
        state.manifest.decks[0];
      dom.deckSwitcher.value = preferred.id;
      await loadAndActivateDeck(preferred);

      if (!global.QuizStore.isAvailable()) {
        global.QuizModals.showToast(
          "Trình duyệt đang chặn localStorage — tiến độ sẽ không lưu sau khi tải lại."
        );
      }
    } catch (err) {
      dom.viewPractice.replaceChildren();
      const card = document.createElement("div");
      card.className = "card empty-state";
      const h = document.createElement("h3");
      h.textContent = "Không tải được dữ liệu câu hỏi";
      const p = document.createElement("p");
      p.textContent = err && err.message ? err.message : "Vui lòng kiểm tra file dữ liệu.";
      card.appendChild(h);
      card.appendChild(p);
      dom.viewPractice.appendChild(card);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
