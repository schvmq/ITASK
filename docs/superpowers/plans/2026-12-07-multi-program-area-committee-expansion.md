# Multi-Program Area Committee Expansion & Ollama Prompt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand multi-program Special Orders (e.g., S.O. 350 BSDS & BSEMC) into per-area committees (`<ProgramPrefix> <Area>`) inheriting that program's Chair and Co-Chair while keeping Overall Co-chairperson strictly event-scoped, tagging Chair/Area-Member overlaps, flagging empty-member areas, and teaching `llama3.2` this structure via few-shot prompt engineering and component-aware provenance grounding.

**Architecture:** Extract reusable helpers inside `SpecialOrderParserService.php` so deterministic heuristic parsing (`parseMultiProgramCommittees`) and Ollama fallback (`tryOllamaStructuredExtraction`) share the exact same `<ProgramPrefix> <Area>` naming and overlap-deduplication rules (`resolveAreaMemberOverlaps`), add line-context preservation across multi-program chunks (`extractMultiProgramContextLines`), and validate composite AI committee names (`findCompositeHeadingTrace`) against both Program and Area source traces. Update `SmartSpecialOrderImportTest.php` and `so_anonymized_multi_program_offering.txt` to enforce every invariant via TDD.

**Tech Stack:** PHP 8.3, Laravel 12, PostgreSQL 17 (`DB_PORT=5432`), PHPUnit 11.5, local Ollama (`llama3.2:latest` on `http://127.0.0.1:11434`).

## Global Constraints

- Do NOT modify custom LLM weights (`llama3.2:latest` remains unmodified); solve strictly via prompt engineering, grounding checks, and PHP parser heuristics.
- Keep `Overall Chairperson` (`overall_chair`) and `Overall Co-chairperson` (`event_co_chairs`) strictly at event level; never inherit them into area committees.
- Keep `Program Chairperson` (`committee_chair`) and `Co-Chair` (`committee_co_chair`) inherited across every area of their own `Team Members: <Program>` block only.
- When a committee's Chair or Co-Chair also appears in that Area's `Members` cell, keep only their highest role on that committee (omit duplicate `members[]` entry) and append `" (also Area Member)"` to their `source_role_label`.
- Empty-member Area rows stay in `committees[]` with inherited Chair/Co-Chair, `members: []`, and emit a human-preview warning.
- Do NOT modify RBAC policies (`DEC-001`–`DEC-008`), 18-skill recommendation scoring, or unrelated branches (`main`, `feature/smart-so-import`, `feature/committee-roles-and-skill-matching`, `feature/multi-format-so-llm-extraction`).
- Run PHPUnit from `backend/` using PowerShell syntax: `$env:DB_PORT='5432'; & "C:\Users\sacha\AppData\Local\Programs\php\php.exe" -d memory_limit=1024M vendor/phpunit/phpunit/phpunit ...`.

---

### Task 1: Update Multi-Program Fixture & Write Failing Heuristic Expansion Tests

**Files:**
- Modify: `backend/tests/Fixtures/so/so_anonymized_multi_program_offering.txt:1-59`
- Modify: `backend/tests/Feature/SmartSpecialOrderImportTest.php:602-645`

**Interfaces:**
- Produces updated fixture lines simulating Chair/Co-Chair overlap in Area cells (`Dr. Samuel P. Alvarez` in `BSDA Faculty`, `Ms. Camille S. Mercado` in `BSDA Laboratory Equipment`) and clear `Overall Co-chairperson` event scoping.

- [ ] **Step 1: Update `so_anonymized_multi_program_offering.txt` to include Chair/Co-Chair overlap in Area member cells**

Edit `backend/tests/Fixtures/so/so_anonymized_multi_program_offering.txt` lines 25-29:
```text
Faculty  |  Prof. Lorenzo D. Pangilinan
Dr. Rafael K. Ocampo
Dr. Samuel P. Alvarez
Laboratory Equipment Mr. Eduardo V. Pascual
Engr. Dennis G. Salgado
Ms. Camille S. Mercado
```

- [ ] **Step 2: Update `test_parses_multi_program_area_tables_with_trailing_so_number_and_effectivity_date()` and add `test_retains_empty_multi_program_area_with_review_warning()` in `SmartSpecialOrderImportTest.php`**

