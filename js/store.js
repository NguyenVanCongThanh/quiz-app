/* Versioned localStorage state manager (strict isolation between Practice and Exam modes). */
(function (global) {
  "use strict";

  const PREFIX = "quiz_app:v1:";
  const VALID_KEYS = new Set(["A", "B", "C", "D"]);
  const MAX_HISTORY = 20;

  let storageAvailable = true;
  try {
    const testKey = PREFIX + "__probe__";
    window.localStorage.setItem(testKey, "1");
    window.localStorage.removeItem(testKey);
  } catch (_err) {
    storageAvailable = false;
  }

  function readJson(key, fallback) {
    if (!storageAvailable) return fallback;
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    if (!storageAvailable) return false;
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function defaultPrefs() {
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    return {
      theme: prefersDark ? "dark" : "light",
      codeWrap: false,
      groupByChapter: true,
      lastDeckId: null,
      lastMode: "practice",
    };
  }

  function loadPrefs() {
    const stored = readJson("prefs", {});
    const def = defaultPrefs();
    return {
      theme: stored.theme === "dark" || stored.theme === "light" ? stored.theme : def.theme,
      codeWrap: typeof stored.codeWrap === "boolean" ? stored.codeWrap : def.codeWrap,
      groupByChapter: typeof stored.groupByChapter === "boolean" ? stored.groupByChapter : def.groupByChapter,
      lastDeckId: typeof stored.lastDeckId === "string" ? stored.lastDeckId : null,
      lastMode: stored.lastMode === "exam" ? "exam" : "practice",
    };
  }

  function savePrefs(prefs) {
    writeJson("prefs", prefs);
  }

  function defaultFilters() {
    return {
      search: "",
      chapterId: "all",
      difficulty: "all",
      type: "all",
      status: "all",
    };
  }

  function defaultPracticeState() {
    return {
      answers: {},       // qId -> { selected: 'A'|'B'|'C'|'D'|null, checked: bool, isCorrect: bool|null, flagged: bool, attempts: number, updatedAt: number }
      currentQuestionId: null,
      filters: defaultFilters(),
    };
  }

  function isSafeQuestionId(qId) {
    return typeof qId === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(qId) &&
      qId !== "__proto__" && qId !== "constructor" && qId !== "prototype";
  }

  function sanitizeAnswerRecord(rec) {
    if (!rec || typeof rec !== "object") return null;
    const selected = VALID_KEYS.has(rec.selected) ? rec.selected : null;
    const checked = Boolean(rec.checked && selected);
    return {
      selected,
      checked,
      isCorrect: checked && typeof rec.isCorrect === "boolean" ? rec.isCorrect : null,
      flagged: Boolean(rec.flagged),
      attempts: Number.isInteger(rec.attempts) && rec.attempts >= 0 ? rec.attempts : 0,
      updatedAt: typeof rec.updatedAt === "number" ? rec.updatedAt : Date.now(),
    };
  }

  function loadPracticeState(deckId) {
    const raw = readJson("deck:" + deckId + ":practice", {});
    const state = defaultPracticeState();
    if (raw.answers && typeof raw.answers === "object") {
      for (const [qId, rec] of Object.entries(raw.answers)) {
        if (!isSafeQuestionId(qId)) continue;
        const clean = sanitizeAnswerRecord(rec);
        if (clean) state.answers[qId] = clean;
      }
    }
    if (typeof raw.currentQuestionId === "string") {
      state.currentQuestionId = raw.currentQuestionId;
    }
    if (raw.filters && typeof raw.filters === "object") {
      state.filters = {
        search: typeof raw.filters.search === "string" ? raw.filters.search : "",
        chapterId: typeof raw.filters.chapterId === "string" ? raw.filters.chapterId : "all",
        difficulty: typeof raw.filters.difficulty === "string" ? raw.filters.difficulty : "all",
        type: typeof raw.filters.type === "string" ? raw.filters.type : "all",
        status: typeof raw.filters.status === "string" ? raw.filters.status : "all",
      };
    }
    return state;
  }

  function savePracticeState(deckId, state) {
    writeJson("deck:" + deckId + ":practice", state);
  }

  function loadExamState(deckId) {
    const raw = readJson("deck:" + deckId + ":exam", null);
    if (!raw || !Array.isArray(raw.questionIds) || raw.questionIds.length === 0) {
      return null;
    }
    const answers = {};
    if (raw.answers && typeof raw.answers === "object") {
      for (const [qId, key] of Object.entries(raw.answers)) {
        if (isSafeQuestionId(qId) && VALID_KEYS.has(key)) answers[qId] = key;
      }
    }
    const flagged = {};
    if (raw.flagged && typeof raw.flagged === "object") {
      for (const [qId, val] of Object.entries(raw.flagged)) {
        if (isSafeQuestionId(qId) && val) flagged[qId] = true;
      }
    }
    return {
      status: raw.status === "submitted" ? "submitted" : "in_progress",
      questionIds: raw.questionIds.filter((x) => typeof x === "string"),
      currentQuestionId: typeof raw.currentQuestionId === "string" ? raw.currentQuestionId : raw.questionIds[0],
      answers,
      flagged,
      shuffleQuestions: Boolean(raw.shuffleQuestions),
      durationSec: Number.isFinite(raw.durationSec) && raw.durationSec > 0 ? Math.floor(raw.durationSec) : null,
      startedAt: typeof raw.startedAt === "number" ? raw.startedAt : Date.now(),
      submittedAt: typeof raw.submittedAt === "number" ? raw.submittedAt : null,
      elapsedSec: Number.isFinite(raw.elapsedSec) && raw.elapsedSec >= 0 ? Math.floor(raw.elapsedSec) : 0,
      reviewFilter: typeof raw.reviewFilter === "string" ? raw.reviewFilter : "all",
    };
  }

  function saveExamState(deckId, examState) {
    if (!storageAvailable) return;
    try {
      if (!examState) {
        window.localStorage.removeItem(PREFIX + "deck:" + deckId + ":exam");
      } else {
        window.localStorage.setItem(PREFIX + "deck:" + deckId + ":exam", JSON.stringify(examState));
      }
    } catch (_err) {
      // Ignore storage quota / privacy mode errors
    }
  }

  function loadHistory(deckId) {
    const raw = readJson("deck:" + deckId + ":history", []);
    return Array.isArray(raw) ? raw.slice(0, MAX_HISTORY) : [];
  }

  function appendHistory(deckId, entry) {
    const list = loadHistory(deckId);
    list.unshift(entry);
    writeJson("deck:" + deckId + ":history", list.slice(0, MAX_HISTORY));
    return list.slice(0, MAX_HISTORY);
  }

  function exportBackup(deckId) {
    return {
      schema: "quiz_app_backup_v1",
      exportedAt: new Date().toISOString(),
      deckId,
      prefs: loadPrefs(),
      practice: loadPracticeState(deckId),
      exam: loadExamState(deckId),
      history: loadHistory(deckId),
    };
  }

  function importBackup(payload, expectedDeckId) {
    if (!payload || typeof payload !== "object" || payload.schema !== "quiz_app_backup_v1") {
      throw new Error("File sao lưu không đúng định dạng quiz_app_backup_v1.");
    }
    const targetDeckId = expectedDeckId || payload.deckId;
    if (typeof targetDeckId !== "string" || !/^[a-z0-9-]+$/i.test(targetDeckId)) {
      throw new Error("Mã bộ đề trong file sao lưu không hợp lệ.");
    }
    if (payload.deckId && payload.deckId !== targetDeckId) {
      throw new Error("File sao lưu thuộc bộ đề khác (" + payload.deckId + ").");
    }

    if (payload.practice && typeof payload.practice === "object") {
      const cleanPractice = defaultPracticeState();
      if (payload.practice.answers && typeof payload.practice.answers === "object") {
        for (const [qId, rec] of Object.entries(payload.practice.answers)) {
          if (!isSafeQuestionId(qId)) continue;
          const clean = sanitizeAnswerRecord(rec);
          if (clean) cleanPractice.answers[qId] = clean;
        }
      }
      if (typeof payload.practice.currentQuestionId === "string") {
        cleanPractice.currentQuestionId = payload.practice.currentQuestionId;
      }
      savePracticeState(targetDeckId, cleanPractice);
    }

    if (Array.isArray(payload.history)) {
      const validHistory = payload.history
        .filter((h) => h && typeof h === "object" && typeof h.total === "number" && typeof h.correct === "number")
        .slice(0, MAX_HISTORY);
      writeJson("deck:" + targetDeckId + ":history", validHistory);
    }
  }

  global.QuizStore = {
    isAvailable: () => storageAvailable,
    defaultFilters,
    defaultPracticeState,
    loadPrefs,
    savePrefs,
    loadPracticeState,
    savePracticeState,
    loadExamState,
    saveExamState,
    loadHistory,
    appendHistory,
    exportBackup,
    importBackup,
  };
})(window);
