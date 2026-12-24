#!/usr/bin/env python3
"""Parse Markdown MCQ exam bank(s) into JSON + file://-friendly JS bundle.

Usage:
    python3 quiz-app/scripts/build_data.py
    python3 quiz-app/scripts/build_data.py --input exam_practice.md
"""

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import re
import sys
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parent.parent
WORKSPACE_ROOT = APP_ROOT.parent
DATA_DIR = APP_ROOT / "data"
EXAMS_DIR = DATA_DIR / "exams"


def safe_resolve_within(path: Path, base: Path) -> Path:
    resolved_base = base.resolve()
    resolved_path = path.resolve()
    base_str = str(resolved_base)
    if resolved_path != resolved_base and not str(resolved_path).startswith(
        base_str + "/"
    ):
        raise ValueError(f"Path outside allowed workspace: {resolved_path}")
    return resolved_path


def sha256_short(text: str, length: int = 12) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:length]


def strip_code_segments(markdown: str) -> str:
    """Remove fenced code blocks and inline code spans before math/tag checks."""
    without_fenced = re.sub(r"```[\s\S]*?```", "", markdown)
    return re.sub(r"`[^`\n]+`", "", without_fenced)


def has_inline_math(markdown: str) -> bool:
    stripped = strip_code_segments(markdown)
    return bool(re.search(r"(?<!\\)\$(?!\s)([^$\n]+?)(?<!\\)(?<!\s)\$", stripped))


def has_markdown_table(markdown: str) -> bool:
    stripped = re.sub(r"```[\s\S]*?```", "", markdown)
    return bool(re.search(r"^\|.*\|\s*$\n^\|[\s:|-]+\|\s*$", stripped, re.M))


def split_gfm_row(line: str) -> list[str]:
    """Split a GFM table row while preserving escaped pipes (\\|)."""
    trimmed = line.strip()
    if trimmed.startswith("|"):
        trimmed = trimmed[1:]
    if trimmed.endswith("|") and not trimmed.endswith(r"\|"):
        trimmed = trimmed[:-1]

    cells: list[str] = []
    buf: list[str] = []
    i = 0
    while i < len(trimmed):
        ch = trimmed[i]
        if ch == "\\" and i + 1 < len(trimmed) and trimmed[i + 1] == "|":
            buf.append("|")
            i += 2
            continue
        if ch == "|":
            cells.append("".join(buf).strip())
            buf = []
            i += 1
            continue
        buf.append(ch)
        i += 1
    cells.append("".join(buf).strip())
    return cells


def parse_appendix(part_b: str) -> dict | None:
    match = re.search(r"^##\s+Phụ lục:\s*(.+?)\s*$", part_b, re.M)
    if not match:
        return None

    title = match.group(1).strip()
    body = part_b[match.end() :].strip()
    lines = body.splitlines()

    intro_lines: list[str] = []
    table_lines: list[str] = []
    in_table = False
    for line in lines:
        if line.strip().startswith("|"):
            in_table = True
            table_lines.append(line)
        elif in_table:
            break
        else:
            intro_lines.append(line)

    columns: list[str] = []
    rows: list[list[str]] = []
    if len(table_lines) >= 2:
        columns = split_gfm_row(table_lines[0])
        for row_line in table_lines[2:]:
            if row_line.strip().startswith("|"):
                rows.append(split_gfm_row(row_line))

    return {
        "title": title,
        "introMarkdown": "\n".join(intro_lines).strip(),
        "columns": columns,
        "rows": rows,
    }


def extract_callout(header_text: str, label: str) -> str | None:
    pattern = re.compile(rf"^>\s*\[!{re.escape(label)}\]\s*\n((?:>.*\n?)*)", re.M)
    match = pattern.search(header_text)
    if not match:
        return None
    lines = [re.sub(r"^>\s?", "", ln) for ln in match.group(1).splitlines()]
    return "\n".join(lines).strip() or None