Replace lines 614-640 in `backend/tests/Feature/SmartSpecialOrderImportTest.php` with:
```php
        $this->assertCount(5, $parsed['committees']);
        $this->assertSame([
            'BSDA Administration',
            'BSDA Faculty',
            'BSDA Laboratory Equipment',
            'BSGD Administration',
            'BSGD FS - Financial',
        ], array_column($parsed['committees'], 'name'));

        // BSDA Administration inherits Program Chair + Co-Chair without Event Overall Co-Chair
        $bsdaAdmin = $parsed['committees'][0];
        $this->assertSame('Ms. Camille S. Mercado', $bsdaAdmin['chairperson']['name']);
        $this->assertSame('Program Chairperson', $bsdaAdmin['chairperson']['source_role_label']);
        $this->assertSame('Dr. Samuel P. Alvarez', $bsdaAdmin['co_chairs'][0]['name']);
        $this->assertCount(2, $bsdaAdmin['members']);
        $this->assertSame('Committee Member (Administration)', $bsdaAdmin['members'][0]['source_role_label']);

        // Overlap: Dr. Samuel P. Alvarez (Co-Chair) listed in Faculty -> kept in co_chairs, tagged "(also Area Member)"
        $bsdaFaculty = $parsed['committees'][1];
        $this->assertSame('Dr. Samuel P. Alvarez', $bsdaFaculty['co_chairs'][0]['name']);
        $this->assertSame('Co-Chair (also Area Member)', $bsdaFaculty['co_chairs'][0]['source_role_label']);
        $this->assertSame(['Prof. Lorenzo D. Pangilinan', 'Dr. Rafael K. Ocampo'], array_column($bsdaFaculty['members'], 'name'));

        // Overlap: Ms. Camille S. Mercado (Program Chairperson) listed in Laboratory Equipment -> kept in chairperson, tagged
        $bsdaLab = $parsed['committees'][2];
        $this->assertSame('Ms. Camille S. Mercado', $bsdaLab['chairperson']['name']);
        $this->assertSame('Program Chairperson (also Area Member)', $bsdaLab['chairperson']['source_role_label']);
        $this->assertSame(['Mr. Eduardo V. Pascual', 'Engr. Dennis G. Salgado'], array_column($bsdaLab['members'], 'name'));

        // BSEMC / BSGD areas inherit BSGD's own Program Chair & Co-Chair (never BSDA's or Event Overall Co-Chair)
        $bsgdFin = $parsed['committees'][4];
        $this->assertSame('Mr. Paolo S. Alcantara', $bsgdFin['chairperson']['name']);
        $this->assertSame('Mr. Victor T. Manalo', $bsgdFin['co_chairs'][0]['name']);
        $this->assertSame(['Ms. Regina B. Castro', 'Ms. Clarissa J. Halili'], array_column($bsgdFin['members'], 'name'));

        $this->assertCount(4, $parsed['suggested_deliverables']);
        $this->assertSame('Progress reports or updates submitted to the Dean', $bsdaAdmin['suggested_deliverables'][1]['title']);
        $this->assertSame('Percentage of scheduled meetings conducted/attended', $bsdaAdmin['suggested_deliverables'][2]['title']);
        $this->assertSame('Percentage of assigned tasks completed on or before deadline', $bsdaAdmin['suggested_deliverables'][3]['title']);
    }

    public function test_retains_empty_multi_program_area_with_review_warning(): void
    {
        $service = new SpecialOrderParserService();
        $rawText = <<<TXT
Special Order No. 351, s. 2026
SUBJECT: OFFERING OF BS DATA SCIENCE (BSDS)
Overall Chairperson | Dr. Elena M. Navarro
Overall Co-chairperson | Assoc. Prof. Gabriel R. Bautista
Team Members: Bachelor of Science in Data Science (BSDS)
Functions | Name
Program Chairperson | Ms. Camille S. Mercado
Co-Chair | Dr. Samuel P. Alvarez
Area and Committee Members
Area | Committee Members:
Library |
Curriculum | Prof. Lorenzo D. Pangilinan
TXT;

        $parsed = $service->parseText($rawText, 'so_351_empty_area.txt', ['disable_sample_preset' => true]);

        $this->assertSame('Dr. Elena M. Navarro', $parsed['overall_chair']['name']);
        $this->assertCount(1, $parsed['event_co_chairs']);
        $this->assertCount(2, $parsed['committees']);
        $this->assertSame('BSDS Library', $parsed['committees'][0]['name']);
        $this->assertSame('Ms. Camille S. Mercado', $parsed['committees'][0]['chairperson']['name']);
        $this->assertSame('Dr. Samuel P. Alvarez', $parsed['committees'][0]['co_chairs'][0]['name']);
        $this->assertCount(0, $parsed['committees'][0]['members']);
        $this->assertNotEmpty(array_filter(
            $parsed['extraction_meta']['warnings'] ?? [],
            fn (string $w) => str_contains($w, 'BSDS Library')
        ));
    }
```

