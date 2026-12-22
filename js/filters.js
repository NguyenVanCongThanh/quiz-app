/* Pure filtering helpers (dynamic options, no hardcoded chapters or labels). */
(function (global) {
  "use strict";

  function normalizeText(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function getUniqueValues(questions, field) {
    const list = [];
    const seen = new Set();
    for (const q of questions) {
      const val = q[field];
      if (val && !seen.has(val)) {
        seen.add(val);
        list.push(val);
      }
    }
    return list;
  }

  function matchesSearch(question, query, includeExplanation) {
    const raw = query.trim();
    if (!raw) return true;
    const norm = normalizeText(raw);

    // Quick jump by question number (e.g. "42" or "câu 42")
    const numMatch = raw.match(/^(?:cau|câu|q)?\s*#?(\d+)$/i);
    if (numMatch && question.number === Number(numMatch[1])) {
      return true;
    }

    const haystackParts = [
      question.stemMarkdown,
      question.difficulty,
      question.type,
      ...question.options.map((o) => o.markdown),
    ];
    if (includeExplanation && question.explanation && question.explanation.rawMarkdown) {
      haystackParts.push(question.explanation.rawMarkdown);
    }
    return normalizeText(haystackParts.join("\n")).includes(norm);
  }

  function filterPracticeQuestions(questions, filters, answers) {
    return questions.filter((q) => {
      if (filters.chapterId !== "all" && q.chapterId !== filters.chapterId) return false;
      if (filters.difficulty !== "all" && q.difficulty !== filters.difficulty) return false;
      if (filters.type !== "all" && q.type !== filters.type) return false;

      const rec = answers[q.id];
      const status = filters.status;
      if (status === "unanswered" && rec && rec.checked) return false;
      if (status === "pending" && !(rec && rec.selected && !rec.checked)) return false;
      if (status === "correct" && !(rec && rec.checked && rec.isCorrect === true)) return false;
      if (status === "wrong" && !(rec && rec.checked && rec.isCorrect === false)) return false;
      if (status === "flagged" && !(rec && rec.flagged)) return false;

      if (!matchesSearch(q, filters.search, true)) return false;
      return true;
    });
  }

  function filterExamQuestions(questions, filters, examState, allowResultStatus) {
    return questions.filter((q) => {
      if (filters.chapterId !== "all" && q.chapterId !== filters.chapterId) return false;
      if (filters.difficulty !== "all" && q.difficulty !== filters.difficulty) return false;
      if (filters.type !== "all" && q.type !== filters.type) return false;

      const picked = examState.answers[q.id] || null;
      const flagged = Boolean(examState.flagged[q.id]);
      const status = filters.status;

      if (status === "unanswered" && picked) return false;
      if (status === "answered" && !picked) return false;
      if (status === "flagged" && !flagged) return false;

      if (allowResultStatus) {
        if (status === "correct" && picked !== q.answer) return false;
        if (status === "wrong" && (!picked || picked === q.answer)) return false;
      }

      // Never search explanations while an exam is active (no spoiler leak).
      if (!matchesSearch(q, filters.search, allowResultStatus)) return false;
      return true;
    });
  }

  function computePracticeStats(questions, answers) {
    let checked = 0;
    let correct = 0;
    let wrong = 0;
    let flagged = 0;
    let pending = 0;

    for (const q of questions) {
      const rec = answers[q.id];
      if (!rec) continue;
      if (rec.flagged) flagged += 1;
      if (rec.checked) {
        checked += 1;
        if (rec.isCorrect) correct += 1;
        else wrong += 1;
      } else if (rec.selected) {
        pending += 1;
      }
    }

    const total = questions.length;
    const accuracy = checked > 0 ? Math.round((correct / checked) * 100) : 0;
    const completion = total > 0 ? Math.round((checked / total) * 100) : 0;
    return { total, checked, correct, wrong, flagged, pending, accuracy, completion };
  }

  function computeExamStats(examQuestions, examState, chapters) {
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    let flagged = 0;

    const byChapter = new Map();
    for (const ch of chapters) {
      byChapter.set(ch.id, {
        chapterId: ch.id,
        number: ch.number,
        shortTitle: ch.shortTitle,
        total: 0,
        correct: 0,
        wrong: 0,
        unanswered: 0,
      });
    }

    for (const q of examQuestions) {
      const picked = examState.answers[q.id] || null;
      if (examState.flagged[q.id]) flagged += 1;
      const bucket = byChapter.get(q.chapterId);
      if (bucket) bucket.total += 1;

      if (!picked) {
        unanswered += 1;
        if (bucket) bucket.unanswered += 1;
      } else {
        answered += 1;
        if (picked === q.answer) {
          correct += 1;
          if (bucket) bucket.correct += 1;
        } else {
          wrong += 1;
          if (bucket) bucket.wrong += 1;
        }
      }
    }

    const total = examQuestions.length;
    const scorePct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const chapterBreakdown = Array.from(byChapter.values()).filter((c) => c.total > 0);
    return { total, answered, correct, wrong, unanswered, flagged, scorePct, chapterBreakdown };
  }

  global.QuizFilters = {
    getUniqueValues,
    filterPracticeQuestions,
    filterExamQuestions,
    computePracticeStats,
    computeExamStats,
  };
})(window);
