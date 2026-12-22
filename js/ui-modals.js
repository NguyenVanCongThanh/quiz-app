/* Modals (Info/Appendix/History/Shortcuts+Backup, Confirm) and Toast helper. */
(function (global) {
  "use strict";

  function showToast(message) {
    const region = document.getElementById("toast-region");
    if (!region) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    region.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 2800);
  }

  function getFocusableElements(container) {
    if (!container) return [];
    const selector = [
      "a[href]",
      "button:not([disabled])",
      "input:not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])",
      "[tabindex]:not([tabindex='-1'])",
    ].join(", ");
    return Array.from(container.querySelectorAll(selector)).filter(
      (el) => el.offsetParent !== null || el.classList.contains("sr-only")
    );
  }

  function trapFocusKeydown(ev, container) {
    if (ev.key !== "Tab") return;
    const focusables = getFocusableElements(container);
    if (focusables.length === 0) {
      ev.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (ev.shiftKey) {
      if (document.activeElement === first || !container.contains(document.activeElement)) {
        ev.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !container.contains(document.activeElement)) {
      ev.preventDefault();
      first.focus();
    }
  }

  function openConfirm(opts) {
    return new Promise((resolve) => {
      const modal = document.getElementById("confirm-modal");
      const titleEl = document.getElementById("confirm-modal-title");
      const bodyEl = document.getElementById("confirm-modal-body");
      const cancelBtn = document.getElementById("btn-confirm-cancel");
      const okBtn = document.getElementById("btn-confirm-ok");
      const prevFocus = document.activeElement;

      titleEl.textContent = opts.title || "Xác nhận";
      bodyEl.replaceChildren();
      const p = document.createElement("p");
      p.textContent = opts.message || "Bạn có chắc chắn muốn tiếp tục?";
      bodyEl.appendChild(p);
      if (opts.detail) {
        const sub = document.createElement("p");
        sub.className = "filter-count";
        sub.textContent = opts.detail;
        bodyEl.appendChild(sub);
      }

      okBtn.textContent = opts.confirmLabel || "Xác nhận";
      cancelBtn.textContent = opts.cancelLabel || "Hủy";
      okBtn.className = "btn " + (opts.danger ? "btn-danger-outline" : "btn-primary");

      const finish = (result) => {
        modal.classList.add("is-hidden");
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        modal.removeEventListener("click", onBackdrop);
        document.removeEventListener("keydown", onKey, true);
        if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
          prevFocus.focus();
        }
        resolve(result);
      };

      const onOk = () => finish(true);
      const onCancel = () => finish(false);
      const onBackdrop = (ev) => {
        if (ev.target === modal) finish(false);
      };
      const onKey = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          finish(false);
          return;
        }
        trapFocusKeydown(ev, modal);
      };

      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      modal.addEventListener("click", onBackdrop);
      document.addEventListener("keydown", onKey, true);
      modal.classList.remove("is-hidden");
      if (opts.danger) cancelBtn.focus();
      else okBtn.focus();
    });
  }

  function renderInfoTab(container, tabName, ctx) {
    container.replaceChildren();
    const { deck, history, onExport, onImport } = ctx;

    if (tabName === "appendix") {
      if (!deck.appendix || !deck.appendix.rows || deck.appendix.rows.length === 0) {
        const p = document.createElement("p");
        p.textContent = "Bộ đề này không có phụ lục ghi chú.";
        container.appendChild(p);
        return;
      }
      const h = document.createElement("h3");
      h.className = "modal-section-heading";
      h.textContent = deck.appendix.title;
      container.appendChild(h);

      if (deck.appendix.introMarkdown) {
        const intro = document.createElement("div");
        intro.className = "md-content modal-intro";
        global.QuizMarkdown.renderBlocks(intro, deck.appendix.introMarkdown);
        container.appendChild(intro);
      }

      container.appendChild(
        global.QuizMarkdown.createTableElement(deck.appendix.columns, deck.appendix.rows)
      );
      return;
    }

    if (tabName === "overview") {
      if (deck.notes && deck.notes.overviewMarkdown) {
        const box = document.createElement("div");
        box.className = "info-kv md-content";
        const lbl = document.createElement("strong");
        lbl.textContent = "Mục tiêu bộ đề";
        box.appendChild(lbl);
        global.QuizMarkdown.renderBlocks(box, deck.notes.overviewMarkdown);
        container.appendChild(box);
      }

      if (deck.environment) {
        const envBox = document.createElement("div");
        envBox.className = "info-kv";
        const lbl = document.createElement("strong");
        lbl.textContent = "Môi trường tham chiếu";
        const txt = document.createElement("span");
        txt.textContent = deck.environment;
        envBox.appendChild(lbl);
        envBox.appendChild(txt);
        container.appendChild(envBox);
      }

      if (deck.references && deck.references.length > 0) {
        const refBox = document.createElement("div");
        refBox.className = "info-kv md-content";
        const lbl = document.createElement("strong");
        lbl.textContent = "Tài liệu tham chiếu gốc";
        const ul = document.createElement("ul");
        ul.className = "modal-list";
        for (const r of deck.references) {
          const li = document.createElement("li");
          global.QuizMarkdown.renderInline(li, r);
          ul.appendChild(li);
        }
        refBox.appendChild(lbl);
        refBox.appendChild(ul);
        container.appendChild(refBox);
      }

      if (deck.notes && deck.notes.studyTipMarkdown) {
        const tipBox = document.createElement("div");
        tipBox.className = "info-kv md-content";
        const lbl = document.createElement("strong");
        lbl.textContent = "Gợi ý ôn tập";
        tipBox.appendChild(lbl);
        global.QuizMarkdown.renderBlocks(tipBox, deck.notes.studyTipMarkdown);
        container.appendChild(tipBox);
      }
      return;
    }

    if (tabName === "history") {
      if (!history || history.length === 0) {
        const p = document.createElement("p");
        p.className = "filter-count";
        p.textContent = "Chưa có lần nộp bài kiểm tra nào được lưu.";
        container.appendChild(p);
        return;
      }

      const list = document.createElement("div");
      list.className = "history-list";
      for (const h of history) {
        const row = document.createElement("div");
        row.className = "history-row";

        const left = document.createElement("div");
        const dt = new Date(h.submittedAt || Date.now());
        const title = document.createElement("strong");
        title.textContent = h.correct + "/" + h.total + " câu đúng (" + h.scorePct + "%)";
        const sub = document.createElement("div");
        sub.className = "filter-count";
        sub.textContent =
          dt.toLocaleString("vi-VN") +
          " · Thời gian: " +
          global.QuizExamUI.formatDuration(h.elapsedSec);
        left.appendChild(title);
        left.appendChild(sub);

        const badge = document.createElement("span");
        badge.className =
          "badge " +
          (h.scorePct >= 80
            ? "badge-diff-nb"
            : h.scorePct >= 60
              ? "badge-diff-th"
              : h.scorePct >= 40
                ? "badge-diff-vd"
                : "badge-diff-vdnc");
        badge.textContent = h.scorePct + "%";

        row.appendChild(left);
        row.appendChild(badge);
        list.appendChild(row);
      }
      container.appendChild(list);
      return;
    }

    if (tabName === "shortcuts") {
      const table = global.QuizMarkdown.createTableElement(
        ["Phím tắt", "Tác dụng"],
        [
          ["`A`–`D` hoặc `1`–`4`", "Chọn / đổi đáp án"],
          ["`Enter`", "Kiểm tra đáp án (Chế độ Luyện tập)"],
          ["`←` / `→` hoặc `K` / `J`", "Chuyển sang câu trước / câu sau"],
          ["`F`", "Đánh dấu / bỏ đánh dấu câu cần ôn lại"],
          ["`Esc`", "Đóng hộp thoại / ngăn kéo điều hướng"],
        ]
      );
      container.appendChild(table);

      const backupBox = document.createElement("div");
      backupBox.className = "info-kv info-kv-spaced";
      const lbl = document.createElement("strong");
      lbl.textContent = "Sao lưu tiến độ học tập (JSON)";
      const note = document.createElement("p");
      note.className = "info-kv-note";
      note.textContent =
        "Dữ liệu tiến độ chỉ lưu cục bộ trên trình duyệt này. Bạn có thể xuất ra file JSON để sao lưu hoặc chuyển sang máy khác.";

      const btnRow = document.createElement("div");
      btnRow.className = "backup-actions";

      const expBtn = document.createElement("button");
      expBtn.type = "button";
      expBtn.className = "btn btn-sm btn-secondary";
      expBtn.textContent = "Xuất tiến độ (.json)";
      expBtn.addEventListener("click", onExport);

      const impLabel = document.createElement("label");
      impLabel.className = "btn btn-sm btn-secondary";
      impLabel.textContent = "Nhập tiến độ (.json)";
      const impInput = document.createElement("input");
      impInput.type = "file";
      impInput.accept = "application/json,.json";
      impInput.className = "sr-only";
      impInput.addEventListener("change", () => {
        if (impInput.files && impInput.files[0]) {
          onImport(impInput.files[0]);
          impInput.value = "";
        }
      });
      impLabel.appendChild(impInput);

      btnRow.appendChild(expBtn);
      btnRow.appendChild(impLabel);
      backupBox.appendChild(lbl);
      backupBox.appendChild(note);
      backupBox.appendChild(btnRow);
      container.appendChild(backupBox);
    }
  }

  global.QuizModals = {
    getFocusableElements,
    trapFocusKeydown,
    showToast,
    openConfirm,
    renderInfoTab,
  };
})(window);