- [ ] **Step 3: Run tests to verify they FAIL under current implementation**

Run from `backend/`:
```powershell
$env:DB_PORT='5432'; & "C:\Users\sacha\AppData\Local\Programs\php\php.exe" -d memory_limit=1024M vendor/phpunit/phpunit/phpunit tests/Feature/SmartSpecialOrderImportTest.php --filter "multi_program|empty_multi_program"
```
Expected: FAIL (`Failed asserting that actual size 2 matches expected size 5` and `matches expected size 2`).

---

### Task 2: Implement Multi-Program Per-Area Expansion & Role-Overlap Helpers in `SpecialOrderParserService`

**Files:**
- Modify: `backend/app/Services/SpecialOrder/SpecialOrderParserService.php:912-1040` (`parseText` empty-area warnings & layout format tracking)
- Modify: `backend/app/Services/SpecialOrder/SpecialOrderParserService.php:2255-2378` (`parseMultiProgramCommittees`)

**Interfaces:**
- Produces helper methods on `SpecialOrderParserService`:
  - `protected function extractProgramAcronymOrName(string $rawProgramName): string`
  - `protected function resolveAreaMemberOverlaps(array $chairperson, array $coChairs, array $members): array` — returns `['chairperson' => array, 'co_chairs' => array, 'members' => array]`
  - `protected function detectLayoutFormat(array $cleanLines): string` (returns `'multi_program_areas'` when `Team Members:` + `Area` headers exist, unless already overridden by `'hybrid_ai'`)

- [ ] **Step 1: Add `extractProgramAcronymOrName()` and `resolveAreaMemberOverlaps()` and rewrite `parseMultiProgramCommittees()`**

