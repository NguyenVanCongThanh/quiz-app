/* Renders a single question card for Practice, Active Exam, and Exam Review modes. */
(function (global) {
  "use strict";

  function difficultyBadgeClass(diff) {
    if (diff === "Nhận biết") return "badge badge-diff-nb";
    if (diff === "Thông hiểu") return "badge badge-diff-th";
    if (diff === "Vận dụng") return "badge badge-diff-vd";
    if (diff === "Vận dụng nâng cao") return "badge badge-diff-vdnc";
    return "badge";
  }

  function createReviewPanel(question, selectedKey, codeWrap, callbacks) {
    const isCorrect = selectedKey === question.answer;
    const isUnanswered = !selectedKey;

    const panel = document.createElement("section");
    panel.className = "review-panel " + (isUnanswered ? "is-unanswered" : isCorrect ? "is-correct" : "is-wrong");
    panel.setAttribute("aria-live", "polite");

    const header = document.createElement("div");
    header.className = "review-header";

    const titleWrap = document.createElement("span");
    titleWrap.className = "review-header-title";
    titleWrap.appendChild(global.QuizIcons.createIcon(isCorrect ? "check" : isUnanswered ? "info" : "x"));

    const titleText = document.createElement("span");
    if (isUnanswered) {
      titleText.textContent = "Bạn chưa trả lời câu này — Đáp án đúng: " + question.answer;
    } else if (isCorrect) {
      titleText.textContent = "Chính xác! Đáp án đúng là " + question.answer;
    } else {
      titleText.textContent = "Chưa chính xác (bạn chọn " + selectedKey + ") — Đáp án đúng: " + question.answer;
    }
    titleWrap.appendChild(titleText);
    header.appendChild(titleWrap);

    if (question.explanation && question.explanation.note) {
      const noteBadge = document.createElement("span");
      noteBadge.className = "badge badge-note";
      noteBadge.textContent = question.explanation.note;
      header.appendChild(noteBadge);
    }

    panel.appendChild(header);

    const body = document.createElement("div");
    body.className = "review-body";

    const expTitle = document.createElement("h2");
    expTitle.className = "review-section-title";
    expTitle.textContent = "Giải thích chi tiết";
    body.appendChild(expTitle);

    const summaryEl = document.createElement("div");
    summaryEl.className = "md-content";
    const summaryMd =
      (question.explanation && question.explanation.summaryMarkdown) ||
      (question.explanation && question.explanation.rawMarkdown) ||
      "";
    global.QuizMarkdown.renderBlocks(summaryEl, summaryMd, {
      codeWrap,
      onToggleWrap: callbacks.onToggleWrap,
      onCopy: callbacks.onCopyCode,
    });
    body.appendChild(summaryEl);

    if (question.explanation && question.explanation.eliminationMarkdown) {
      const elimBox = document.createElement("div");
      elimBox.className = "elimination-box";

      const elimTitle = document.createElement("h2");
      elimTitle.className = "review-section-title";
      elimTitle.textContent = "Phân tích loại trừ";
      elimBox.appendChild(elimTitle);

      const elimContent = document.createElement("div");
      elimContent.className = "md-content";
      global.QuizMarkdown.renderBlocks(elimContent, question.explanation.eliminationMarkdown, {
        codeWrap,
        onToggleWrap: callbacks.onToggleWrap,
        onCopy: callbacks.onCopyCode,
      });
      elimBox.appendChild(elimContent);
      body.appendChild(elimBox);
    }

    panel.appendChild(body);
    return panel;
  }

  function renderQuestionCard(container, config) {
    const {
      question,
      chapter,
      mode,            // "practice" | "exam-active" | "exam-review"
      positionIndex,   // 0-based within visible list
      totalVisible,
      selectedKey,
      isChecked,       // Only meaningful in practice (always false in exam-active, true in exam-review)
      isFlagged,
      codeWrap,
      canPrev,
      canNext,
      banner,          // optional { text, warn, actionLabel, onAction }
      callbacks,
    } = config;

    container.replaceChildren();

    if (banner) {
      const b = document.createElement("div");
      b.className = "banner" + (banner.warn ? " is-warn" : "");
      const msg = document.createElement("span");
      msg.textContent = banner.text;
      b.appendChild(msg);
      if (banner.actionLabel && typeof banner.onAction === "function") {
        const bBtn = document.createElement("button");
        bBtn.type = "button";
        bBtn.className = "btn btn-sm btn-secondary";
        bBtn.textContent = banner.actionLabel;
        bBtn.addEventListener("click", banner.onAction);
        b.appendChild(bBtn);
      }
      container.appendChild(b);
    }

    if (!question) {
      const card = document.createElement("div");
      card.className = "card empty-state";
      const h = document.createElement("h3");
      h.textContent = "Không tìm thấy câu hỏi nào";
      const p = document.createElement("p");
      p.textContent = "Thử thay đổi từ khóa tìm kiếm hoặc xóa bớt bộ lọc hiện tại.";
      card.appendChild(h);
      card.appendChild(p);
      if (typeof callbacks.onClearFilters === "function") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-primary";
        btn.textContent = "Xóa bộ lọc";
        btn.addEventListener("click", callbacks.onClearFilters);
        card.appendChild(btn);
      }
      container.appendChild(card);
      return;
    }

    const revealAnswer = mode === "exam-review" || (mode === "practice" && isChecked);

    const card = document.createElement("article");
    card.className = "card question-card";

    // Header metadata
    const meta = document.createElement("div");
    meta.className = "question-meta";

    const metaLeft = document.createElement("div");
    metaLeft.className = "question-meta-left";

    const qIdx = document.createElement("h1");
    qIdx.className = "question-index";
    qIdx.textContent = "Câu " + question.number;
    metaLeft.appendChild(qIdx);

    const pos = document.createElement("span");
    pos.className = "question-position";
    pos.textContent = "(" + (positionIndex + 1) + "/" + totalVisible + ")";
    metaLeft.appendChild(pos);

    if (chapter) {
      const chBadge = document.createElement("span");
      chBadge.className = "badge badge-chapter";
      chBadge.textContent = "Chương " + chapter.number + ": " + chapter.shortTitle;
      chBadge.title = chapter.title;
      metaLeft.appendChild(chBadge);
    }

    const diffBadge = document.createElement("span");
    diffBadge.className = difficultyBadgeClass(question.difficulty);
    diffBadge.textContent = question.difficulty;
    metaLeft.appendChild(diffBadge);

    const typeBadge = document.createElement("span");
    typeBadge.className = "badge";
    typeBadge.textContent = question.type;
    metaLeft.appendChild(typeBadge);

    if (question.explanation && question.explanation.note && revealAnswer) {
      const nBadge = document.createElement("span");
      nBadge.className = "badge badge-note";
      nBadge.textContent = question.explanation.note;
      metaLeft.appendChild(nBadge);
    }

    const flagBtn = document.createElement("button");
    flagBtn.type = "button";
    flagBtn.className = "btn btn-sm btn-flag" + (isFlagged ? " is-active" : "");
    flagBtn.setAttribute("aria-pressed", String(Boolean(isFlagged)));
    flagBtn.appendChild(global.QuizIcons.createIcon("flag", { filled: Boolean(isFlagged) }));
    const flagText = document.createElement("span");
    flagText.textContent = isFlagged ? "Đã đánh dấu" : "Đánh dấu";
    flagBtn.appendChild(flagText);
    flagBtn.addEventListener("click", () => callbacks.onToggleFlag(question.id));

    meta.appendChild(metaLeft);
    meta.appendChild(flagBtn);
    card.appendChild(meta);

    // Stem content (multi-part Markdown: prose, code, tables, lists, LaTeX)
    const stemEl = document.createElement("div");
    stemEl.className = "md-content";
    global.QuizMarkdown.renderBlocks(stemEl, question.stemMarkdown, {
      codeWrap,
      onToggleWrap: callbacks.onToggleWrap,
      onCopy: callbacks.onCopyCode,
    });
    card.appendChild(stemEl);

    // Options A-D (order intentionally preserved so explanation *Loại trừ* stays accurate)
    const optList = document.createElement("div");
    optList.className = "options-list";
    optList.setAttribute("role", "radiogroup");
    optList.setAttribute("aria-label", "Các lựa chọn cho câu " + question.number);

    const optButtons = [];
    const activeRadioIdx = Math.max(
      0,
      question.options.findIndex((o) => o.key === selectedKey)
    );

    question.options.forEach((opt, idx) => {
      const isSelected = selectedKey === opt.key;
      const isRightOption = opt.key === question.answer;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(isSelected));
      btn.tabIndex = revealAnswer ? -1 : idx === activeRadioIdx ? 0 : -1;
      btn.dataset.optionKey = opt.key;

      let statusLabel = null;
      if (revealAnswer) {
        btn.disabled = true;
        if (isRightOption && isSelected) {
          btn.classList.add("is-correct");
          statusLabel = { icon: "check", text: "Đúng" };
        } else if (!isRightOption && isSelected) {
          btn.classList.add("is-wrong");
          statusLabel = { icon: "x", text: "Bạn chọn" };
        } else if (isRightOption && !isSelected) {
          btn.classList.add("is-missed");
          statusLabel = { icon: "check", text: "Đáp án đúng" };
        }
      } else if (isSelected) {
        btn.classList.add("is-selected");
      }

      const keyBox = document.createElement("span");
      keyBox.className = "option-key";
      keyBox.textContent = opt.key;

      const textBox = document.createElement("span");
      textBox.className = "option-text";
      global.QuizMarkdown.renderInline(textBox, opt.markdown);

      btn.appendChild(keyBox);
      btn.appendChild(textBox);

      if (statusLabel) {
        const tag = document.createElement("span");
        tag.className = "option-status-tag";
        tag.appendChild(global.QuizIcons.createIcon(statusLabel.icon));
        const tagTxt = document.createElement("span");
        tagTxt.textContent = statusLabel.text;
        tag.appendChild(tagTxt);
        btn.appendChild(tag);
      }

      if (!revealAnswer) {
        btn.addEventListener("click", () => callbacks.onSelectOption(question.id, opt.key));
      }

      optButtons.push(btn);
      optList.appendChild(btn);
    });

    if (!revealAnswer) {
      optList.addEventListener("keydown", (ev) => {
        if (!["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(ev.key)) return;
        const currentIdx = optButtons.indexOf(document.activeElement);
        if (currentIdx === -1) return;
        ev.preventDefault();
        ev.stopPropagation();
        const delta = ev.key === "ArrowDown" || ev.key === "ArrowRight" ? 1 : -1;
        const nextIdx = (currentIdx + delta + optButtons.length) % optButtons.length;
        const nextKey = question.options[nextIdx].key;
        callbacks.onSelectOption(question.id, nextKey);
        window.requestAnimationFrame(() => {
          const refreshed = document.querySelector(
            '.options-list .option-btn[data-option-key="' + nextKey + '"]'
          );
          if (refreshed && typeof refreshed.focus === "function") {
            refreshed.focus();
          }
        });
      });
    }

    card.appendChild(optList);

    // Action Bar
    const actionBar = document.createElement("div");
    actionBar.className = "action-bar";

    const navPrevBtn = document.createElement("button");
    navPrevBtn.type = "button";
    navPrevBtn.className = "btn btn-secondary";
    navPrevBtn.disabled = !canPrev;
    navPrevBtn.appendChild(global.QuizIcons.createIcon("arrowLeft"));
    navPrevBtn.appendChild(document.createTextNode("Câu trước"));
    navPrevBtn.addEventListener("click", callbacks.onPrev);

    const centerGroup = document.createElement("div");
    centerGroup.className = "action-group";

    if (mode === "practice") {
      if (!isChecked) {
        const checkBtn = document.createElement("button");
        checkBtn.type = "button";
        checkBtn.className = "btn btn-primary";
        checkBtn.disabled = !selectedKey;
        checkBtn.appendChild(global.QuizIcons.createIcon("check"));
        checkBtn.appendChild(document.createTextNode("Kiểm tra đáp án"));
        checkBtn.addEventListener("click", () => callbacks.onCheck(question.id));
        centerGroup.appendChild(checkBtn);
      } else {
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "btn btn-secondary";
        retryBtn.appendChild(global.QuizIcons.createIcon("refresh"));
        retryBtn.appendChild(document.createTextNode("Thử lại câu này"));
        retryBtn.addEventListener("click", () => callbacks.onRetrySingle(question.id));
        centerGroup.appendChild(retryBtn);
      }
    } else if (mode === "exam-active") {
      const submitBtn = document.createElement("button");
      submitBtn.type = "button";
      submitBtn.className = "btn btn-primary";
      submitBtn.textContent = "Nộp bài";
      submitBtn.addEventListener("click", callbacks.onSubmitExam);
      centerGroup.appendChild(submitBtn);
    } else if (mode === "exam-review") {
      const summaryBtn = document.createElement("button");
      summaryBtn.type = "button";
      summaryBtn.className = "btn btn-secondary";
      summaryBtn.textContent = "Về bảng kết quả";
      summaryBtn.addEventListener("click", callbacks.onBackToResults);
      centerGroup.appendChild(summaryBtn);
    }

    const navNextBtn = document.createElement("button");
    navNextBtn.type = "button";
    navNextBtn.className = "btn btn-secondary";
    navNextBtn.disabled = !canNext;
    navNextBtn.appendChild(document.createTextNode("Câu sau"));
    navNextBtn.appendChild(global.QuizIcons.createIcon("arrowRight"));
    navNextBtn.addEventListener("click", callbacks.onNext);

    actionBar.appendChild(navPrevBtn);
    actionBar.appendChild(centerGroup);
    actionBar.appendChild(navNextBtn);
    card.appendChild(actionBar);

    // Review panel (strictly hidden during exam-active and unchecked practice)
    if (revealAnswer) {
      card.appendChild(createReviewPanel(question, selectedKey, codeWrap, callbacks));
    }

    // Compact keyboard hint (desktop readability)
    const hint = document.createElement("div");
    hint.className = "shortcut-hint";
    const hints =
      mode === "practice"
        ? [
            ["A–D / 1–4", "chọn đáp án"],
            ["Enter", "kiểm tra"],
            ["← / →", "chuyển câu"],
            ["F", "đánh dấu"],
          ]
        : [
            ["A–D / 1–4", "chọn / đổi"],
            ["← / →", "chuyển câu"],
            ["F", "đánh dấu"],
          ];
    for (const [key, desc] of hints) {
      const item = document.createElement("span");
      const kbd = document.createElement("kbd");
      kbd.textContent = key;
      item.appendChild(kbd);
      item.appendChild(document.createTextNode(" " + desc));
      hint.appendChild(item);
    }
    card.appendChild(hint);

    container.appendChild(card);
  }

  global.QuizQuestionUI = { renderQuestionCard };
})(window);
