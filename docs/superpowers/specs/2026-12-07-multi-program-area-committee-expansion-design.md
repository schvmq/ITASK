# Multi-Program Area Committee Expansion & Ollama Prompt Design

**Date:** 2026-12-07  
**Branch:** `feature/ui-polish-and-so-import-sync`  
**Status:** Approved for Planning  
**Related Components:** `App\Services\SpecialOrder\SpecialOrderParserService`, `Tests\Feature\SmartSpecialOrderImportTest`, `backend/tests/Fixtures/so/so_anonymized_multi_program_offering.txt`

---

## 1. Problem Statement

Multi-program Special Orders such as CSU S.O. No. 350 s. 2025 (Program Offerings for BSDS and BSEMC) define **event-level executive roles** (`Overall Chairperson`, `Overall Co-chairperson`) above multiple `Team Members: <Program>` tables. Inside each program table:
- `Functions | Name` assigns a **Program Chairperson** and **Co-Chair**, and
- `Area | Committee Members:` assigns distinct personnel to functional Areas (`Administration`, `Faculty`, `Curriculum`, `Library`, `Laboratory Equipment`, `FS - Adviser`, `FS - Technical`, `FS - Financial`, `FS - Administrative`, `FS - Marketability`).

Currently, `SpecialOrderParserService::parseMultiProgramCommittees()` (and Rule 3 in `tryOllamaStructuredExtraction()`) collapses an entire program into a single committee (e.g., `Bachelor of Science in Data Science (BSDS)` with 22+ mixed members), obscuring distinct operational areas during task planning, deliverable scoping, and member assignment. Meanwhile, `tryOllamaStructuredExtraction()`'s provenance check (`findLineContaining($indexedLines, $cName)`) drops composite `<Program> <Area>` committee names returned by `llama3.2` because `"BSDS Administration"` does not appear verbatim on a single OCR line.

---

## 2. Locked Invariants & Requirements

1. **Event-Level Executive Leadership Stays Strictly Event-Scoped:**
   - `Overall Chairperson` → `overall_chair` (`Event Chairperson`)
   - `Overall Co-chairperson` → `event_co_chairs[]` (`Event Co-Chair`)
   - Neither executive role is inherited onto individual Program/Area committees unless that person also holds a Program Chair/Co-Chair or Area Member role in the table.
2. **Per-Area Committee Expansion (`<ProgramPrefix> <Area>`):**
   - For each `Team Members: <Program Name> (<ACRONYM>)` block (e.g., `Bachelor of Science in Data Science (BSDS)`), derive `$prefix = 'BSDS'` (using the parenthesized 2–12 char uppercase acronym if present, or cleaned program name otherwise).
   - Emit one committee per `Area` row under `Area | Committee Members:` named `"{$prefix} {$area}"` (e.g., `BSDS Administration`, `BSDS Faculty`, ..., `BSEMC FS - Marketability`).
   - Inherit **that program block's** `Program Chairperson` as `chairperson` (`committee_chair`) and `Co-Chair` as `co_chairs[]` (`committee_co_chair`) onto every expanded Area committee of that program.
3. **Deduplication & Overlap Role Tagging (`(also Area Member)`):**
   - If a committee's inherited `chairperson` or `co_chairs[]` entry also appears in that specific Area row's `Committee Members:` cell (e.g., `Dr. Roland P. Abao` in `BSDS Curriculum`, `Ms. Angel Lorraine Morales` in `BSDS FS - Marketability`, `Mr. Kent T. Espejon` in `BSEMC FS - Marketability`):
     - Keep **only** their highest role inside that committee (`chairperson` or `co_chairs[]`) so the UI never shows duplicate member cards or double-assigns them in preview.
     - Enrich their `source_role_label` on the kept Chair/Co-Chair entry by appending `" (also Area Member)"` (e.g., `"Program Chairperson (also Area Member)"`, `"Co-Chair (also Area Member)"`). Since Committee Chairs and Co-Chairs are valid committee assignees within ITASK, they remain able to assign/take tasks in that committee.
4. **Empty-Member Area Retention + Review Flag:**
   - If an Area row yields `0` members (for example due to an OCR misalignment on a scanned PDF), retain the `<ProgramPrefix> <Area>` committee with its inherited `chairperson` and `co_chairs[]`, `members: []`, and emit a human-preview warning:
     `"Area '{$name}' had no extracted members; please verify or assign members manually."`
5. **Approach A — Dual Heuristic + Ollama Few-Shot Alignment (No Weight Fine-Tuning):**
   - Preserve all locked RBAC rules (`DEC-001`–`DEC-008`), the 18-skill recommendation engine, and base `llama3.2` weights.
   - Align `parseMultiProgramCommittees()` (fast deterministic heuristic) with `tryOllamaStructuredExtraction()` (few-shot prompt + component-aware provenance grounding + active program context across line chunks) so both online LLM refinement and offline deterministic parsing produce the identical per-area structure.