Replace `parseMultiProgramCommittees()` at lines 2255-2378 of `backend/app/Services/SpecialOrder/SpecialOrderParserService.php`:
```php
    /**
     * Extract concise program prefix from "Bachelor of Science in Data Science (BSDS)" -> "BSDS".
     */
    protected function extractProgramAcronymOrName(string $rawProgramName): string
    {
        $trimmed = trim(preg_replace('/\s+/', ' ', $rawProgramName) ?? $rawProgramName);
        if (preg_match('/\(([A-Z0-9\-]{2,12})\)\s*$/', $trimmed, $m)) {
            return trim($m[1]);
        }

        $noParens = trim((string) (preg_replace('/\s*\([^)]*\)\s*/', ' ', $trimmed) ?? $trimmed));

        return $noParens !== '' ? $noParens : $trimmed;
    }

    /**
     * Deduplicate Area members already serving as Chair or Co-Chair on the same expanded committee
     * and tag their higher-role source label with "(also Area Member)".
     *
     * @param  array<string, mixed>  $chairperson
     * @param  array<int, array<string, mixed>>  $coChairs
     * @param  array<int, array<string, mixed>>  $members
     * @return array{chairperson: array<string, mixed>, co_chairs: array<int, array<string, mixed>>, members: array<int, array<string, mixed>>}
     */
    protected function resolveAreaMemberOverlaps(array $chairperson, array $coChairs, array $members): array
    {
        $normKey = fn (string $name): string => strtolower($this->normalizeName($this->cleanPersonName($name) ?: $name));
        $appendOverlapTag = function (array &$entry): void {
            $label = trim((string) ($entry['source_role_label'] ?? ''));
            if ($label !== '' && ! str_contains($label, '(also Area Member)')) {
                $entry['source_role_label'] = "{$label} (also Area Member)";
            }
        };

        $chairKey = ! empty($chairperson['name']) ? $normKey((string) $chairperson['name']) : '';
        $coKeys = [];
        foreach ($coChairs as $idx => $cc) {
            if (! empty($cc['name'])) {
                $coKeys[$normKey((string) $cc['name'])] = $idx;
            }
        }

        $filteredMembers = [];
        $seenMemberKeys = [];
        foreach ($members as $m) {
            $mName = (string) ($m['name'] ?? '');
            if ($mName === '') {
                continue;
            }
            $mKey = $normKey($mName);
            if ($chairKey !== '' && $mKey === $chairKey) {
                $appendOverlapTag($chairperson);
                continue;
            }
            if (isset($coKeys[$mKey])) {
                $appendOverlapTag($coChairs[$coKeys[$mKey]]);
                continue;
            }
            if (isset($seenMemberKeys[$mKey])) {
                continue;
            }
            $seenMemberKeys[$mKey] = true;
            $filteredMembers[] = $m;
        }

        return [
            'chairperson' => $chairperson,
            'co_chairs' => $coChairs,
            'members' => $filteredMembers,
        ];
    }

    /**
     * Parse multi-program S.O. layouts ("Team Members: <Program>" + "Area | Committee Members:")
     * into dedicated "<ProgramPrefix> <Area>" committees inheriting each program's Chair and Co-Chair
     * while keeping event-level Overall Chair / Overall Co-chairperson out of area inheritance.
     */
    protected function parseMultiProgramCommittees(array $cleanLines, string $soNumber, array $deliverables): ?array
    {
        $hasTeamMembers = false;
        $hasAreaMembers = false;
        foreach ($cleanLines as $lineObj) {
            $t = $lineObj['text'];
            if (preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/iu', $t)) {
                $hasTeamMembers = true;
            }
            if (preg_match('/^Area\s*(?:\|\s*Committee\s+Members|and\s+Committee\s+Members)/i', $t)) {
                $hasAreaMembers = true;
            }
        }

        if (! $hasTeamMembers || ! $hasAreaMembers) {
            return null;
        }

        $programs = [];
        $currentProg = null;
        $inAreaTable = false;
        $activeAreaIdx = null;
        $justOpenedTeam = false;

        $flushProgram = function () use (&$programs, &$currentProg): void {
            if ($currentProg !== null) {
                $programs[] = $currentProg;
                $currentProg = null;
            }
        };

        $openArea = function (string $areaName, array $lineObj) use (&$currentProg, &$activeAreaIdx): void {
            $cleanArea = trim($areaName, " \t:-");
            if ($cleanArea === '') {
                return;
            }
            $currentProg['areas'][] = [
                'area' => $cleanArea,
                'trace' => $this->makeTrace($lineObj),
                'members' => [],
            ];
            $activeAreaIdx = count($currentProg['areas']) - 1;
        };

        foreach ($cleanLines as $lineObj) {
            $line = $lineObj['text'];
            if ($line === '' || $this->isStopSectionLine($line)) {
                if ($this->isStopSectionLine($line)) {
                    break;
                }
                continue;
            }

            if (preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:\s*(.+)$/iu', $line, $tm)) {
                $flushProgram();
                $currentProg = [
                    'program_name' => trim($tm[1]),
                    'trace' => $this->makeTrace($lineObj),
                    'chairperson' => $this->buildRoleEntry('', null, 'Program Chairperson', 'committee_chair'),
                    'co_chairs' => [],
                    'areas' => [],
                ];
                $inAreaTable = false;
                $activeAreaIdx = null;
                $justOpenedTeam = true;
                continue;
            }

            if ($currentProg === null) {
                continue;
            }

            if ($justOpenedTeam && preg_match('/^\([A-Z0-9\-]{2,12}\)$/', $line)) {
                $currentProg['program_name'] = trim($currentProg['program_name'] . ' ' . $line);
                $justOpenedTeam = false;
                continue;
            }
            $justOpenedTeam = false;

            if (preg_match('/^(?:Functions\s*\|\s*Name|Area\s+and\s+Committee\s+Members|Area\s*\|\s*Committee\s+Members\s*:?)$/i', $line)) {
                if (stripos($line, 'Area') !== false) {
                    $inAreaTable = true;
                }
                continue;
            }

            if (preg_match('/^(Program\s+Chair(?:person)?|Chair(?:person)?)\s*(?:[:\|]\s*|\s+)(.+)$/i', $line, $cm)) {
                foreach ($this->splitPersonnelSegment($cm[2]) as $idx => $person) {
                    if ($idx === 0 && $currentProg['chairperson']['name'] === '') {
                        $currentProg['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), trim($cm[1]), 'committee_chair');
                    } else {
                        $currentProg['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), trim($cm[1]), 'committee_co_chair');
                    }
                }
                continue;
            }

            if (preg_match('/^(Co-?Chair(?:person)?)\s*(?:[:\|]\s*|\s+)(.+)$/i', $line, $ccm)) {
                foreach ($this->splitPersonnelSegment($ccm[2]) as $person) {
                    $currentProg['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), trim($ccm[1]), 'committee_co_chair');
                }
                continue;
            }

            if (! $inAreaTable) {
                continue;
            }

            $personSeg = '';
            if (str_contains($line, '|')) {
                $parts = array_map('trim', explode('|', $line));
                if (count($parts) >= 2 && $parts[0] !== '') {
                    $openArea($parts[0], $lineObj);
                    $personSeg = implode(' | ', array_slice($parts, 1));
                } else {
                    $personSeg = implode(' | ', array_filter($parts));
                }
            } elseif (! ($lineObj['right_col'] ?? false)
                && preg_match('/^([A-Za-z][A-Za-z\s\-\/&]{1,35}?)\s+((?:Dr\.|Prof\.|Engr\.|Mr\.|Ms\.|Mrs\.|Atty\.|Hon\.|Dean|Assoc\.|Asst\.)\s+.+)$/i', $line, $areaSplit)) {
                $openArea($areaSplit[1], $lineObj);
                $personSeg = $areaSplit[2];
            } elseif (! ($lineObj['right_col'] ?? false)
                && ! $this->looksLikePersonName($line)
                && preg_match('/^(?:Administration|Faculty|Curriculum|Library|Laboratory\s+Equipment|FS\s*[\-–—]\s*[A-Za-z]+)$/i', $line)) {
                $openArea($line, $lineObj);
                continue;
            } else {
                $personSeg = $line;
            }

            if ($activeAreaIdx === null) {
                $openArea('General Area', $lineObj);
            }

            $areaLabel = $currentProg['areas'][$activeAreaIdx]['area'];
            $roleLabel = "Committee Member ({$areaLabel})";
            foreach ($this->splitPersonnelSegment($personSeg) as $person) {
                $currentProg['areas'][$activeAreaIdx]['members'][] = $this->buildRoleEntry(
                    $person,
                    $this->makeTrace($lineObj),
                    $roleLabel,
                    'committee_member'
                );
            }
        }

        $flushProgram();

        $committees = [];
        foreach ($programs as $prog) {
            $prefix = $this->extractProgramAcronymOrName($prog['program_name']);
            if (empty($prog['areas'])) {
                $committees[] = [
                    'name' => $prog['program_name'],
                    'description' => "Program committee formed under {$soNumber}",
                    'source_trace' => $prog['trace'],
                    'chairperson' => $prog['chairperson'],
                    'co_chairs' => $prog['co_chairs'],
                    'members' => [],
                    'suggested_deliverables' => $deliverables,
                ];
                continue;
            }

            foreach ($prog['areas'] as $areaRow) {
                $resolved = $this->resolveAreaMemberOverlaps(
                    $prog['chairperson'],
                    $prog['co_chairs'],
                    $areaRow['members']
                );
                $committees[] = [
                    'name' => trim("{$prefix} {$areaRow['area']}"),
                    'description' => "{$prog['program_name']} — {$areaRow['area']} area formed under {$soNumber}",
                    'source_trace' => $areaRow['trace'] ?? $prog['trace'],
                    'chairperson' => $resolved['chairperson'],
                    'co_chairs' => $resolved['co_chairs'],
                    'members' => $resolved['members'],
                    'suggested_deliverables' => $deliverables,
                    '_is_multi_program_area' => true,
                ];
            }
        }

        return ! empty($committees) ? $committees : null;
    }
```