def extract_header_meta(header_text: str) -> dict:
    title_match = re.search(r"^#\s+(.+)$", header_text, re.M)
    title = title_match.group(1).strip() if title_match else "Bộ đề ôn tập trắc nghiệm"

    env_match = re.search(
        r"môi trường chuẩn:\s*(.+?)(?:\s*\(hệ số|\.?\s*$)", header_text, re.M
    )
    environment = None
    if env_match:
        # Remove markdown bold markers for clean display
        environment = env_match.group(1).replace("**", "").strip().rstrip(".")

    refs = []
    seen = set()
    ref_section = re.search(
        r"###\s+Tài liệu tham chiếu chính.*?\n((?:\d+\..*\n?)+)", header_text
    )
    if ref_section:
        for line in ref_section.group(1).splitlines():
            clean = re.sub(r"^\d+\.\s*", "", line).strip()
            if clean and clean not in seen:
                seen.add(clean)
                refs.append(clean)

    return {
        "title": title,
        "environment": environment,
        "references": refs,
        "overviewMarkdown": extract_callout(header_text, "NOTE"),
        "studyTipMarkdown": extract_callout(header_text, "TIP"),
    }


def slug_id(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def dedent_two_spaces(lines: list[str]) -> list[str]:
    result: list[str] = []
    for line in lines:
        if line.startswith("  "):
            result.append(line[2:])
        else:
            result.append(line)
    return result


def parse_explanation_body(raw_body: str) -> tuple[str, str | None]:
    """Split explanation bullets into summary Markdown and optional Loại trừ text."""
    lines = dedent_two_spaces(raw_body.splitlines())
    summary_lines: list[str] = []
    elimination_lines: list[str] = []
    in_elim = False

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        elim_match = re.match(r"^-\s*\*Loại trừ:\*\s*(.*)$", stripped)
        if elim_match and not in_elim:
            in_elim = True
            if elim_match.group(1).strip():
                elimination_lines.append(elim_match.group(1).strip())
            continue
        if in_elim:
            elimination_lines.append(line)
        else:
            summary_lines.append(line)

    summary_md = "\n".join(summary_lines).strip()
    elimination_md = "\n".join(elimination_lines).strip() or None
    return summary_md, elimination_md


def parse_exam_markdown(md_path: Path, deck_id: str) -> tuple[dict, list[str]]:
    warnings: list[str] = []
    text = md_path.read_text(encoding="utf-8")

    part_a_match = re.search(r"^##\s+PHẦN A\b.*$", text, re.M)
    part_b_match = re.search(r"^##\s+PHẦN B\b.*$", text, re.M)
    if not part_a_match or not part_b_match:
        raise ValueError(f"Missing '## PHẦN A' or '## PHẦN B' heading in {md_path.name}")

    header_text = text[: part_a_match.start()]
    part_a = text[part_a_match.end() : part_b_match.start()]
    part_b = text[part_b_match.end() :]

    meta = extract_header_meta(header_text)

    # Extract short chapter titles from Part B
    short_titles: dict[int, str] = {}
    for ch_match in re.finditer(
        r"^###\s+Giải thích chi tiết\s+[—-]\s+Chương\s+(\d+):\s*(.+?)(?:\s*\(Câu\s+\d+[–-]\d+\))?\s*$",
        part_b,
        re.M,
    ):
        short_titles[int(ch_match.group(1))] = ch_match.group(2).strip()

    # Extract chapters and questions from Part A
    chapter_matches = list(re.finditer(r"^##\s+Chương\s+(\d+):\s*(.+?)\s*$", part_a, re.M))
    if not chapter_matches:
        raise ValueError(f"No chapter headings found in Part A of {md_path.name}")

    chapters: list[dict] = []
    raw_questions: list[dict] = []
    question_header_re = re.compile(
        r"^\*\*Câu\s+(\d+)\*\*\s+`\[([^|\]]+)\|([^\]]+)\]`\s*$", re.M
    )

    for idx, ch_match in enumerate(chapter_matches):
        ch_num = int(ch_match.group(1))
        ch_title = ch_match.group(2).strip()
        ch_id = f"ch-{ch_num:02d}"
        ch_short = short_titles.get(ch_num, ch_title.split("—")[0].strip())
        chapters.append(
            {
                "id": ch_id,
                "number": ch_num,
                "title": ch_title,
                "shortTitle": ch_short,
            }
        )

        ch_start = ch_match.end()
        ch_end = (
            chapter_matches[idx + 1].start()
            if idx + 1 < len(chapter_matches)
            else len(part_a)
        )
        ch_segment = part_a[ch_start:ch_end]

        q_matches = list(question_header_re.finditer(ch_segment))
        if not q_matches:
            warnings.append(f"Chapter {ch_num} has no matched questions.")
            continue

        for q_idx, qm in enumerate(q_matches):
            q_num = int(qm.group(1))
            difficulty = qm.group(2).strip()
            q_type = qm.group(3).strip()

            q_start = qm.end()
            q_end = (
                q_matches[q_idx + 1].start()
                if q_idx + 1 < len(q_matches)
                else len(ch_segment)
            )
            block = ch_segment[q_start:q_end]
            # Strip trailing horizontal rule separator(s) between questions/chapters
            block = re.sub(r"(?:\n[ \t]*---[ \t]*)+\s*$", "", block.rstrip())

            opt_start_match = re.search(r"^- A\.\s+", block, re.M)
            if not opt_start_match:
                raise ValueError(f"Question {q_num}: cannot find option '- A. '")

            stem_md = block[: opt_start_match.start()].strip()
            options_block = block[opt_start_match.start() :]

            option_matches = list(
                re.finditer(r"^- ([A-D])\.\s+(.*)$", options_block, re.M)
            )
            option_keys = [om.group(1) for om in option_matches]
            if option_keys != ["A", "B", "C", "D"]:
                raise ValueError(
                    f"Question {q_num}: expected options A-D, got {option_keys}"
                )

            options = []
            for o_idx, om in enumerate(option_matches):
                o_text = om.group(2)
                # Handle unexpected multi-line option continuations cleanly
                next_pos = (
                    option_matches[o_idx + 1].start()
                    if o_idx + 1 < len(option_matches)
                    else len(options_block)
                )
                extra_lines = options_block[om.end() : next_pos].strip("\n")
                if extra_lines.strip():
                    o_text = o_text + "\n" + extra_lines.rstrip()
                options.append({"key": om.group(1), "markdown": o_text.rstrip()})

            fences = re.findall(r"```([^\n]*)\n([\s\S]*?)```", stem_md)
            code_langs = sorted({(lang.strip() or "text") for lang, _ in fences})
            for lang, code in fences:
                if lang.strip().lower() == "python":
                    try:
                        ast.parse(code)
                    except SyntaxError as exc:
                        warnings.append(
                            f"Q{q_num} Python code ast.parse note: {exc.msg}"
                        )

            combined_md = stem_md + "\n" + "\n".join(o["markdown"] for o in options)
            raw_questions.append(
                {
                    "id": f"{deck_id}-q{q_num:03d}",
                    "number": q_num,
                    "chapterId": ch_id,
                    "difficulty": difficulty,
                    "type": q_type,
                    "hasCode": bool(fences),
                    "codeLanguages": code_langs,
                    "hasMath": has_inline_math(combined_md),
                    "hasTable": has_markdown_table(stem_md),
                    "stemMarkdown": stem_md,
                    "options": options,
                }
            )

    # Extract Quick Answer Table from Part B
    quick_table_section = part_b
    exp_section_match = re.search(r"^###\s+Giải thích chi tiết\b", part_b, re.M)
    if exp_section_match:
        quick_table_section = part_b[: exp_section_match.start()]

    quick_answers: dict[int, str] = {}
    for num_str, ans in re.findall(r"\|\s*(\d+)\s*\|\s*([A-D])\s*(?=\|)", quick_table_section):
        q_num = int(num_str)
        if q_num in quick_answers:
            raise ValueError(f"Duplicate quick-table entry for Q{q_num}")
        quick_answers[q_num] = ans

    # Extract Detailed Explanations from Part B
    exp_re = re.compile(r"^-\s+\*\*Câu\s+(\d+)\s+[—-]\s+Đáp án:\s*([A-D])\*\*(.*)$", re.M)
    exp_matches = list(exp_re.finditer(part_b))
    explanations: dict[int, dict] = {}
    for idx, em in enumerate(exp_matches):
        q_num = int(em.group(1))
        ans = em.group(2)
        trailing = em.group(3).strip()
        note = None
        if trailing:
            note_clean = re.sub(r"^\*(.*)\*$", r"\1", trailing).strip()
            note = note_clean.strip("()") if note_clean.startswith("(") and note_clean.endswith(")") else note_clean

        body_start = em.end()
        body_end = exp_matches[idx + 1].start() if idx + 1 < len(exp_matches) else len(part_b)
        body = part_b[body_start:body_end]
        cut_match = re.search(r"\n(?:---|###\s+|##\s+Phụ lục)", body)
        if cut_match:
            body = body[: cut_match.start()]
        body = body.strip("\n")

        summary_md, elim_md = parse_explanation_body(body)
        if q_num in explanations:
            raise ValueError(f"Duplicate explanation entry for Q{q_num}")
        explanations[q_num] = {
            "answer": ans,
            "note": note,
            "summaryMarkdown": summary_md,
            "eliminationMarkdown": elim_md,
            "rawMarkdown": body,
            "hasMath": has_inline_math(body),
        }

    # Validate consistency across Part A, Quick Table, and Explanations
    q_nums = [q["number"] for q in raw_questions]
    if len(q_nums) != len(set(q_nums)):
        raise ValueError("Duplicate question numbers detected in Part A.")
    q_num_set = set(q_nums)

    expected_range = set(range(min(q_nums), max(q_nums) + 1))
    missing_seq = sorted(expected_range - q_num_set)
    if missing_seq:
        warnings.append(f"Non-contiguous question numbers missing: {missing_seq}")

    missing_table = sorted(q_num_set - set(quick_answers.keys()))
    missing_exp = sorted(q_num_set - set(explanations.keys()))
    if missing_table:
        raise ValueError(f"Missing answers in Quick Table: {missing_table}")
    if missing_exp:
        raise ValueError(f"Missing detailed explanations: {missing_exp}")

    for q in raw_questions:
        q_num = q["number"]
        tbl_ans = quick_answers[q_num]
        exp_data = explanations[q_num]
        if tbl_ans != exp_data["answer"]:
            raise ValueError(
                f"Answer mismatch on Q{q_num}: table={tbl_ans}, explanation={exp_data['answer']}"
            )
        q["answer"] = tbl_ans
        q["hasMath"] = bool(q["hasMath"] or exp_data["hasMath"])
        q["explanation"] = {
            "note": exp_data["note"],
            "summaryMarkdown": exp_data["summaryMarkdown"],
            "eliminationMarkdown": exp_data["eliminationMarkdown"],
            "rawMarkdown": exp_data["rawMarkdown"],
        }
        q_hash_payload = json.dumps(
            {
                "stem": q["stemMarkdown"],
                "options": q["options"],
                "answer": q["answer"],
                "explanation": q["explanation"]["rawMarkdown"],
            },
            ensure_ascii=False,
            sort_keys=True,
        )
        q["contentHash"] = sha256_short(q_hash_payload)

    appendix = parse_appendix(part_b)

    # Sort cleanly by question number
    raw_questions.sort(key=lambda item: item["number"])

    deck_data = {
        "schemaVersion": 1,
        "id": deck_id,
        "title": meta["title"],
        "description": (
            f"{len(raw_questions)} câu trắc nghiệm 4 lựa chọn across "
            f"{len(chapters)} chương."
        ).replace(" across ", " qua "),
        "sourceFile": md_path.name,
        "contentHash": sha256_short(text),
        "environment": meta["environment"],
        "references": meta["references"],
        "notes": {
            "overviewMarkdown": meta["overviewMarkdown"],
            "studyTipMarkdown": meta["studyTipMarkdown"],
        },
        "chapters": chapters,
        "questions": raw_questions,
        "appendix": appendix,
    }
    return deck_data, warnings


def build_js_bundle(manifest: dict, decks: dict[str, dict]) -> str:
    payload = json.dumps(
        {"manifest": manifest, "decks": decks},
        ensure_ascii=False,
        separators=(",", ":"),
    )
    # Prevent closing script tag sequences in embedded markdown content
    safe_payload = payload.replace("</", "<\\/")
    return (
        "/* Auto-generated by scripts/build_data.py. Do not edit manually. */\n"
        "(function () {\n"
        f"  window.EXAM_BUNDLE = {safe_payload};\n"
        "})();\n"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Build quiz JSON data from Markdown.")
    parser.add_argument(
        "--input",
        action="append",
        help="Markdown file(s) relative to workspace root (default: exam_practice.md).",
    )
    args = parser.parse_args()

    input_files = args.input or ["exam_practice.md"]
    EXAMS_DIR.mkdir(parents=True, exist_ok=True)

    manifest_decks: list[dict] = []
    bundle_decks: dict[str, dict] = {}
    all_warnings: list[str] = []

    for rel_name in input_files:
        md_path = safe_resolve_within(WORKSPACE_ROOT / rel_name, WORKSPACE_ROOT)
        if not md_path.is_file():
            print(f"ERROR: File not found: {md_path}", file=sys.stderr)
            return 1

        # Keep clean default id for the main exam file
        deck_id = (
            "python-ds-122"
            if md_path.name == "exam_practice.md"
            else slug_id(md_path.stem)
        )
        deck_data, warnings = parse_exam_markdown(md_path, deck_id)
        all_warnings.extend(warnings)

        out_json = EXAMS_DIR / f"{deck_id}.json"
        out_json.write_text(
            json.dumps(deck_data, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

        # Compute summary counts for manifest
        diff_counts: dict[str, int] = {}
        for q in deck_data["questions"]:
            diff_counts[q["difficulty"]] = diff_counts.get(q["difficulty"], 0) + 1

        manifest_decks.append(
            {
                "id": deck_id,
                "title": deck_data["title"],
                "shortTitle": f"Python & KHDL ({len(deck_data['questions'])} câu)"
                if deck_id == "python-ds-122"
                else deck_data["title"],
                "description": deck_data["description"],
                "sourceFile": deck_data["sourceFile"],
                "file": f"data/exams/{deck_id}.json",
                "contentHash": deck_data["contentHash"],
                "questionCount": len(deck_data["questions"]),
                "chapterCount": len(deck_data["chapters"]),
                "codeQuestionCount": sum(
                    1 for q in deck_data["questions"] if q["hasCode"]
                ),
                "difficultyCounts": diff_counts,
            }
        )
        bundle_decks[deck_id] = deck_data

        print(
            f"[OK] {md_path.name} -> {out_json.relative_to(WORKSPACE_ROOT)} "
            f"({len(deck_data['questions'])} questions, "
            f"{len(deck_data['chapters'])} chapters, "
            f"hash={deck_data['contentHash']})"
        )

    manifest = {
        "schemaVersion": 1,
        "defaultDeckId": manifest_decks[0]["id"],
        "decks": manifest_decks,
    }
    manifest_path = DATA_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    bundle_path = DATA_DIR / "exams-bundle.js"
    bundle_path.write_text(build_js_bundle(manifest, bundle_decks), encoding="utf-8")

    print(f"[OK] Wrote {manifest_path.relative_to(WORKSPACE_ROOT)}")
    print(f"[OK] Wrote {bundle_path.relative_to(WORKSPACE_ROOT)}")

    if all_warnings:
        print(f"[WARN] {len(all_warnings)} warning(s):")
        for w in all_warnings:
            print(f"  - {w}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