---

## 3. Architecture & Data Flow

```
Cleaned Document Lines
   ├── parseMultiProgramCommittees() ──► collects per-program context:
   │      { prefix, chair, co_chairs[], areas: [{ area, trace, members[] }] }
   │      └── expandProgramAreasToCommittees() ──► [<Prefix> <Area>, ...] (deduped + overlap tagged)
   │
   └── (If OCR noise triggers hybrid AI) tryOllamaStructuredExtraction()
          ├── Chunking preserves active program leadership header across chunk boundaries
          ├── Few-shot prompt instructs llama3.2 on Team Members / Area -> <Prefix> <Area> + Chair/Co-Chair inheritance
          ├── Composite grounding check validates <Prefix> & <Area> tokens across indexed lines (when exact single-line match absent)
          └── Shared overlap deduplication / "(also Area Member)" normalizer
   │
   ▼
parseText()
   ├── Empty-member warning collector for multi-program area committees with 0 members
   └── Keeps Overall Chairperson in overall_chair & Overall Co-chairperson in event_co_chairs only
```

### Key Modular Additions in `SpecialOrderParserService.php`
1. `extractProgramAcronymOrName(string $rawProgramName): string` — extracts `(BSDS)` → `BSDS` cleanly (with fallback to cleaned title).
2. `resolveAreaMemberOverlaps(?array $chairperson, array $coChairs, array $members): array` — removes Area Members already holding Chair or Co-Chair in that committee and tags the kept role entry's `source_role_label` with `" (also Area Member)"`. Used by both `parseMultiProgramCommittees()` and `tryOllamaStructuredExtraction()`.
3. Updated `parseMultiProgramCommittees()` — buffers each program block (`chair`, `co_chairs`, `areas[]` keyed/ordered per Area row, handling multi-line wrapped member lists cleanly even across page breaks), then emits expanded `<Prefix> <Area>` committees preserving each Committee Chair/Co-Chair trace and each Area row trace.
4. `buildMultiProgramChunkHeaderContext(string $chunkText, ?array &$activeHeaderLines)` (or line-aware context injection inside `chunkTextForOllama` / `tryOllamaStructuredExtraction`) — carries the active `Team Members: ...` + `Program Chairperson` + `Co-Chair` lines into subsequent chunks so Page 2 table continuations (such as `BSEMC`'s Page 2 `Co-Chair | Mr. Edwin Manuel M. Jarlata` and `Administration`..`FS - Marketability`) retain full context for `llama3.2`.
5. `findCompositeHeadingTrace(array $lines, string $committeeName): ?array` — fallback used in `tryOllamaStructuredExtraction()` after `findLineContaining($indexedLines, $cName)` returns `null`. Splits composite names like `"BSDS Administration"` or `"BSDS FS - Marketability"` into prefix token (`BSDS`) + area phrase (`Administration` / `FS - Marketability`), verifying **both** appear in `$indexedLines` and returning the matching Area line trace.

---

## 4. Verification Strategy

- **Unit/Feature Tests (`SmartSpecialOrderImportTest.php`):**
  - Update `so_anonymized_multi_program_offering.txt` to include realistic overlap cases (Program Chair/Co-Chair also appearing inside an Area member cell) and verify:
    - Exact expanded committee count & names (`BSDA Administration`, `BSDA Faculty`, `BSDA Laboratory Equipment`, `BSGD Administration`, `BSGD FS - Financial`).
    - `overall_chair` (`Dr. Elena M. Navarro`) and `event_co_chairs` (`Assoc. Prof. Gabriel R. Bautista`) remain strictly event-scoped and never appear on area committees.
    - Program Chair & Co-Chair repeat on every Area committee of their respective program (`BSDA` vs `BSGD`).
    - Overlap deduplication keeps the higher role and tags `source_role_label` with `" (also Area Member)"`.
    - Empty-member area row test produces a committee with inherited Chair/Co-Chair, `0` members, and a review warning in `extraction_meta.warnings`.
  - Add a mocked HTTP Ollama test (or unit reflection test cleanly enabling `tryOllamaStructuredExtraction` against `Http::fake`) verifying:
    - Few-shot prompt triggers,
    - Composite committee names like `"BSDS Administration"` pass `findCompositeHeadingTrace()` grounding instead of being dropped,
    - Overlap tagging and hallucinated committee rejection (`"BSDS Fake Committee"` dropped).
- **Live Verification Against Local Ollama & S.O. 350 DOCX (`media_1796587135274_b4e53f4e.docx`):**
  - Run isolated CLI extraction check with `php` against local `llama3.2:latest` and full PHPUnit suite (`vendor/phpunit/phpunit/phpunit`).