- [ ] **Step 2: Emit review warnings for empty-member multi-program area committees in `parseText()` and strip internal `_is_multi_program_area` marker**

In `parseText()` around lines 1025-1045 of `backend/app/Services/SpecialOrder/SpecialOrderParserService.php`:
```php
        foreach ($committees as &$committeeRef) {
            $isMultiArea = ! empty($committeeRef['_is_multi_program_area']);
            unset($committeeRef['_is_multi_program_area']);
            if ($isMultiArea && empty($committeeRef['members'])) {
                $warnings[] = "Area '{$committeeRef['name']}' had no extracted members; please verify or assign members manually.";
            }
        }
        unset($committeeRef);
```

- [ ] **Step 3: Run targeted Task 1 tests to verify they PASS**

Run from `backend/`:
```powershell
$env:DB_PORT='5432'; & "C:\Users\sacha\AppData\Local\Programs\php\php.exe" -d memory_limit=1024M vendor/phpunit/phpunit/phpunit tests/Feature/SmartSpecialOrderImportTest.php --filter "multi_program|empty_multi_program"
```
Expected: PASS (2 tests passed).

---

### Task 3: Few-Shot Ollama Prompt, Chunk Program-Context Carryover, and Composite Provenance Grounding

**Files:**
- Modify: `backend/app/Services/SpecialOrder/SpecialOrderParserService.php:3391-3632` (`tryOllamaStructuredExtraction`, `chunkTextForOllama`, `findCompositeHeadingTrace`)
- Modify: `backend/tests/Feature/SmartSpecialOrderImportTest.php` (add HTTP-faked Ollama unit/integration test)

**Interfaces:**
- Consumes `extractProgramAcronymOrName()` and `resolveAreaMemberOverlaps()` from Task 2.
- Adds `protected function extractMultiProgramHeaderContext(string $chunkText): string`
- Adds `protected function findCompositeHeadingTrace(array $lines, string $committeeName): ?array`
- Allows test override cleanly inside `tryOllamaStructuredExtraction()` via optional config/flag (`! app()->runningUnitTests() || config('services.ollama.allow_in_tests', false)`) so PHPUnit `Http::fake()` tests can exercise the real Ollama prompt & grounding logic without touching live Ollama during normal unit runs.

- [ ] **Step 1: Write failing `Http::fake()` Ollama multi-program test in `SmartSpecialOrderImportTest.php`**

Add at the end of `SmartSpecialOrderImportTest.php`:
```php
    public function test_ollama_few_shot_expansion_grounds_composite_program_areas_and_tags_overlaps(): void
    {
        config()->set('services.ollama.allow_in_tests', true);

        \Illuminate\Support\Facades\Http::fake([
            'http://127.0.0.1:11434/api/tags' => \Illuminate\Support\Facades\Http::response([
                'models' => [['name' => 'llama3.2:latest']],
            ], 200),
            'http://127.0.0.1:11434/api/chat' => \Illuminate\Support\Facades\Http::response([
                'message' => [
                    'content' => json_encode([
                        'so_number' => 'S.O. No. 350, s. 2025',
                        'event_title' => 'Reconstitution of Committee for BSDS and BSEMC',
                        'submission_deadline' => '',
                        'overall_chair' => ['name' => 'Dr. Jaymer M. Jayoma', 'source_role_label' => 'Overall Chairperson'],
                        'event_co_chairs' => [['name' => 'Assoc. Prof. Jesterlyn Q. Timosan', 'source_role_label' => 'Overall Co-chairperson']],
                        'committees' => [
                            [
                                'name' => 'BSDS Administration',
                                'chairperson' => ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Program Chairperson'],
                                'co_chairs' => [['name' => 'Dr. Roland P. Abao', 'source_role_label' => 'Co-Chair']],
                                'members' => [
                                    ['name' => 'Ms. Joanna Victoria S. Pitao', 'source_role_label' => 'Committee Member (Administration)'],
                                    ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Committee Member (Administration)'],
                                ],
                            ],
                            [
                                'name' => 'BSDS Invented Hallucination',
                                'chairperson' => ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Program Chairperson'],
                                'co_chairs' => [],
                                'members' => [],
                            ],
                        ],
                    ]),
                ],
            ], 200),
        ]);

        // Garbled headers prevent heuristic parseMultiProgramCommittees() from matching, triggering Ollama fallback
        $garbledText = implode("\n", [
            'Special Order No. 350, s. 2025',
            'Overall Chairperson Dr. Jaymer M. Jayoma',
            'Overall Co-chairperson Assoc. Prof. Jesterlyn Q. Timosan',
            'Bachelor of Science in Data Science (BSDS)',
            'Program Chairperson Ms. Angel Lorraine Morales',
            'Co-Chair Dr. Roland P. Abao',
            'Administration Ms. Joanna Victoria S. Pitao',
            'Ms. Angel Lorraine Morales',
        ]);

        $service = new SpecialOrderParserService();
        $parsed = $service->parseText($garbledText, '350_garbled.docx', ['disable_sample_preset' => true]);

        config()->set('services.ollama.allow_in_tests', false);

        $this->assertSame('hybrid_ollama', $parsed['extraction_meta']['parser_mode']);
        $this->assertCount(1, $parsed['event_co_chairs']);
        $this->assertSame('Assoc. Prof. Jesterlyn Q. Timosan', $parsed['event_co_chairs'][0]['name']);

        // Grounded "BSDS Administration" kept; hallucinated "BSDS Invented Hallucination" rejected
        $this->assertCount(1, $parsed['committees']);
        $bsdaAdmin = $parsed['committees'][0];
        $this->assertSame('BSDS Administration', $bsdaAdmin['name']);
        $this->assertSame('Program Chairperson (also Area Member)', $bsdaAdmin['chairperson']['source_role_label']);
        $this->assertSame('Dr. Roland P. Abao', $bsdaAdmin['co_chairs'][0]['name']);
        $this->assertSame(['Ms. Joanna Victoria S. Pitao'], array_column($bsdaAdmin['members'], 'name'));
        $this->assertNotNull($bsdaAdmin['source_trace']);
    }
```

- [ ] **Step 2: Run test to verify it FAILS cleanly**

Run from `backend/`:
```powershell
$env:DB_PORT='5432'; & "C:\Users\sacha\AppData\Local\Programs\php\php.exe" -d memory_limit=1024M vendor/phpunit/phpunit/phpunit tests/Feature/SmartSpecialOrderImportTest.php --filter "ollama_few_shot_expansion"
```
Expected: FAIL because `tryOllamaStructuredExtraction()` returns `null` in unit tests and `findLineContaining()` rejects `"BSDS Administration"`.

- [ ] **Step 3: Implement few-shot prompt, chunk carryover, composite grounding check, and overlap resolution in `SpecialOrderParserService.php`**

1. In `tryOllamaStructuredExtraction()` (`backend/app/Services/SpecialOrder/SpecialOrderParserService.php:3391`):
   - Allow test overrides via `config('services.ollama.allow_in_tests', false)`:
```php
        if (app()->runningUnitTests() && ! config('services.ollama.allow_in_tests', false)) {
            return null;
        }
```
   - Track `$activeProgramHeader` across chunks using `$this->extractMultiProgramHeaderContext($chunkText)` and prepend it when chunk `$chunkIdx > 0` lacks its own `Team Members:` header:
```php
            $activeProgramHeader = '';
            foreach ($chunks as $chunkIdx => $chunkText) {
                $effectiveChunk = $chunkText;
                if ($chunkIdx > 0 && $activeProgramHeader !== ''
                    && ! preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/im', $chunkText)) {
                    $effectiveChunk = "[Continued Program Leadership Context]\n{$activeProgramHeader}\n\n{$chunkText}";
                }
```
   - Update Rule 3 + add the compact few-shot example inside `$prompt` (and inject `{$effectiveChunk}` at `Chunk text:` instead of `{$chunkText}`):
```php
3. Multi-program offering tables ("Team Members: <Program Name> (<ACRONYM>)" + "Program Chairperson" + "Co-Chair" + "Area | Committee Members:"):
   - Keep "Overall Chairperson" in "overall_chair" and "Overall Co-chairperson" in "event_co_chairs" ONLY. NEVER repeat them onto area committees.
   - Create ONE committee per Area row named "<ACRONYM> <Area>" (e.g., "BSDS Administration", "BSDS Faculty", "BSEMC Curriculum").
   - Inherit ONLY that program's "Program Chairperson" into "chairperson" and "Co-Chair" into "co_chairs" on EVERY area committee of that program, and do NOT duplicate them in "members".
Example multi-program mapping:
Input snippet:
Overall Chairperson: Dr. J. Jayoma | Overall Co-chairperson: Assoc. Prof. J. Timosan
Team Members: Bachelor of Science in Data Science (BSDS)
Program Chairperson: Ms. Angel Lorraine Morales | Co-Chair: Dr. Roland P. Abao
Curriculum: Dr. Roland P. Abao, Dr. C. Abalorio
Output committees:
[{"name":"BSDS Curriculum","chairperson":{"name":"Ms. Angel Lorraine Morales","source_role_label":"Program Chairperson"},"co_chairs":[{"name":"Dr. Roland P. Abao","source_role_label":"Co-Chair"}],"members":[{"name":"Dr. C. Abalorio","source_role_label":"Committee Member (Curriculum)"}]}]
```
   - Update committee grounding & overlap resolution inside `foreach ($decoded['committees'] ?? [] as $c)`:
```php
                    $cName = trim((string) $c['name']);
                    $cTrace = $this->findLineContaining($indexedLines, $cName)
                        ?? $this->findCompositeHeadingTrace($indexedLines, $cName);
                    if ($cTrace === null) {
                        continue;
                    }

                    $chairEntry = $normalizeAiPerson($c['chairperson'] ?? '', 'Committee Chair', 'committee_chair')
                        ?? $this->buildRoleEntry('', null, 'Committee Chair', 'committee_chair');
                    $coChairEntries = array_values(array_filter(array_map(
                        fn ($p) => $normalizeAiPerson($p, 'Co-Chair', 'committee_co_chair'),
                        (array) ($c['co_chairs'] ?? [])
                    )));
                    $memberEntries = array_values(array_filter(array_map(
                        fn ($p) => $normalizeAiPerson($p, 'Member', 'committee_member'),
                        (array) ($c['members'] ?? [])
                    )));

                    $resolved = $this->resolveAreaMemberOverlaps($chairEntry, $coChairEntries, $memberEntries);
                    $chairEntry = $resolved['chairperson'];
                    $coChairEntries = $resolved['co_chairs'];
                    $memberEntries = $resolved['members'];
```
   - Update `$activeProgramHeader` at end of each chunk iteration:
```php
                $detectedHeader = $this->extractMultiProgramHeaderContext($chunkText);
                if ($detectedHeader !== '') {
                    $activeProgramHeader = $detectedHeader;
                }
```

2. Add `extractMultiProgramHeaderContext()` and `findCompositeHeadingTrace()` right above `findLineContaining()`:
```php
    protected function extractMultiProgramHeaderContext(string $chunkText): string
    {
        $lines = preg_split('/\r?\n/', $chunkText) ?: [];
        $activeLines = [];
        foreach ($lines as $line) {
            if (preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/iu', $line)) {
                $activeLines = [$line];
            } elseif (! empty($activeLines) && count($activeLines) < 5
                && preg_match('/^(?:\([A-Z0-9\-]{2,12}\)|Program\s+Chair(?:person)?|Chair(?:person)?|Co-?Chair(?:person)?)\b/i', $line)) {
                $activeLines[] = $line;
            }
        }

        return implode("\n", $activeLines);
    }

    protected function findCompositeHeadingTrace(array $lines, string $committeeName): ?array
    {
        $parts = preg_split('/\s+/', trim($committeeName), 2);
        if (! is_array($parts) || count($parts) < 2) {
            return null;
        }

        [$prefix, $area] = [$parts[0], trim($parts[1])];
        if (strlen($prefix) < 2 || strlen($area) < 3) {
            return null;
        }

        $prefixMatched = false;
        foreach ($lines as $lineObj) {
            $t = (string) ($lineObj['text'] ?? '');
            if ($t !== '' && preg_match('/\b' . preg_quote($prefix, '/') . '\b/i', $t)) {
                $prefixMatched = true;
                break;
            }
        }
        if (! $prefixMatched) {
            return null;
        }

        foreach ($lines as $lineObj) {
            $t = (string) ($lineObj['text'] ?? '');
            if ($t !== '' && stripos($t, $area) !== false) {
                return $this->makeTrace($lineObj);
            }
        }

        return null;
    }
```

- [ ] **Step 4: Run tests to verify PASS**

Run from `backend/`:
```powershell
$env:DB_PORT='5432'; & "C:\Users\sacha\AppData\Local\Programs\php\php.exe" -d memory_limit=1024M vendor/phpunit/phpunit/phpunit tests/Feature/SmartSpecialOrderImportTest.php --testdox
```
Expected: ALL tests in `SmartSpecialOrderImportTest` PASS (17/17 tests).

- [ ] **Step 5: Verify against live S.O. 350 DOCX (`media_1796587135274_b4e53f4e.docx`) and full PHPUnit suite, then commit**

1. Run isolated CLI verification against local Ollama `llama3.2:latest` on `350_bsds_bsemc.docx` and verify expanded `<Program> <Area>` committees without touching `iTasks` DB.
2. Run the full PHPUnit suite (`vendor/phpunit/phpunit/phpunit`) and verify 0 failures.
3. Commit on `feature/ui-polish-and-so-import-sync`:
```powershell
git add -- backend/app/Services/SpecialOrder/SpecialOrderParserService.php backend/tests/Feature/SmartSpecialOrderImportTest.php backend/tests/Fixtures/so/so_anonymized_multi_program_offering.txt
git commit -m "feat(so-import): expand multi-program S.O. areas with chair inheritance and few-shot Ollama grounding"
```
