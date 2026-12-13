<?php

namespace App\Services\SpecialOrder;

use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

class SpecialOrderParserService
{
    /**
     * Titles and prefixes to strip when normalizing personnel names.
     */
    protected const TITLE_PREFIXES = [
        'assoc\.?\s*prof\.?', 'asst\.?\s*prof\.?', 'assi\.?\s*prof\.?', 'dr\.?', 'doctor', 'engr\.?', 'engineer',
        'prof\.?', 'professor', 'atty\.?', 'attorney', 'hon\.?', 'dean', 'director',
        'dir\.?', 'instr\.?', 'instructor', 'for\.?', 'forester', 'mr\.?', 'ms\.?', 'mrs\.?', 'rev\.?',
        'fr\.?', 'sr\.?', 'arch\.?', 'cpa',
    ];

    /**
     * Post-nominal academic credentials/suffixes stripped when matching user accounts.
     */
    protected const NAME_SUFFIXES = [
        'phd', 'ph\.?d\.?', 'dit', 'd\.?i\.?t\.?', 'edd', 'ed\.?d\.?', 'm\.?sc\.?', 'msc',
        'm\.?eng\.?', 'meng', 'd\.?eng\.?', 'deng', 'msit', 'mit',
        'mcs', 'mba', 'mpa', 'lpt', 'cpa', 'pece', 'ece', 'pme', 'jr\.?', 'sr\.?',
        'ii', 'iii', 'iv',
    ];

    /**
     * Maximum number of PDF pages rendered through WinRT OCR per upload.
     */
    protected const MAX_OCR_PAGES = 25;

    /**
     * Role regex fragments used to parse diverse Special Order structures.
     * Group 1 captures the exact source role label; Group 2 captures the assigned personnel segment.
     */
    protected const OVERALL_CHAIR_ROLE_REGEX = '/^(Over-?all\s+(?:Organizing\s+)?Chair(?:person)?|General\s+Chair(?:person)?|Overall\s+Head|Overall\s+In-?Charge|Head\s+of\s+Task\s+Force|Task\s+Force\s+Chair(?:person)?|Steering\s+(?:Committee\s+)?Chair(?:person)?|Advisory\s+(?:Committee\s+)?Chair(?:person)?|Project\s+Manager(?:\/Leader)?|Project\s+Leader|Project\s+Director|Event\s+Director|Chief\s+Coordinator)\s*(?:[:\-\|]\s*|\s+)(.*)$/iu';
    protected const EVENT_CO_CHAIR_ROLE_REGEX = '/^(EVENT\s+CO-?CHAIR(?:PERSON)?S?|OVERALL\s+(?:ORGANIZING\s+)?CO-?CHAIR(?:PERSON)?S?|GENERAL\s+CO-?CHAIR(?:PERSON)?S?|EXECUTIVE\s+CO-?CHAIR(?:PERSON)?S?|OVERALL\s+VICE[\s\-]?CHAIR(?:PERSON)?S?|ASSISTANT\s+OVERALL\s+CHAIR(?:PERSON)?S?|DEPUTY\s+DIRECTORS?|CO-?PROJECT\s+LEADERS?)\s*(?:[:\-\|]\s*|\s*)(.*)$/iu';
    protected const CHAIR_ROLE_REGEX = '/^(Committee\s+Chair(?:person)?|Sub-?Committee\s+Chair(?:person)?|Program\s+Chair(?:person)?|Committee\s+Head|Sub-?Committee\s+Head|Chair(?:person|man|woman)?s?|Team\s+Lead(?:er)?|Working\s+Group\s+(?:Chair(?:person)?|Head|Lead)|TWG\s+(?:Chair(?:person)?|Head|Lead)|Cluster\s+(?:Chair(?:person)?|Head|Lead)|Unit\s+(?:Head|Lead|Chair(?:person)?)|Area\s+Chair(?:person)?|Chief\s+Secretariat|Secretariat\s+Head|Head\s+of\s+Secretariat|Head|Lead|Coordinator|Lead\s+Facilitator|Focal\s+Person|Point\s+Person|Person[\s\-]?In[\s\-]?Charge|In-?Charge|Adviser)\s*(?:[:\-\|]\s*|\s+)(.*)$/iu';
    protected const CO_CHAIR_ROLE_REGEX = '/^(Co-?Chair(?:person)?s?|Vice[\s\-]?Chair(?:person)?s?|Assistant\s+Chair(?:person)?s?|Asst\.?\s+Chair(?:person)?s?|Co-?Head|Co-?Lead|Assistant\s+Head|Asst\.?\s+Head|Deputy\s+(?:Head|Lead|Chair)|Assistant\s+Coordinator|Asst\.?\s+Coordinator|Sub-?Chair(?:person)?|Alternate\s+Chair(?:person)?)\s*(?:[:\-\|]\s*|\s+)(.*)$/iu';
    protected const MEMBER_ROLE_REGEX = '/^(Committee\s+Members?|TWG\s+Members?|Technical\s+Working\s+Group\s+Members?|Tarpaulin\s+Members?|Stage\s+Decoration\s+Members?|Tarpaulin(?=\s*[:\-\|])|Stage\s+Decoration(?=\s*[:\-\|])|Members?|Support\s+Staff|Technical\s+(?:Staff|Support|Personnel)|Secretariat\s+Members?|Secretariat(?=\s*[:\-\|])|Personnel|Staff|Representatives?|Participants?|Documentors?|Documenters?|Encoders?|Rapporteurs?|Facilitators?|Moderators?|Resource\s+Persons?|Logistics\s+Aides?|Liaisons?|Ushers?|Usherettes?|Consultants?)\s*(?:[:\-\|]\s*|\s+)(.*)$/iu';

    /**
     * Parse an uploaded PDF, scanned image, DOCX, or TXT file into structured Special Order data.
     *
     * @throws \RuntimeException when no readable text can be extracted.
     */
    public function parseFile(string $filePath, ?string $originalFilename = null, bool $allowSamplePreset = false): array
    {
        $doc = $this->extractDocumentContent($filePath, $originalFilename);

        if (trim($doc['raw_text']) === '') {
            throw new \RuntimeException(
                'Could not extract readable text from the uploaded document. If this is a scanned PDF or image, please verify it is clear and unobstructed.'
            );
        }

        $doc['disable_sample_preset'] = ! $allowSamplePreset;
        $parsed = $this->parseText($doc['raw_text'], $originalFilename, $doc);

        return $this->matchPersonnelToAccounts($parsed);
    }

    /**
     * Extract text and per-page structure from PDF, image, DOCX, or TXT files.
     *
     * @return array{pages: array<int, string>, raw_text: string, method: string, method_label: string, warnings: array<int, string>}
     */
    public function extractDocumentContent(string $filePath, ?string $originalFilename = null): array
    {
        if (! file_exists($filePath)) {
            return [
                'pages' => [],
                'raw_text' => '',
                'method' => 'missing',
                'method_label' => 'Missing File',
                'warnings' => ['Uploaded file could not be located on disk.'],
            ];
        }

        $ext = strtolower(pathinfo($originalFilename ?? $filePath, PATHINFO_EXTENSION));
        $detectedKind = $this->detectFileKind($filePath, $ext);

        if ($detectedKind === 'txt') {
            $raw = $this->normalizeUtf8((string) @file_get_contents($filePath));
            $pages = $this->splitTextIntoPages($raw);

            return [
                'pages' => $pages,
                'raw_text' => implode("\n\n", $pages),
                'method' => 'plain_text',
                'method_label' => 'Plain Text Document',
                'warnings' => [],
            ];
        }

        if ($detectedKind === 'docx') {
            return $this->extractDocxContent($filePath);
        }

        if ($detectedKind === 'image') {
            return $this->extractImageContent($filePath);
        }

        return $this->extractPdfContent($filePath);
    }

    /**
     * Detect the actual container type via magic bytes first, falling back to file extension.
     */
    protected function detectFileKind(string $filePath, string $ext): string
    {
        $header = (string) @file_get_contents($filePath, false, null, 0, 16);

        if (str_starts_with($header, '%PDF-')) {
            return 'pdf';
        }
        if (str_starts_with($header, "\x89PNG\r\n\x1A\n") || str_starts_with($header, "\xFF\xD8\xFF")) {
            return 'image';
        }

        if ($ext === 'txt') {
            return 'txt';
        }
        if ($ext === 'docx') {
            return 'docx';
        }
        if (in_array($ext, ['png', 'jpg', 'jpeg', 'bmp', 'tif', 'tiff', 'webp'], true)) {
            return 'image';
        }

        return 'pdf';
    }

    /**
     * Backwards-compatible helper returning flat extracted text from a PDF.
     */
    public function extractTextFromPdf(string $filePath): string
    {
        return $this->extractPdfContent($filePath)['raw_text'];
    }

    /**
     * Extract text from a DOCX archive including headers and page breaks.
     *
     * @return array{pages: array<int, string>, raw_text: string, method: string, method_label: string, warnings: array<int, string>}
     */
    protected function extractDocxContent(string $filePath): array
    {
        if (! class_exists(\ZipArchive::class) || ! file_exists($filePath)) {
            return [
                'pages' => [],
                'raw_text' => '',
                'method' => 'docx_xml',
                'method_label' => 'DOCX Document',
                'warnings' => ['ZipArchive extension unavailable to read DOCX file.'],
            ];
        }

        $zip = new \ZipArchive();
        if ($zip->open($filePath) !== true) {
            return [
                'pages' => [],
                'raw_text' => '',
                'method' => 'docx_xml',
                'method_label' => 'DOCX Document',
                'warnings' => ['Could not open DOCX archive.'],
            ];
        }

        $headerTexts = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            if ($name && preg_match('#^word/header\d*\.xml$#i', $name)) {
                $hXml = $zip->getFromName($name) ?: '';
                if ($hXml !== '') {
                    $headerTexts[] = $this->xmlFragmentToText($hXml);
                }
            }
        }

        $bodyXml = $zip->getFromName('word/document.xml') ?: '';
        $zip->close();

        if ($bodyXml === '') {
            return [
                'pages' => [],
                'raw_text' => '',
                'method' => 'docx_xml',
                'method_label' => 'DOCX Document',
                'warnings' => [],
            ];
        }

        $marker = "\n<<<ITASK_PAGE_BREAK>>>\n";
        $bodyXml = preg_replace('/<w:br\b[^>]*w:type="page"[^>]*\/?>/i', $marker, $bodyXml) ?? $bodyXml;
        $bodyText = $this->xmlFragmentToText($bodyXml);

        $combined = trim(implode("\n", array_filter([implode("\n", $headerTexts), $bodyText])));
        $rawPages = array_values(array_filter(array_map('trim', explode('<<<ITASK_PAGE_BREAK>>>', $combined))));

        $pages = [];
        foreach ($rawPages as $idx => $pageText) {
            $pages[$idx + 1] = $pageText;
        }
        if (empty($pages) && $combined !== '') {
            $pages[1] = $combined;
        }

        return [
            'pages' => $pages,
            'raw_text' => implode("\n\n", $pages),
            'method' => 'docx_xml',
            'method_label' => 'DOCX Document',
            'warnings' => [],
        ];
    }

    protected function xmlFragmentToText(string $xml): string
    {
        // Strip alternate VML fallback blocks and OpenXML numeric positioning elements before tag stripping
        $xml = preg_replace('#<mc:Fallback\b[^>]*>.*?</mc:Fallback>#is', '', $xml) ?? $xml;
        $xml = preg_replace('#<wp:(?:positionH|positionV|posOffset|pctWidth|pctHeight|pctPosHOffset|pctPosVOffset|align)\b[^>]*>.*?</wp:(?:positionH|positionV|posOffset|pctWidth|pctHeight|pctPosHOffset|pctPosVOffset|align)>#is', '', $xml) ?? $xml;

        $xml = str_replace(['</w:p>', '</w:tr>', '<w:br/>', '<w:tab/>'], ["\n", "\n", "\n", ' '], $xml);
        $xml = preg_replace('#</w:tc>\s*<w:tc[^>]*>#i', ' | ', $xml) ?? $xml;

        return trim(html_entity_decode(strip_tags($xml), ENT_QUOTES | ENT_XML1, 'UTF-8'));
    }

    /**
     * Extract text from an uploaded image (scanned photo or screenshot of a Special Order).
     *
     * @return array{pages: array<int, string>, raw_text: string, method: string, method_label: string, warnings: array<int, string>}
     */
    protected function extractImageContent(string $filePath): array
    {
        if (PHP_OS_FAMILY === 'Windows') {
            $ocr = $this->runWindowsWinRtOcr($filePath, 'image');
            if (! empty($ocr['pages'])) {
                return [
                    'pages' => $ocr['pages'],
                    'raw_text' => implode("\n\n", $ocr['pages']),
                    'method' => 'windows_image_ocr',
                    'method_label' => 'Direct Image OCR (Windows WinRT)',
                    'warnings' => $ocr['warnings'],
                ];
            }
        }

        return [
            'pages' => [],
            'raw_text' => '',
            'method' => 'windows_image_ocr',
            'method_label' => 'Direct Image OCR',
            'warnings' => ['Image OCR did not detect legible text on this image.'],
        ];
    }

    /**
     * Multi-strategy PDF text extraction:
     * 1. Poppler pdftotext (-layout) if installed & yields clean multi-word text.
     * 2. Pure-PHP FlateDecode/UTF-16BE PDF text stream parser if PDF is cleanly text-encoded (and not scan-dominated).
     * 3. Native Windows WinRT PDF renderer (Windows.Data.Pdf.PdfDocument + Windows.Media.Ocr.OcrEngine, or pdftoppm if present).
     * 4. Final fallback to pure-PHP partial text if WinRT OCR unavailable/empty.
     *
     * @return array{pages: array<int, string>, raw_text: string, method: string, method_label: string, warnings: array<int, string>}
     */
    protected function extractPdfContent(string $filePath): array
    {
        $warnings = [];

        // Strategy 1: Poppler pdftotext CLI if installed
        $pdftotext = $this->findPopplerBinary('pdftotext');
        if ($pdftotext !== null) {
            try {
                $process = new Process([$pdftotext, '-layout', $filePath, '-']);
                $process->setTimeout(25);
                $process->run();
                if ($process->isSuccessful()) {
                    $extracted = $this->normalizeUtf8($process->getOutput());
                    if ($this->hasReadableDocumentText($extracted, 60)) {
                        $pages = $this->splitTextIntoPages($extracted);

                        return [
                            'pages' => $pages,
                            'raw_text' => implode("\n\n", $pages),
                            'method' => 'pdftotext',
                            'method_label' => 'Native PDF Text (pdftotext)',
                            'warnings' => [],
                        ];
                    }
                }
            } catch (\Throwable $e) {
                Log::debug('pdftotext skipped/failed: ' . $e->getMessage());
            }
        }

        // Strategy 2: Check pure-PHP PDF stream decoding (instant for digital text-layer PDFs & test fixtures)
        $phpExtracted = $this->extractTextViaPurePhpPdf($filePath);
        $rawPdfBytes = (string) @file_get_contents($filePath);
        $declaredPages = max(1, (int) preg_match_all('/\/Type\s*\/Page\b(?!s)/', $rawPdfBytes));
        $imageObjectCount = (int) preg_match_all('/\/Subtype\s*\/Image\b/', $rawPdfBytes);

        $phpNonEmptyLines = count(array_filter(preg_split('/\r?\n/', trim($phpExtracted)) ?: [], fn (string $l) => trim($l) !== ''));
        $phpWordCount = str_word_count($phpExtracted);
        $isFragmentedHiddenOcr = $imageObjectCount >= $declaredPages
            && $phpNonEmptyLines >= ($declaredPages * 25)
            && ($phpWordCount / max(1, $phpNonEmptyLines)) < 2.6;

        $phpTextSufficient = $this->hasReadableDocumentText($phpExtracted, max(60, $declaredPages * 35))
            && ! ($imageObjectCount >= $declaredPages && mb_strlen($phpExtracted) < $declaredPages * 250)
            && ! $isFragmentedHiddenOcr;

        if ($phpTextSufficient) {
            $pages = $this->splitTextIntoPages($phpExtracted);

            return [
                'pages' => $pages,
                'raw_text' => implode("\n\n", $pages),
                'method' => 'php_pdf_stream',
                'method_label' => 'Embedded PDF Text Layer',
                'warnings' => [],
            ];
        }

        // Strategy 3: Native Windows WinRT PDF Renderer + OCR Engine (no external binaries required!)
        if (PHP_OS_FAMILY === 'Windows') {
            $ocr = $this->runWindowsWinRtOcr($filePath, 'pdf');
            if (! empty($ocr['pages'])) {
                $joined = implode("\n\n", $ocr['pages']);
                if ($this->hasReadableDocumentText($joined, 20)) {
                    return [
                        'pages' => $ocr['pages'],
                        'raw_text' => $joined,
                        'method' => $ocr['method'],
                        'method_label' => $ocr['method_label'],
                        'warnings' => $ocr['warnings'],
                        'embedded_text_hint' => $phpExtracted,
                    ];
                }
            }
            $warnings = array_merge($warnings, $ocr['warnings']);
        }

        // Strategy 4: Fall back to whatever readable text pure-PHP managed to salvage
        if (trim($phpExtracted) !== '' && $this->hasReadableDocumentText($phpExtracted, 15)) {
            $pages = $this->splitTextIntoPages($phpExtracted);

            return [
                'pages' => $pages,
                'raw_text' => implode("\n\n", $pages),
                'method' => 'php_pdf_stream_partial',
                'method_label' => 'Partial PDF Text Stream',
                'warnings' => $warnings,
            ];
        }

        return [
            'pages' => [],
            'raw_text' => '',
            'method' => 'failed',
            'method_label' => 'Unreadable Document',
            'warnings' => $warnings,
        ];
    }

    /**
     * Pure PHP PDF text extraction handling uncompressed/FlateDecode streams, octal/hex/UTF-16BE strings, and BT/ET blocks.
     */
    protected function extractTextViaPurePhpPdf(string $filePath): string
    {
        try {
            $content = @file_get_contents($filePath);
            if (! $content) {
                return '';
            }

            $chunks = [];
            if (preg_match_all('/stream\r?\n(.*?)\r?\nendstream/s', $content, $streamMatches)) {
                foreach ($streamMatches[1] as $stream) {
                    $decoded = @gzuncompress($stream);
                    if ($decoded === false) {
                        $decoded = @gzinflate($stream);
                    }
                    $block = ($decoded !== false) ? $decoded : $stream;

                    if (stripos($block, 'Tj') === false && stripos($block, 'TJ') === false) {
                        continue;
                    }

                    $lineParts = [];
                    if (preg_match_all('/\[((?:[^\[\]]|\((?:\\\\.|[^\\\\)])*\))*)\]\s*TJ|\(((?:\\\\.|[^\\\\)])*)\)\s*Tj|<([0-9A-Fa-f\s]+)>\s*Tj|(\r?\n|T[Dd\*]|Tm)/s', $block, $tokens, PREG_SET_ORDER)) {
                        foreach ($tokens as $tok) {
                            if (! empty($tok[1])) {
                                $arrText = '';
                                if (preg_match_all('/\(((?:\\\\.|[^\\\\)])*)\)|<([0-9A-Fa-f\s]+)>/', $tok[1], $inner, PREG_SET_ORDER)) {
                                    foreach ($inner as $part) {
                                        $arrText .= ! empty($part[1])
                                            ? $this->decodePdfLiteralString($part[1])
                                            : $this->decodePdfHexString($part[2] ?? '');
                                    }
                                }
                                if (trim($arrText) !== '') {
                                    $lineParts[] = $arrText;
                                }
                            } elseif (isset($tok[2]) && $tok[2] !== '') {
                                $lineParts[] = $this->decodePdfLiteralString($tok[2]);
                            } elseif (! empty($tok[3])) {
                                $lineParts[] = $this->decodePdfHexString($tok[3]);
                            } elseif (! empty($tok[4]) && preg_match('/^(?:T[Dd\*]|Tm)$/', $tok[4])) {
                                $lineParts[] = "\n";
                            }
                        }
                    }

                    $blockText = trim(preg_replace("/[ \t]+/", ' ', implode(' ', $lineParts)) ?? '');
                    $blockText = preg_replace("/ *\n */", "\n", $blockText) ?? $blockText;
                    if ($blockText !== '') {
                        $chunks[] = $blockText;
                    }
                }
            }

            $hasEmbeddedImages = preg_match('/\/Subtype\s*\/Image\b/', $content) === 1;
            if (empty($chunks) && ! $hasEmbeddedImages) {
                foreach (preg_split('/\r?\n/', $content) ?: [] as $line) {
                    $trimmed = trim($line);
                    if (preg_match('/^[A-Za-z0-9\s,\.\-\:\(\)\/]{12,}$/', $trimmed)
                        && ! str_starts_with($trimmed, '%')
                        && ! str_contains($trimmed, 'obj')
                        && ! str_contains($trimmed, 'xref')) {
                        $chunks[] = $trimmed;
                    }
                }
            }

            return trim($this->normalizeUtf8(implode("\n", $chunks)));
        } catch (\Throwable $e) {
            Log::warning('Pure PHP PDF extraction failed: ' . $e->getMessage());

            return '';
        }
    }

    protected function decodePdfLiteralString(string $raw): string
    {
        $unescaped = preg_replace_callback('/\\\\([nrtbf()\\\\]|[0-7]{1,3})/', function ($m) {
            return match ($m[1]) {
                'n' => "\n",
                'r' => "\r",
                't' => "\t",
                'b' => "\x08",
                'f' => "\f",
                '(', ')', '\\' => $m[1],
                default => chr(octdec($m[1])),
            };
        }, $raw) ?? $raw;

        if (str_starts_with($unescaped, "\xFE\xFF")) {
            $converted = @mb_convert_encoding(substr($unescaped, 2), 'UTF-8', 'UTF-16BE');

            return $converted !== false ? $converted : $unescaped;
        }

        return $this->normalizeUtf8($unescaped);
    }

    protected function decodePdfHexString(string $hex): string
    {
        $cleanHex = preg_replace('/\s+/', '', $hex) ?? '';
        if ($cleanHex === '') {
            return '';
        }
        if (strlen($cleanHex) % 2 === 1) {
            $cleanHex .= '0';
        }
        $bytes = @hex2bin($cleanHex);
        if ($bytes === false) {
            return '';
        }
        if (str_starts_with($bytes, "\xFE\xFF")) {
            $converted = @mb_convert_encoding(substr($bytes, 2), 'UTF-8', 'UTF-16BE');

            return $converted !== false ? $converted : '';
        }

        return $this->normalizeUtf8($bytes);
    }

    protected function normalizeUtf8(string $text): string
    {
        if ($text === '') {
            return '';
        }

        $utf8 = function_exists('iconv') ? @iconv('UTF-8', 'UTF-8//IGNORE', $text) : false;
        if ($utf8 === false) {
            $utf8 = @mb_convert_encoding($text, 'UTF-8', 'UTF-8');
        }
        $safe = is_string($utf8) ? $utf8 : '';
        $clean = preg_replace('/[^\P{C}\n\r\t\f]/u', '', $safe);
        $result = is_string($clean) ? $clean : $safe;

        return str_replace(["\r\n", "\r"], "\n", $result);
    }

    /**
     * Check whether extracted text looks like real human language rather than binary/CMap gibberish.
     */
    protected function hasReadableDocumentText(string $text, int $minWordsAlpha = 40): bool
    {
        $trimmed = trim($text);
        if ($trimmed === '') {
            return false;
        }

        preg_match_all('/[A-Za-z]/', $trimmed, $alphaMatches);
        $alphaCount = count($alphaMatches[0]);
        if ($alphaCount < $minWordsAlpha) {
            return false;
        }

        preg_match_all('/\b[A-Za-z]{2,}\b/', $trimmed, $wordMatches);

        return count($wordMatches[0]) >= max(4, (int) floor($minWordsAlpha / 8));
    }

    /**
     * Split extracted text on form-feed page breaks (`\f`) into 1-indexed pages.
     *
     * @return array<int, string>
     */
    protected function splitTextIntoPages(string $text): array
    {
        $rawPages = explode("\f", $text);
        $pages = [];
        $pageNum = 1;
        foreach ($rawPages as $p) {
            $clean = trim($p);
            if ($clean !== '') {
                $pages[$pageNum++] = $clean;
            }
        }

        if (empty($pages) && trim($text) !== '') {
            $pages[1] = trim($text);
        }

        return $pages;
    }

    /**
     * Locate a Poppler binary (pdftotext / pdftoppm) on PATH or common Windows install paths.
     */
    protected function findPopplerBinary(string $name): ?string
    {
        $configuredDir = env('POPPLER_BIN_PATH');
        if ($configuredDir) {
            $candidate = rtrim($configuredDir, "\\/") . DIRECTORY_SEPARATOR . $name . (PHP_OS_FAMILY === 'Windows' ? '.exe' : '');
            if (file_exists($candidate)) {
                return $candidate;
            }
        }

        if (PHP_OS_FAMILY === 'Windows') {
            $whereOut = [];
            $whereCode = -1;
            @exec('where.exe ' . escapeshellarg($name) . ' 2>NUL', $whereOut, $whereCode);
            if ($whereCode === 0 && ! empty($whereOut[0]) && file_exists(trim($whereOut[0]))) {
                return trim($whereOut[0]);
            }

            $patterns = [
                'C:\\Users\\*\\AppData\\Local\\Microsoft\\WinGet\\Packages\\*Poppler*\\*\\Library\\bin\\' . $name . '.exe',
                'C:\\Users\\*\\AppData\\Local\\Microsoft\\WinGet\\Packages\\*Poppler*\\*\\bin\\' . $name . '.exe',
                'C:\\Program Files\\poppler*\\*\\bin\\' . $name . '.exe',
                'C:\\poppler\\*\\bin\\' . $name . '.exe',
            ];
            foreach ($patterns as $pattern) {
                $matches = glob($pattern);
                if (! empty($matches) && file_exists($matches[0])) {
                    return $matches[0];
                }
            }
        } else {
            $which = trim((string) @shell_exec('which ' . escapeshellarg($name) . ' 2>/dev/null'));
            if ($which !== '' && file_exists($which)) {
                return $which;
            }
        }

        return null;
    }

    /**
     * Execute built-in Windows WinRT PDF rendering (Windows.Data.Pdf.PdfDocument) and/or OCR
     * (Windows.Media.Ocr.OcrEngine) without external dependencies like Poppler or Tesseract.
     *
     * @return array{pages: array<int, string>, method: string, method_label: string, warnings: array<int, string>}
     */
    protected function runWindowsWinRtOcr(string $filePath, string $mode = 'pdf'): array
    {
        @set_time_limit(180);
        $tempDir = storage_path('app/temp_so_ocr_' . uniqid('', true));
        if (! @mkdir($tempDir, 0775, true) && ! is_dir($tempDir)) {
            return [
                'pages' => [],
                'method' => 'windows_winrt_ocr',
                'method_label' => 'Windows WinRT OCR',
                'warnings' => ['Unable to create temporary directory for OCR processing.'],
            ];
        }

        $warnings = [];
        $usedPopplerImages = false;

        try {
            $targetPath = $filePath;
            $psMode = $mode;

            // Optional optimization: if pdftoppm is installed, it can also pre-render pages
            if ($mode === 'pdf') {
                $pdftoppm = $this->findPopplerBinary('pdftoppm');
                if ($pdftoppm !== null) {
                    $prefix = $tempDir . DIRECTORY_SEPARATOR . 'page';
                    $ppmProcess = new Process([$pdftoppm, '-png', '-r', '180', '-l', (string) self::MAX_OCR_PAGES, $filePath, $prefix]);
                    $ppmProcess->setTimeout(60);
                    $ppmProcess->run();
                    if ($ppmProcess->isSuccessful() && ! empty(glob($tempDir . DIRECTORY_SEPARATOR . 'page-*.png'))) {
                        $psMode = 'folder';
                        $targetPath = $tempDir;
                        $usedPopplerImages = true;
                    }
                }
            }

            $psScript = <<<'PS1'
param(
    [string]$TargetPath,
    [string]$Mode = 'pdf',
    [int]$MaxPages = 25
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
$asTaskVoid = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
})[0]

function AwaitOp($WinRtTask, $ResultType) {
    $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
}
function AwaitAction($WinRtAction) {
    $netTask = $asTaskVoid.Invoke($null, @($WinRtAction))
    $netTask.Wait(-1) | Out-Null
}

[Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null
[Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime] | Out-Null
[Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null

$ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $ocr) { $ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US')) }
if (-not $ocr) { throw "No Windows OCR language pack installed." }

function Emit-OcrRows($stream, [int]$pageNum) {
    $decoder = AwaitOp ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = AwaitOp ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $pageWidth = [double]$bitmap.PixelWidth
    $res = AwaitOp ($ocr.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])

    $items = @()
    foreach ($line in $res.Lines) {
        if ($line.Words.Count -gt 0) {
            $minX = ($line.Words | ForEach-Object { $_.BoundingRect.X } | Measure-Object -Minimum).Minimum
            $maxX = ($line.Words | ForEach-Object { $_.BoundingRect.X + $_.BoundingRect.Width } | Measure-Object -Maximum).Maximum
            $minY = ($line.Words | ForEach-Object { $_.BoundingRect.Y } | Measure-Object -Minimum).Minimum
            $avgH = ($line.Words | ForEach-Object { $_.BoundingRect.Height } | Measure-Object -Average).Average
            $items += [PSCustomObject]@{ X = [double]$minX; MaxX = [double]$maxX; Y = [double]$minY; H = [double]$avgH; Text = $line.Text }
        }
    }

    $sorted = $items | Sort-Object Y, X
    $rows = @()
    foreach ($item in $sorted) {
        if ($rows.Count -gt 0) {
            $lastRow = $rows[$rows.Count - 1]
            $tol = [Math]::Max(10.0, $lastRow.H * 0.65)
            if ([Math]::Abs($item.Y - $lastRow.Y) -le $tol) {
                $lastRow.Items += $item
                continue
            }
        }
        $rows += [PSCustomObject]@{ Y = $item.Y; H = $item.H; Items = @($item) }
    }

    # Detect whether this page contains genuine multi-column regions so right-only overflow lines preserve their column boundary
    $rightColHits = 0
    foreach ($row in $rows) {
        $rowItems = $row.Items | Sort-Object X
        $prevMaxX = $null
        foreach ($cell in $rowItems) {
            if ($prevMaxX -ne $null) {
                $gap = $cell.X - $prevMaxX
                if ($gap -gt [Math]::Max(55.0, $row.H * 3.2) -and $cell.X -ge ($pageWidth * 0.44)) {
                    $rightColHits++
                    break
                }
            }
            $prevMaxX = $cell.MaxX
        }
    }
        $hasRightCol = $rightColHits -ge 2

        [Console]::WriteLine("<<<ITASK_PAGE:$pageNum>>>")
        foreach ($row in $rows) {
            $rowItems = $row.Items | Sort-Object X
            $sb = [System.Text.StringBuilder]::new()
            $prevMaxX = $null
            foreach ($cell in $rowItems) {
                if ($prevMaxX -ne $null) {
                    $gap = $cell.X - $prevMaxX
                    $isNarrowColToken = $cell.Text -match '^(?:\d{1,2}[.,)]|\d{1,3}%?)$' -and $cell.X -ge ($pageWidth * 0.44)
                    if ($gap -gt [Math]::Max(40.0, $row.H * 1.75) -or ($isNarrowColToken -and $gap -gt [Math]::Max(28.0, $row.H * 1.5))) {
                        [void]$sb.Append("  |  ")
                    } else {
                        [void]$sb.Append(" ")
                    }
                }
                [void]$sb.Append($cell.Text)
                $prevMaxX = $cell.MaxX
            }
        $lineText = $sb.ToString().Trim()
        if ($lineText.Length -gt 0) {
            if ($hasRightCol -and $rowItems[0].X -ge ($pageWidth * 0.45)) {
                $lineText = "|  " + $lineText
            }
            [Console]::WriteLine($lineText)
        }
    }
    $bitmap.Dispose()
}

if ($Mode -eq 'pdf') {
    $resolved = (Resolve-Path -LiteralPath $TargetPath).Path
    $sf = AwaitOp ([Windows.Storage.StorageFile]::GetFileFromPathAsync($resolved)) ([Windows.Storage.StorageFile])
    $pdfDoc = AwaitOp ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($sf)) ([Windows.Data.Pdf.PdfDocument])
    $total = [int]$pdfDoc.PageCount
    $limit = [Math]::Min($total, $MaxPages)
    [Console]::WriteLine("<<<ITASK_TOTAL_PAGES:$total>>>")

    for ($i = 0; $i -lt $limit; $i++) {
        $page = $pdfDoc.GetPage([uint32]$i)
        $stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
        $opts = [Windows.Data.Pdf.PdfPageRenderOptions]::new()
        $targetWidth = [int][Math]::Min(2400, [Math]::Max(1600, [Math]::Round($page.Size.Width * 2.5)))
        $opts.DestinationWidth = [uint32]$targetWidth
        AwaitAction ($page.RenderToStreamAsync($stream, $opts))
        $stream.Seek(0)
        Emit-OcrRows $stream ($i + 1)
        $stream.Dispose()
        $page.Dispose()
    }
} elseif ($Mode -eq 'image') {
    [Console]::WriteLine("<<<ITASK_TOTAL_PAGES:1>>>")
    $resolved = (Resolve-Path -LiteralPath $TargetPath).Path
    $sf = AwaitOp ([Windows.Storage.StorageFile]::GetFileFromPathAsync($resolved)) ([Windows.Storage.StorageFile])
    $stream = AwaitOp ($sf.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    Emit-OcrRows $stream 1
    $stream.Dispose()
} elseif ($Mode -eq 'folder') {
    $files = Get-ChildItem -Path $TargetPath -Filter 'page-*.png' | Sort-Object { [int]($_.BaseName -replace '\D','') }
    $total = $files.Count
    [Console]::WriteLine("<<<ITASK_TOTAL_PAGES:$total>>>")
    $pIdx = 1
    foreach ($f in $files) {
        $sf = AwaitOp ([Windows.Storage.StorageFile]::GetFileFromPathAsync($f.FullName)) ([Windows.Storage.StorageFile])
        $stream = AwaitOp ($sf.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
        Emit-OcrRows $stream $pIdx
        $stream.Dispose()
        $pIdx++
    }
}
PS1;

            $scriptPath = $tempDir . DIRECTORY_SEPARATOR . 'winrt_ocr.ps1';
            file_put_contents($scriptPath, $psScript);

            $systemRoot = getenv('SystemRoot') ?: 'C:\\Windows';
            $psExe = $systemRoot . '\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
            if (! file_exists($psExe)) {
                $psExe = 'powershell';
            }

            $ocrProcess = new Process(
                [
                    $psExe,
                    '-NoProfile',
                    '-ExecutionPolicy',
                    'Bypass',
                    '-File',
                    $scriptPath,
                    '-TargetPath',
                    $targetPath,
                    '-Mode',
                    $psMode,
                    '-MaxPages',
                    (string) self::MAX_OCR_PAGES,
                ],
                null,
                [
                    'SystemRoot' => $systemRoot,
                    'TEMP' => sys_get_temp_dir(),
                    'TMP' => sys_get_temp_dir(),
                    'PATH' => getenv('PATH') ?: ($systemRoot . '\\System32'),
                ]
            );
            $ocrProcess->setTimeout(120);
            $ocrProcess->run();

            if (! $ocrProcess->isSuccessful()) {
                Log::warning('Windows WinRT OCR failed during Smart S.O. import', [
                    'exit_code' => $ocrProcess->getExitCode(),
                    'error' => $ocrProcess->getErrorOutput(),
                ]);

                return [
                    'pages' => [],
                    'method' => 'windows_winrt_ocr',
                    'method_label' => 'Windows WinRT OCR',
                    'warnings' => ['Windows OCR process failed: ' . trim($ocrProcess->getErrorOutput())],
                ];
            }

            $stdout = $this->normalizeUtf8($ocrProcess->getOutput());
            if (preg_match('/<<<ITASK_TOTAL_PAGES:(\d+)>>>/', $stdout, $totMatch)) {
                $totalPages = (int) $totMatch[1];
                if ($totalPages > self::MAX_OCR_PAGES) {
                    $warnings[] = 'Processed first ' . self::MAX_OCR_PAGES . " of {$totalPages} pages for OCR speed.";
                }
            }

            $pages = [];
            if (preg_match_all('/<<<ITASK_PAGE:(\d+)>>>\n(.*?)(?=<<<ITASK_PAGE:\d+>>>|$)/s', $stdout, $pageMatches, PREG_SET_ORDER)) {
                foreach ($pageMatches as $pm) {
                    $pNum = (int) $pm[1];
                    $pBody = trim($pm[2]);
                    if ($pBody !== '') {
                        $pages[$pNum] = $pBody;
                    }
                }
            }

            return [
                'pages' => $pages,
                'method' => $usedPopplerImages ? 'poppler_winrt_ocr' : 'windows_winrt_ocr',
                'method_label' => $usedPopplerImages ? 'PDF Image Render + Windows OCR' : 'Native Windows PDF/Image OCR',
                'warnings' => $warnings,
            ];
        } catch (\Throwable $e) {
            Log::warning('SpecialOrderParserService WinRT OCR failed: ' . $e->getMessage());

            return [
                'pages' => [],
                'method' => 'windows_winrt_ocr',
                'method_label' => 'Windows WinRT OCR',
                'warnings' => [$e->getMessage()],
            ];
        } finally {
            foreach (glob($tempDir . DIRECTORY_SEPARATOR . '*') ?: [] as $tmpFile) {
                @unlink($tmpFile);
            }
            @rmdir($tempDir);
        }
    }

    /**
     * Parse structured Special Order information with per-line page/snippet traceability.
     */
    public function parseText(string $text, ?string $originalFilename = null, array $extractionContext = []): array
    {
        $pages = $extractionContext['pages'] ?? $this->splitTextIntoPages($text);
        $method = $extractionContext['method'] ?? 'raw_text';
        $methodLabel = $extractionContext['method_label'] ?? 'Document Text';
        $warnings = $extractionContext['warnings'] ?? [];

        $indexedLines = $this->buildIndexedLines($pages);
        $cleanLines = array_values(array_filter($indexedLines, fn (array $l) => ! $l['is_noise'] && $l['text'] !== ''));
        $cleanedText = implode("\n", array_column($cleanLines, 'text'));

        // Separate committee composition lines from duties/deliverables section so function tables never leak into committees
        [$bodyLines, $deliverableLines] = $this->splitBodyAndDeliverables($cleanLines);

        // 1. S.O. / Memo Number
        [$soNumber, $soTrace] = $this->extractSoNumber($bodyLines, $cleanedText, $indexedLines, (string) ($extractionContext['embedded_text_hint'] ?? ''));

        // 2. Event Title / Subject
        [$eventTitle, $titleTrace] = $this->extractEventTitle($bodyLines, $cleanedText, $originalFilename);

        // 3. Submission Deadline / Target Date
        [$deadline, $deadlineTrace] = $this->extractDeadline($cleanLines, $cleanedText);

        // 4. Overall Chair & Event Co-Chairs (with exact role-label tracking & provenance)
        [$overallChair, $overallChairTrace, $overallChairSourceLabel] = $this->extractOverallChair($bodyLines);
        $eventCoChairs = $this->extractEventCoChairs($bodyLines);

        // 5. Deliverables & Committees (with per-section/per-committee deliverable attribution)
        $deliverableBundle = $this->parseDeliverableBundles(! empty($deliverableLines) ? $deliverableLines : $cleanLines);
        $deliverables = $deliverableBundle['all'];
        $committees = $this->parseCommitteesFromLines($bodyLines, $soNumber, $deliverables, $overallChair, $overallChairTrace, $eventTitle);
        $committees = $this->assignDeliverablesToCommittees($committees, $deliverableBundle['sections'], $deliverables);

        // Prose Designation fallback (Individual / Officer-In-Charge designations) when no committee/team table matched
        if (empty($committees)) {
            $proseDesignations = $this->parseProseDesignations($bodyLines, $soNumber, $eventTitle, $deliverables);
            if ($proseDesignations !== null) {
                $committees = $proseDesignations['committees'];
                if ($overallChair === '' && ! empty($proseDesignations['overall_chair']['name'])) {
                    $overallChair = $proseDesignations['overall_chair']['name'];
                    $overallChairTrace = $proseDesignations['overall_chair']['source_trace'];
                    $overallChairSourceLabel = $proseDesignations['overall_chair']['source_role_label'];
                }
            }
        }

        $parserMode = 'heuristic';
        $detectedFormat = $this->detectLayoutFormat($bodyLines);

        // 6. Hybrid AI refinement only when heuristics failed, collapsed to General Committee, or produced clearly broken rows
        $totalPeople = count($committees) > 0
            ? array_sum(array_map(fn ($c) => ($c['chairperson']['name'] !== '' ? 1 : 0) + count($c['co_chairs']) + count($c['members']), $committees))
            : 0;
        $emptyOrGenericCommittees = count(array_filter(
            $committees,
            fn ($c) => ($c['chairperson']['name'] === '' && empty($c['co_chairs']) && empty($c['members']))
                || preg_match('/^Committee\s+\d+$/i', (string) ($c['name'] ?? ''))
        ));

        $needsAiRefinement = count($committees) === 0
            || $totalPeople === 0
            || (count($committees) === 1 && ($committees[0]['name'] ?? '') === 'General Committee' && $totalPeople >= 2)
            || (count($committees) > 0 && ($emptyOrGenericCommittees / count($committees)) > 0.35);

        $compactBodyText = implode("\n", array_column($bodyLines, 'text'));
        if ($needsAiRefinement && strlen($compactBodyText) >= 80) {
            $aiResult = $this->tryOllamaStructuredExtraction($compactBodyText, $indexedLines, $deliverables, $overallChair, $eventCoChairs);
            if ($aiResult !== null) {
                $parserMode = 'hybrid_ollama';
                $detectedFormat = 'hybrid_ai';
                if (str_contains($soNumber, 'Draft')
                    && ! empty($aiResult['so_number'])
                    && preg_match('/\d/', $aiResult['so_number'])
                    && ! preg_match('/[§ßÆ«»\$]/u', $aiResult['so_number'])) {
                    $aiSo = preg_match('/^(?:S\.O\.|Special\s*Order)/i', $aiResult['so_number'])
                        ? $aiResult['so_number']
                        : ('S.O. No. ' . $this->normalizeOrderNumber($aiResult['so_number']));
                    $soNumber = $aiSo;
                }
                if (empty($eventTitle) && ! empty($aiResult['event_title'])) {
                    $eventTitle = $aiResult['event_title'];
                }
                if (! empty($aiResult['submission_deadline']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $aiResult['submission_deadline']) && $deadlineTrace === null) {
                    $deadline = $aiResult['submission_deadline'];
                }
                if ($overallChair === '' && ! empty($aiResult['overall_chair'])) {
                    $overallChair = $aiResult['overall_chair']['name'];
                    $overallChairTrace = $aiResult['overall_chair']['source_trace'];
                    $overallChairSourceLabel = $aiResult['overall_chair']['source_role_label'] ?? $overallChairSourceLabel;
                }
                if (empty($eventCoChairs) && ! empty($aiResult['event_co_chairs'])) {
                    $eventCoChairs = $aiResult['event_co_chairs'];
                }
                if (! empty($aiResult['deliverables'])) {
                    $deliverables = $aiResult['deliverables'];
                }
                if (! empty($aiResult['committees'])) {
                    $committees = $this->assignDeliverablesToCommittees($aiResult['committees'], $deliverableBundle['sections'], $deliverables);
                }
            }
        }

        // 7. Narrative / Unstructured fallback: parse prose role sentences or named personnel
        if (empty($committees)) {
            $detectedPeople = $this->extractUnstructuredPersonnel($cleanLines);
            $chairEntry = $this->buildRoleEntry(
                $overallChair,
                $overallChairTrace,
                $overallChairSourceLabel ?: 'Overall Chair',
                'overall_chair'
            );
            if ($chairEntry['name'] === '' && ! empty($detectedPeople)) {
                $first = array_shift($detectedPeople);
                $chairEntry = $this->buildRoleEntry(
                    $first['name'],
                    $first['source_trace'] ?? null,
                    $first['source_role_label'] ?? 'Inferred Lead',
                    'committee_chair'
                );
                $overallChair = $chairEntry['name'];
                $overallChairTrace = $chairEntry['source_trace'];
                $overallChairSourceLabel = $chairEntry['source_role_label'];
            }

            $committees = [[
                'name' => 'General Committee',
                'description' => "Committee formed under {$soNumber}",
                'source_trace' => $titleTrace ?? $soTrace,
                'chairperson' => $chairEntry,
                'co_chairs' => [],
                'members' => array_map(fn (array $p) => $this->buildRoleEntry(
                    $p['name'],
                    $p['source_trace'] ?? null,
                    $p['source_role_label'] ?? 'Listed Personnel',
                    'committee_member'
                ), $detectedPeople),
                'suggested_deliverables' => $deliverables,
            ]];
            $parserMode = 'fallback_general';
            $warnings[] = 'No explicit sub-committee headers matched; extracted personnel were grouped into General Committee for review.';
        }

        if ($overallChair === '' && ! empty($committees[0]['chairperson']['name'])) {
            $overallChair = $committees[0]['chairperson']['name'];
            $overallChairTrace = $committees[0]['chairperson']['source_trace'] ?? null;
            $overallChairSourceLabel = $committees[0]['chairperson']['source_role_label'] ?? 'Primary Committee Head';
            $warnings[] = 'Overall Chair header was not explicit; promoted the primary committee head for review.';
        }

        $overallChairEntry = $this->buildRoleEntry(
            $overallChair,
            $overallChairTrace,
            $overallChairSourceLabel ?: 'Overall Chair',
            'overall_chair'
        );

        foreach ($committees as &$committeeRef) {
            $isMultiArea = ! empty($committeeRef['_is_multi_program_area']);
            unset($committeeRef['_is_multi_program_area'], $committeeRef['_is_project_team']);
            if ($isMultiArea && empty($committeeRef['members'])) {
                $warnings[] = "Area '{$committeeRef['name']}' had no extracted members; please verify or assign members manually.";
            }
        }
        unset($committeeRef);

        $meta = $this->buildExtractionMeta($pages, $method, $methodLabel, $parserMode, $warnings);
        $meta['detected_format'] = $detectedFormat;

        return [
            'so_number' => $soNumber,
            'event_title' => $eventTitle,
            'submission_deadline' => $deadline,
            'overall_chair' => $overallChairEntry,
            'event_co_chairs' => $eventCoChairs,
            'committees' => $committees,
            'suggested_deliverables' => $deliverables,
            'field_traces' => [
                'so_number' => $soTrace,
                'event_title' => $titleTrace,
                'submission_deadline' => $deadlineTrace,
            ],
            'extraction_meta' => $meta,
        ];
    }

    /**
     * Build page- and line-indexed lines while tagging letterhead/footer/continuation boilerplate
     * and preserving right-column placement metadata from WinRT OCR.
     *
     * @param  array<int, string>  $pages
     * @return array<int, array{page: int, line: int, text: string, is_noise: bool, right_col: bool}>
     */
    protected function buildIndexedLines(array $pages): array
    {
        $noisePatterns = [
            '/Repub[liI]ic\s+of\s+the\s+(?:Philippines|Phillpptnes|Phil[il]ppines|Ph[il1]+p+i?nes)/iu',
            '/^[A-Z\'\s]{0,16}(?:V\s*\'\s*V?\s*)?(?:CARAGA|L\s*ARAGA|ARAC\s*A|Ganzcx)\s+(?:S(?:TATE)?\s+U[A-Za-z>]*|STATE\s+UNIVERSITY|UNIVERSE|U\s*lvERSlT|uN>ERSiTY)/iu',
            '/(?:Ampayon|›ayon|Am[pn]ayon)[.,]?\s*Butuan\s+City/iu',
            '/(?:Com)?petence\s*.*(?:Service|Serv[ilt\.]?ce|Setvtce|&rvxr).*?(?:Uprightness|Uptightness|Upnghtness)?/iu',
            '/^(?:Service\s+)?(?:Uprightness|Uptightness|Upnghtness)$/iu',
            '#^(?!.*\b(?:SUBJECT|RE:|DESIGNAT|CONSTITUT|HEREBY|OFFICER|APPOINTED)\b)(?:.{0,10}\|\s*)?[\x{2022}\*\-\|\s]{0,6}OFFICE\s+OF\s+THE\s*[^\r\n|]*(?:PR[EI]SID[EI][A-Z.\\/\x27\-]{0,6}|PRES[Il1]DE)(?:\s*\|.*)?$#iu',
            '/^(?:[•\*]?(?:BA|DA|•A)[GC]?ON[GC]\s*P?.*|P[ILt]U["\']?NAS)$/iu',
            '/^.{0,20}\bS\s*O\s*C\s*O\s*T\s*E\s*C\b.*$/iu',
            '/^[•\*\.]?(?:ISO|tso|tsa|•so|•tsa)\s*(?:9001|•oot|toot)?$/iu',
            '#^(?:tso|tsa|•tsa|•tso|csa|\(O|CAA|v/AB|y\x27AB|P?AB)$#iu',
            '/^\s*CARAGA\s*$/iu',
            '/^\s*STATE UNIVERSITY\s*$/iu',
            '/^\s*PHILIPPINES\s*$/iu',
            '/^\s*Page\s+\d+\s+of\s+\d+\s*$/iu',
            '/^\s*Caraga State University\b.*Page\s+\d+\s+of\s+\d+\s*$/iu',
            '/^Contact\s+No\.?[:\.\s•]*09\d+/iu',
            '/^Email\s+address\s*[:\-]/iu',
            '/^URL\s*[:\-]\s*www\./iu',
            '/^[IJ]?niversity\s+(?:Pres|resi)\w*/iu',
            // Garbage symbol-prefixed OCR seal lines (e.g. "•---$$xß'...", "----SE—Ä'...") unless they contain an actual role/title
            '/^[•\-\*\$ß§~_=]{2,}[^A-Za-z]*(?:[A-Za-zßÄÆ«»]{1,4}[^\w\s]*){0,3}$/u',
            '/^[\x{2022}\-\*\$ß§=~]{3,}\s*\S{0,25}$/u',
        ];

        $indexed = [];
        foreach ($pages as $pageNum => $pageText) {
            $lines = preg_split('/\r?\n/', (string) $pageText) ?: [];
            $totalPageLines = count($lines);
            $continuationSkip = 0;

            foreach ($lines as $idx => $rawLine) {
                $trimmedRaw = trim($rawLine);
                $rightCol = (bool) preg_match('/^\|\s+/', $trimmedRaw);
                $withoutLeadPipe = $rightCol ? trim((string) preg_replace('/^\|\s+/', '', $trimmedRaw)) : $trimmedRaw;
                $normalized = $this->normalizeOcrLineText($withoutLeadPipe);

                // Clean trailing letterhead/seal pipe fragments (e.g., "BACONG PIUPJNAS | tso") before noise checks
                $stripSealPipe = trim((string) preg_replace('/\s*\|\s*(?:tso|iso|csa|\(O|SOCOTEC|BAGONG.*|BACON[CG].*|DACON[CG].*|P[ILt]U["\']?NAS|•so.*|\d{1,2})\s*$/iu', '', $normalized));

                $isNoise = $normalized === '';

                // Multi-line page continuation header ("Continuation of (the) Special Order No. ... SUBJ: ...")
                if (! $isNoise && preg_match('/^Continuation\s+of\s+(?:the\s+)?(?:Special\s+Order|S\.?\s*O\.?|Office\s+Order|Memorandum\s+Order)\b/iu', $normalized)) {
                    $isNoise = true;
                    $continuationSkip = 4;
                } elseif ($continuationSkip > 0) {
                    if ($normalized === '' || $this->looksLikePersonName($normalized)
                        || preg_match(self::CHAIR_ROLE_REGEX, $normalized)
                        || preg_match(self::CO_CHAIR_ROLE_REGEX, $normalized)
                        || preg_match(self::MEMBER_ROLE_REGEX, $normalized)
                        || preg_match('/^(?:As\s+|The\s+said\s+|INDICATORS\b|COMMITTEE\s+DELIVERABLES|DESIGNATION\s+DELIVERABLES)/i', $normalized)) {
                        $continuationSkip = 0;
                    } else {
                        $isNoise = true;
                        $continuationSkip--;
                        if (str_ends_with($normalized, '"') || preg_match('/\b(?:University|Summit\s+\d{4})\s*"?$/i', $normalized)) {
                            $continuationSkip = 0;
                        }
                    }
                }

                // Standalone page footer number near bottom of page / next to Contact/Email/URL
                if (! $isNoise && preg_match('/^\d{1,2}$/', $stripSealPipe)) {
                    $nearFooter = $idx >= max(0, $totalPageLines - 5)
                        || (isset($lines[$idx - 1]) && preg_match('/Contact\s+No|Email\s+address|URL:/i', $lines[$idx - 1]))
                        || (isset($lines[$idx + 1]) && preg_match('/Email\s+address|URL:/i', $lines[$idx + 1]));
                    if ($nearFooter) {
                        $isNoise = true;
                    }
                }

                if (! $isNoise) {
                    foreach ($noisePatterns as $pattern) {
                        if (preg_match($pattern, $normalized) || ($stripSealPipe !== '' && preg_match($pattern, $stripSealPipe))) {
                            $isNoise = true;
                            break;
                        }
                    }
                }

                // Strip trailing seal/logo pipe artifact cleanly on surviving content lines (e.g. "Email | 1" was noise anyway)
                $finalText = $normalized;
                if (! $isNoise && str_contains($finalText, '|')) {
                    $cleanedPipeCols = array_values(array_filter(
                        array_map('trim', explode('|', $finalText)),
                        fn (string $col) => $col !== '' && ! preg_match('/^(?:tso(?:\s*9001)?|csa|\(O|SOCOTEC|P[ILt]U["\']?NAS|(?:BA|DA)[GC]ON[GC]\s+P.*)$/iu', $col)
                    ));
                    $finalText = implode('  |  ', $cleanedPipeCols);
                }

                $indexed[] = [
                    'page' => (int) $pageNum,
                    'line' => $idx + 1,
                    'text' => $finalText,
                    'is_noise' => $isNoise,
                    'right_col' => $rightCol,
                ];
            }
        }

        return $indexed;
    }

    /**
     * Normalize common WinRT OCR table-border clips and numeric percentage artifacts.
     */
    protected function normalizeOcrLineText(string $text): string
    {
        $clean = $this->normalizeUtf8(trim($text));
        if ($clean === '') {
            return '';
        }

        // Common OCR word/title/role repairs before regex classification
        $clean = preg_replace('/\bCONSNTUTION\b/i', 'CONSTITUTION', $clean) ?? $clean;
        $clean = preg_replace('/\bDocurnent\b/i', 'Document', $clean) ?? $clean;
        $clean = preg_replace('/\bGraduale\b/i', 'Graduate', $clean) ?? $clean;
        $clean = preg_replace('/\bformattin\b/i', 'formatting', $clean) ?? $clean;
        $clean = preg_replace('/\bIntems\b/i', 'Interns', $clean) ?? $clean;
        $clean = preg_replace('/\bln\s+(?=preparation\b)/', 'In ', $clean) ?? $clean;
        $clean = preg_replace('/\bl(TE|SO|nformation|nnovation|nternational|nterns)\b/', 'I$1', $clean) ?? $clean;
        $clean = preg_replace('/\b([A-Za-z]{2,}\.?)\s+l\.\s+(?=[A-Z][a-z])/u', '$1 I. ', $clean) ?? $clean;
        $clean = preg_replace('/\bAssi\.\s+(?=Prof\b)/i', 'Asst. ', $clean) ?? $clean;
        $clean = preg_replace('/(^|\|\s*|:\s*)\btr\.\s+(?=[A-Z][a-z])/u', '$1Dr. ', $clean) ?? $clean;
        $clean = preg_replace('/^[\x{2022}\*\-\.]+\s*(Subject|RE)\s*(?=(?:[:\-]|\s*\|))/iu', 'SUBJECT', $clean) ?? $clean;
        $clean = preg_replace('/\b(?:eeqaneted|deslgnated|desiqnated|de5ignated)\s+(?:as|es|os)\b/i', 'designated as', $clean) ?? $clean;
        $clean = preg_replace('/\bsh[a-z]{2,4}\s+(?:d\s*schaege|d[ßb]ch[ao]rge|disch[a-z]+)\b/iu', 'shall discharge', $clean) ?? $clean;
        $clean = preg_replace('/\b([A-Z0-9\s]{0,30})\bDELIVERA[38B]LES\b/', '$1DELIVERABLES', $clean) ?? $clean;
        $clean = preg_replace('/\bDESIGNATION\s+DELIVERA[38B]LES\b/i', 'DESIGNATION DELIVERABLES', $clean) ?? $clean;
        $clean = preg_replace_callback('/\bOfficer[\-\s]+(?:ln|l\s*n|in)[\-\s]+Charge\b/i', function (array $m) {
            return str_starts_with($m[0], 'OFFICER') ? 'OFFICER-IN-CHARGE' : 'Officer-In-Charge';
        }, $clean) ?? $clean;
        $clean = preg_replace('/\bAlternate\s+orc\b/i', 'Alternate OIC', $clean) ?? $clean;
        $clean = preg_replace_callback('/\b(No\.?\s*)(\d(?:\.\d){1,4})-?(?=\s*,\s*(?:s\.?|Series))/i', function (array $m) {
            return $m[1] . str_replace('.', '', $m[2]);
        }, $clean) ?? $clean;

        // OCR-tolerant role labels when used as heading/cell labels
        $clean = preg_replace('/(^|\|\s*|\s)(?:Chairper[cs]on|Chairpeson|Chaarperson)(?=\s*[:\-|])/iu', '$1Chairperson', $clean) ?? $clean;
        $clean = preg_replace('/(^|\|\s*|\s)(?:Co[\-.]?(?:Chairc|Chalc|cHAtRs|4hairs?))(?=\s*[:\-|])/iu', '$1Co-Chairs', $clean) ?? $clean;
        $clean = preg_replace('/(^|\|\s*|\s)(?:[til][lt]?[ei]mber[cs]?|Memberc|embes)(?=\s*[:\-|])/iu', '$1Members', $clean) ?? $clean;

        // Clipped leading 'C' in "Chairperson:" near bordered table columns
        $clean = preg_replace('/(^|\|\s*|\s)hairperson(?=\s*[:\-|])/i', '$1Chairperson', $clean) ?? $clean;
        // Common OCR percentage reads ("1000/0", "1 000/0", "100o/o", "IOOYo", "1000k")
        $clean = preg_replace('/\b1\s+0{2,3}\/0\b/', '100%', $clean) ?? $clean;
        $clean = preg_replace('/\b([I1l])[O0]{2}\s*(?:Yo|0[kx]|o\/o|0\/0)\b/i', '100%', $clean) ?? $clean;
        $clean = preg_replace('/\b(\d{1,3})\s*o\s*\/\s*o\b/i', '$1%', $clean) ?? $clean;
        $clean = preg_replace('/\b(\d{2,3})0\/0\b/', '$1%', $clean) ?? $clean;

        return trim($clean);
    }

    protected function makeTrace(?array $lineObj, ?string $snippet = null): ?array
    {
        if ($lineObj === null) {
            return null;
        }

        return [
            'page' => $lineObj['page'],
            'line' => $lineObj['line'],
            'snippet' => mb_substr($snippet ?? $lineObj['text'], 0, 180),
        ];
    }

    protected function buildExtractionMeta(array $pages, string $method, string $methodLabel, string $parserMode, array $warnings): array
    {
        $formattedPages = [];
        foreach ($pages as $pageNum => $pageText) {
            $linesOut = [];
            foreach (preg_split('/\r?\n/', (string) $pageText) ?: [] as $idx => $rawLine) {
                $trimmed = trim($rawLine);
                if ($trimmed !== '') {
                    $linesOut[] = [
                        'line' => $idx + 1,
                        'text' => $trimmed,
                    ];
                }
            }
            $formattedPages[] = [
                'page' => (int) $pageNum,
                'line_count' => count($linesOut),
                'lines' => $linesOut,
            ];
        }

        return [
            'method' => $method,
            'method_label' => $methodLabel,
            'parser_mode' => $parserMode,
            'page_count' => count($formattedPages),
            'warnings' => array_values(array_unique(array_filter($warnings))),
            'pages' => $formattedPages,
        ];
    }

    /**
     * Translate varied university/agency Special Order role titles into ITASK canonical system roles.
     *
     * @return array{source_role_label: string, system_role: string, role_slot: string, translation_reason: string}
     */
    public function translateRoleLabel(string $rawLabel, string $fallbackScope = 'committee_member'): array
    {
        $clean = trim(preg_replace('/\s+/', ' ', strip_tags($rawLabel)) ?? $rawLabel, " \t\n\r\0\x0B:-");
        $norm = strtolower($clean);
        $classificationNorm = trim((string) (preg_replace('/\s*\(also\s+Area\s+Member\)\s*$/i', '', $norm) ?? $norm));

        $scopeToSystemRole = [
            'overall_chair' => 'Event Chairperson',
            'event_co_chair' => 'Event Co-Chair',
            'committee_chair' => 'Committee Chairperson',
            'committee_co_chair' => 'Committee Co-Chair',
            'committee_member' => 'Committee Member',
        ];

        if ($classificationNorm === '') {
            $sys = $scopeToSystemRole[$fallbackScope] ?? 'Committee Member';
            return [
                'source_role_label' => $sys,
                'system_role' => $sys,
                'role_slot' => $fallbackScope,
                'translation_reason' => 'Assigned by document position',
            ];
        }

        if (preg_match('/^project\s+leader$/i', $classificationNorm)) {
            if ($fallbackScope === 'event_co_chair') {
                return [
                    'source_role_label' => $clean,
                    'system_role' => 'Event Co-Chair',
                    'role_slot' => 'event_co_chair',
                    'translation_reason' => "Mapped \"{$clean}\" to Event Co-Chair",
                ];
            }
            if ($fallbackScope === 'committee_chair') {
                return [
                    'source_role_label' => $clean,
                    'system_role' => 'Committee Chairperson',
                    'role_slot' => 'committee_chair',
                    'translation_reason' => "Translated \"{$clean}\" to Committee Chairperson",
                ];
            }
        }

        if ($fallbackScope === 'committee_co_chair'
            && preg_match('/^project\s+staffs?(?:\s*(?:level\s*\d+|l\d+))?$/i', $classificationNorm)) {
            return [
                'source_role_label' => $clean,
                'system_role' => 'Committee Co-Chair',
                'role_slot' => 'committee_co_chair',
                'translation_reason' => "Mapped \"{$clean}\" to Committee Co-Chair",
            ];
        }

        if (preg_match('/\b(?:over-?all|general|task\s*force\s*chair|project\s*leader|project\s*director|event\s*director|steering\s*(?:committee\s*)?chair|head\s+of\s+task\s+force|advisory\s*chair|chief\s*coordinator)\b/i', $classificationNorm)
            && ! preg_match('/\b(?:co-?chair|vice|assistant|deputy)\b/i', $classificationNorm)) {
            return [
                'source_role_label' => $clean,
                'system_role' => 'Event Chairperson',
                'role_slot' => 'overall_chair',
                'translation_reason' => strcasecmp($clean, 'Event Chairperson') === 0 || strcasecmp($clean, 'Overall Chair') === 0
                    ? 'Direct executive chair match'
                    : "Mapped \"{$clean}\" to Event Chairperson",
            ];
        }

        if (preg_match('/\b(?:event\s+co-?chair|overall\s+co-?chair|general\s+co-?chair|executive\s+co-?chair|overall\s+vice|deputy\s+director|co-?project\s+leader|assistant\s+overall)\b/i', $classificationNorm)) {
            return [
                'source_role_label' => $clean,
                'system_role' => 'Event Co-Chair',
                'role_slot' => 'event_co_chair',
                'translation_reason' => strcasecmp($clean, 'Event Co-Chair') === 0
                    ? 'Direct executive co-chair match'
                    : "Mapped \"{$clean}\" to Event Co-Chair",
            ];
        }

        if (preg_match('/\b(?:co-?chair(?:person)?s?|vice[\s\-]?chair(?:person)?s?|assistant\s+(?:chair|head|coordinator)|asst\.?\s+(?:chair|head|coordinator)|co-?head|co-?lead|deputy\s+(?:head|lead|chair)|sub-?chair|alternate\s+chair)\b/i', $classificationNorm)) {
            return [
                'source_role_label' => $clean,
                'system_role' => 'Committee Co-Chair',
                'role_slot' => 'committee_co_chair',
                'translation_reason' => preg_match('/^co-?chair/i', $classificationNorm)
                    ? 'Direct co-chair match'
                    : "Mapped \"{$clean}\" to Committee Co-Chair",
            ];
        }

        if (preg_match('/\b(?:chair(?:person|man|woman)?|committee\s+head|sub-?committee\s+head|team\s+lead(?:er)?|working\s+group\s+(?:head|lead)|twg\s+(?:chair|head|lead)|cluster\s+(?:chair|head|lead)|unit\s+(?:head|lead)|focal\s+person|point\s+person|in-?charge|lead\s+facilitator|chief\s+secretariat|secretariat\s+head|coordinator|head|lead)\b/i', $classificationNorm)
            && ! preg_match('/\bmember\b/i', $classificationNorm)) {
            return [
                'source_role_label' => $clean,
                'system_role' => 'Committee Chairperson',
                'role_slot' => 'committee_chair',
                'translation_reason' => preg_match('/^(?:committee\s+)?chair(?:person)?$/i', $classificationNorm)
                    ? 'Direct committee chair match'
                    : "Translated \"{$clean}\" to Committee Chairperson",
            ];
        }

        if (preg_match('/\b(?:member|twg\s+member|secretariat|support\s+staff|technical\s+(?:staff|support|personnel)|personnel|staff|representative|participant|documentor|documenter|encoder|rapporteur|facilitator|moderator|resource\s+person|logistics\s+aide|liaison|usher|consultant|adviser)\b/i', $classificationNorm)) {
            return [
                'source_role_label' => $clean,
                'system_role' => 'Committee Member',
                'role_slot' => 'committee_member',
                'translation_reason' => preg_match('/^(?:committee\s+)?members?$/i', $classificationNorm)
                    ? 'Direct member match'
                    : "Translated \"{$clean}\" to Committee Member",
            ];
        }

        $fallbackRole = $scopeToSystemRole[$fallbackScope] ?? 'Committee Member';

        return [
            'source_role_label' => $clean,
            'system_role' => $fallbackRole,
            'role_slot' => $fallbackScope,
            'translation_reason' => strcasecmp($clean, $fallbackRole) === 0
                ? 'Direct role match'
                : "Context-mapped \"{$clean}\" to {$fallbackRole}",
        ];
    }

    /**
     * Build a structured personnel entry annotated with source role label and ITASK system role.
     *
     * @return array{name: string, source_trace: array|null, source_role_label: string, system_role: string, translation_reason: string}
     */
    protected function buildRoleEntry(string $name, ?array $trace, string $rawRoleLabel, string $fallbackScope): array
    {
        $translated = $this->translateRoleLabel($rawRoleLabel, $fallbackScope);

        return [
            'name' => $name,
            'source_trace' => $trace,
            'source_role_label' => $translated['source_role_label'],
            'system_role' => $translated['system_role'],
            'translation_reason' => $translated['translation_reason'],
        ];
    }

    protected function hasMultiProgramAreaHeaders(array $cleanLines): bool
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
            if ($hasTeamMembers && $hasAreaMembers) {
                return true;
            }
        }

        return false;
    }

    protected function detectLayoutFormat(array $cleanLines): string
    {
        if ($this->hasMultiProgramAreaHeaders($cleanLines)) {
            return 'multi_program_areas';
        }

        if ($this->extractProjectTeamStructure($cleanLines) !== null) {
            return 'project_team_constitution';
        }

        $pipeLines = 0;
        $rolePrefixLines = 0;
        $narrativeLines = 0;

        foreach ($cleanLines as $lineObj) {
            $t = $lineObj['text'];
            if (str_contains($t, '|')) {
                $pipeLines++;
            }
            if (preg_match(self::CHAIR_ROLE_REGEX, $t) || preg_match(self::CO_CHAIR_ROLE_REGEX, $t) || preg_match(self::MEMBER_ROLE_REGEX, $t)) {
                $rolePrefixLines++;
            }
            if (preg_match('/\b(?:is|are)\s+hereby\s+(?:designated|constituted|appointed|assigned)\b/i', $t)) {
                $narrativeLines++;
            }
        }

        if ($pipeLines >= 3) {
            return 'tabular_columns';
        }
        if ($narrativeLines >= 1 && $rolePrefixLines === 0) {
            return 'narrative_prose';
        }

        return 'structured_sections';
    }

    /**
     * Partition clean lines into committee composition vs duties/deliverables section.
     *
     * @return array{0: array<int, array>, 1: array<int, array>}
     */
    protected function splitBodyAndDeliverables(array $cleanLines): array
    {
        $splitIdx = null;
        foreach ($cleanLines as $idx => $lineObj) {
            if ($this->isStopSectionLine($lineObj['text'])) {
                $splitIdx = $idx;
                break;
            }
        }

        if ($splitIdx === null) {
            return [$cleanLines, []];
        }

        return [
            array_slice($cleanLines, 0, $splitIdx),
            array_slice($cleanLines, $splitIdx),
        ];
    }

    /**
     * Extract Special Order / Memorandum Order / Office Order number with trace.
     */
    protected function extractSoNumber(array $cleanLines, string $cleanedText, array $allLines = [], string $embeddedTextHint = ''): array
    {
        $defaultYear = date('Y');
        $searchPool = ! empty($allLines) ? array_merge($cleanLines, $allLines) : $cleanLines;

        $orderHeadingPattern = '(?:Special\s*Order|Spe[a-z]*\s*O[a-z]*der|S\.?\s*O\.?|Office\s*Order|Memorandum\s*Order|Admin(?:istrative)?\s*Order)';

        $isCrossReference = static function (string $text, int $matchOffset): bool {
            $prefix = substr($text, max(0, $matchOffset - 65), min(65, $matchOffset));

            return preg_match('/\b(?:amends?|modif(?:y|ies|ied)|supplements?|supersedes?|corrigendum\s+to|provisions?\s+of|pursuant\s+to|in\s+relation\s+to|cited\s+in)\b[^\r\n]{0,45}$/i', $prefix) === 1;
        };

        $findCleanHintNumber = function (string $year) use ($embeddedTextHint, $isCrossReference): ?string {
            if ($embeddedTextHint === '') {
                return null;
            }
            $hint = preg_replace('/(?<=\b\d)\s+(?=\d\b)/', '', $embeddedTextHint) ?? $embeddedTextHint;
            if (preg_match('/No\.?[\s\r\n]*[_\-\.\s=]*,?[\s\r\n]*(?:s\.?|Series\s+of)[\s\r\n]*' . preg_quote($year, '/') . '[\s\r\n]+(\d{1,5})\b/i', $hint, $hm)) {
                return "S.O. No. {$hm[1]}, s. {$year}";
            }
            if (preg_match_all('/(?:Special\s*Order|S\.?\s*O\.?)[\s\r\n]*No\.?[\s\r\n]*(\d{1,5})[\s\r\n]*,?[\s\r\n]*(?:s\.?|Series\s+of)[\s\r\n]*' . preg_quote($year, '/') . '\b/i', $hint, $allHm, PREG_OFFSET_CAPTURE)) {
                foreach ($allHm[0] as $idx => $fullMatch) {
                    if (! $isCrossReference($hint, (int) $fullMatch[1])) {
                        return "S.O. No. {$allHm[1][$idx][0]}, s. {$year}";
                    }
                }
            }

            return null;
        };

        // Detect document series year early so even garbled handwritten S.O. numbers preserve the right year
        if (preg_match('/' . $orderHeadingPattern . '[\s\r\n]+No\.?[^\r\n]*?(?:s\.?|Series\s+of)\s*(\d{4})/i', $cleanedText, $ym)) {
            $defaultYear = $ym[1];
        } elseif (preg_match('/\bNo\.?\s*[_\.\-\s=]*,?\s*(?:s\.?|Series\s+of)\s*(\d{4})\b/i', $cleanedText, $ym)) {
            $defaultYear = $ym[1];
        }

        foreach ($searchPool as $i => $lineObj) {
            // Collapse spaces between single stamped digits (e.g., "No. 4 3 5, s. 2025" -> "No. 435, s. 2025")
            $line = preg_replace('/(?<=\b\d)\s+(?=\d\b)/', '', $lineObj['text']) ?? $lineObj['text'];
            $line = preg_replace('/\b(No\.?\s*\d{1,5})\s*[._\-]+\s*(,?\s*(?:s\.?|Series\s+of)\s*\d{4})\b/i', '$1$2', $line) ?? $line;

            // Reject garbled handwritten stamp fragments (e.g. "No. 5 g, s. 2025" or "No. 1 ) s. 2026") unless hint repairs them
            if (preg_match('/^(?:No\.?|#)\s*(\d{1,5})\s+[^0-9,\s]{1,3}[,\s)]+(?:s\.?|Series\s+of)\s*(\d{4})\b/i', $line, $mGarbled)) {
                if ($repaired = $findCleanHintNumber($mGarbled[2])) {
                    return [$repaired, $this->makeTrace($lineObj)];
                }

                return ["S.O. No. Draft, s. {$mGarbled[2]}", $this->makeTrace($lineObj)];
            }

            if (preg_match('/' . $orderHeadingPattern . '\s*(?:No\.?|#)\s*([0-9][0-9A-Za-z\-]*(?:\s*,?\s*(?:s\.?|Series\s+of)\s*\d{4})?)/i', $line, $m, PREG_OFFSET_CAPTURE)) {
                if (! $isCrossReference($line, (int) $m[0][1])) {
                    $normNum = $this->normalizeOrderNumber($m[1][0]);
                    if (preg_match('/^([0-9A-Za-z\-]+),\s*s\.\s*(\d{4})$/', $normNum, $nm) && preg_match('/\d[A-Za-z]|[A-Za-z]\d/', $nm[1])) {
                        if ($repaired = $findCleanHintNumber($nm[2])) {
                            return [$repaired, $this->makeTrace($lineObj)];
                        }
                    }

                    return ['S.O. No. ' . $normNum, $this->makeTrace($lineObj)];
                }
            }

            if (preg_match('/^(?:Special\s*Order|Spe[a-z]*\s*O[a-z]*der|S\.?\s*O\.?|Office\s*Order|Memorandum\s*Order)$/i', $line) && isset($searchPool[$i + 1])) {
                $nextRaw = preg_replace('/(?<=\b\d)\s+(?=\d\b)/', '', $searchPool[$i + 1]['text']) ?? $searchPool[$i + 1]['text'];
                $nextRaw = preg_replace('/\b(No\.?\s*\d{1,5})\s*[._\-]+\s*(,?\s*(?:s\.?|Series\s+of)\s*\d{4})\b/i', '$1$2', $nextRaw) ?? $nextRaw;

                if (preg_match('/^(?:No\.?|#)\s*(\d{1,5})\s+[^0-9,\s]{1,3}[,\s)]+(?:s\.?|Series\s+of)\s*(\d{4})\b/i', $nextRaw, $mNextGarbled)) {
                    if ($repaired = $findCleanHintNumber($mNextGarbled[2])) {
                        return [$repaired, $this->makeTrace($searchPool[$i + 1], $line . ' ' . $searchPool[$i + 1]['text'])];
                    }

                    return ["S.O. No. Draft, s. {$mNextGarbled[2]}", $this->makeTrace($searchPool[$i + 1], $line . ' ' . $searchPool[$i + 1]['text'])];
                }

                if (preg_match('/^(?:No\.?|#)\s*([0-9][0-9A-Za-z\-]*(?:\s*,?\s*(?:s\.?|Series\s+of)\s*\d{4})?)/i', $nextRaw, $mNext)) {
                    $normNum = $this->normalizeOrderNumber($mNext[1]);
                    if (preg_match('/^([0-9A-Za-z\-]+),\s*s\.\s*(\d{4})$/', $normNum, $nm) && preg_match('/\d[A-Za-z]|[A-Za-z]\d/', $nm[1])) {
                        if ($repaired = $findCleanHintNumber($nm[2])) {
                            return [$repaired, $this->makeTrace($searchPool[$i + 1], $line . ' ' . $searchPool[$i + 1]['text'])];
                        }
                    }

                    return [
                        'S.O. No. ' . $normNum,
                        $this->makeTrace($searchPool[$i + 1], $line . ' ' . $searchPool[$i + 1]['text']),
                    ];
                }

                // Blank stamped line where handwritten S.O. number sits after ", s. YYYY" (e.g., "No. _______, s. 2026 350")
                if (preg_match('/^(?:No\.?|#)\s*[_\-\.\s]*,?\s*(?:s\.?|Series\s+of)\s*(\d{4})\s+(\d{1,5})\b/i', $nextRaw, $mTrail)) {
                    return [
                        "S.O. No. {$mTrail[2]}, s. {$mTrail[1]}",
                        $this->makeTrace($searchPool[$i + 1], $line . ' ' . $searchPool[$i + 1]['text']),
                    ];
                }
            }
        }

        $collapsedText = preg_replace('/(?<=\b\d)\s+(?=\d\b)/', '', $cleanedText) ?? $cleanedText;
        if (preg_match_all('/(?:Special\s*Order|Spe[a-z]*\s*O[a-z]*der|S\.?\s*O\.?|Office\s*Order|Memorandum\s*Order)[\s\r\n]+(?:No\.?|#)\s*([0-9][0-9A-Za-z\-]*(?:\s*,?\s*(?:s\.?|Series\s+of)\s*\d{4})?)/i', $collapsedText, $allMatches, PREG_OFFSET_CAPTURE)) {
            foreach ($allMatches[0] as $idx => $fullMatch) {
                if ($isCrossReference($collapsedText, (int) $fullMatch[1])) {
                    continue;
                }
                $capturedNum = $allMatches[1][$idx][0];
                $traceLine = $this->findLineContaining($searchPool, $capturedNum);

                return ['S.O. No. ' . $this->normalizeOrderNumber($capturedNum), $traceLine];
            }
        }

        // Out-of-order / multiline Acrobat OCR block ("Special Order\nNo.\n_,\ns.\n2025\n755")
        if (preg_match('/No\.?[\s\r\n]*[_\-\.\s=]*,?[\s\r\n]*(?:s\.?|Series\s+of)[\s\r\n]*(\d{4})[\s\r\n]+(\d{1,5})\b/i', $collapsedText, $mMulti)) {
            $traceLine = $this->findLineContaining($searchPool, $mMulti[2]) ?? $this->findLineContaining($searchPool, $mMulti[1]);

            return ["S.O. No. {$mMulti[2]}, s. {$mMulti[1]}", $traceLine];
        }

        if (preg_match('/\bNo\.?\s*([0-9]{1,5}\s*,?\s*(?:s\.?|Series\s+of)\s*\d{4})/i', $collapsedText, $m)) {
            $traceLine = $this->findLineContaining($searchPool, $m[1]);

            return ['S.O. No. ' . $this->normalizeOrderNumber($m[1]), $traceLine];
        }

        if ($repaired = $findCleanHintNumber($defaultYear)) {
            return [$repaired, $this->findLineContaining($searchPool, $defaultYear)];
        }

        return ["S.O. No. Draft, s. {$defaultYear}", null];
    }

    protected function normalizeOrderNumber(string $raw): string
    {
        $clean = preg_replace('/\bSeries\s+of\s+(\d{4})\b/i', 's. $1', trim($raw)) ?? $raw;
        $clean = preg_replace('/\s+,/', ',', $clean) ?? $clean;
        $clean = preg_replace('/\s+/', ' ', $clean) ?? $clean;
        $clean = preg_replace('/^([0-9][0-9A-Za-z\-]*)\s+(?=s\.\s*\d{4}\b)/i', '$1, ', $clean) ?? $clean;

        return trim($clean, ' .');
    }

    /**
     * Extract Event Title / Subject across varied memo and Special Order headers.
     */
    protected function extractEventTitle(array $cleanLines, string $cleanedText, ?string $originalFilename): array
    {
        $fallback = $originalFilename
            ? pathinfo($originalFilename, PATHINFO_FILENAME)
            : 'New Academic Task Force';

        foreach ($cleanLines as $i => $lineObj) {
            $line = $lineObj['text'];
            if (preg_match('/^[\x{2022}\*\-\.]*\s*(?:SUBJECT|RE)\s*(?:[:\-]+\s*\|?|\|\s*)(.*)$/iu', $line, $m)) {
                $firstPart = trim(ltrim($m[1], "| \t"));
                $parts = $firstPart !== '' ? [$firstPart] : [];
                for ($j = $i + 1; $j < min($i + 10, count($cleanLines)); $j++) {
                    $next = trim(ltrim($cleanLines[$j]['text'], "| \t"));
                    $hasRoleDelimiter = str_contains($next, ':') || str_contains($next, '|');
                    if ($next === ''
                        || preg_match('/^(?:(?:In|ln)\s+(?:preparation|view\s+of|connection\s+with|accordance|line\s+with|exigency|support\s+of|compliance\s+with)|By\s+virtue\s+of|Subject\s+to\s+the|Pursuant|Whereas|As\s+recommended\s+by|On\s+top\s+of|The\s+(?:following|Committee|Working|Office)|This\s+order|Proponent\b|Over-?all\s+Chair|Target\s+(?:Submission\s+)?(?:Deadline|Date)|Submission\s+Deadline|Deadline\s*:|TO\s*:|FROM\s*:|DATE\s*:|VENUE\s*:|EFFECTIVITY|1\.|I\.|Committee|Working\s+Group)/i', $next)
                        || preg_match('/^[A-Za-z][A-Za-z\s\-]{1,40}:\s*/', $next)
                        || ($hasRoleDelimiter && (preg_match(self::OVERALL_CHAIR_ROLE_REGEX, $next) || preg_match(self::CHAIR_ROLE_REGEX, $next)))) {
                        break;
                    }
                    if (strlen($next) <= 100 && ! preg_match('/^(?:Dr\.?|Prof\.?|Engr\.?|For\.|Mr\.?|Ms\.?)\s+/i', $next)) {
                        $parts[] = $next;
                        if (preg_match('/\.\s*$/', $next)) {
                            break;
                        }
                    } else {
                        break;
                    }
                }
                $rawTitle = preg_replace('/\s+/', ' ', trim(implode(' ', $parts))) ?? '';
                if ($rawTitle !== '') {
                    return [$this->formatSubjectTitle($rawTitle), $this->makeTrace($lineObj)];
                }
            }
        }

        foreach ($cleanLines as $lineObj) {
            if (preg_match('/(?:Constitution|Re-?constitution|Creation|Establishment|Designation|Organization)\s+of\s+(?:the\s+)?([^\r\n\.]{5,140})/i', $lineObj['text'], $m)) {
                return [$this->formatSubjectTitle(trim($m[1])), $this->makeTrace($lineObj)];
            }
        }

        if (preg_match('/Subject\s*[:\-]\s*([\s\S]+?)(?=\r?\n\s*(?:In\s+preparation|Pursuant|The\s+following|Overall\s+Chair|\r?\n))/i', $cleanedText, $m)) {
            $rawTitle = preg_replace('/\s+/', ' ', trim($m[1])) ?? '';
            if ($rawTitle !== '') {
                return [$this->formatSubjectTitle($rawTitle), $this->findLineContaining($cleanLines, substr($rawTitle, 0, 25))];
            }
        }

        return [$fallback, null];
    }

    /**
     * Extract deadline, event date range, effectivity date, or issuance date.
     */
    protected function extractDeadline(array $cleanLines, string $cleanedText): array
    {
        $fallback = date('Y-m-d', strtotime('+30 days'));
        $months = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';

        // Priority 1: Explicit deadline / submission / target date / effectivity end ("until <date>" or "from <d1> to <d2>")
        foreach ($cleanLines as $lineObj) {
            $line = $lineObj['text'];
            if (preg_match('/(?:deadline|submission|due\s+date|target\s+date|scheduled\s+on|until)\s*[:\-]?\s*(' . $months . '\s+\d{1,2}(?:\s*(?:[-–—]|to)\s*\d{1,2})?\s*,?\s*\d{4}|\d{1,2}\s+' . $months . '\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/i', $line, $m)) {
                $parsedDate = $this->normalizeDateString(preg_replace('/\s+,/', ',', $m[1]) ?? $m[1]);
                if ($parsedDate !== null) {
                    return [$parsedDate, $this->makeTrace($lineObj)];
                }
            }
            if (preg_match('/\beffect\b.*?\b(?:to|until)\s+(' . $months . '\s+\d{1,2}\s*,?\s*\d{4})/i', $line, $mEnd)) {
                $parsedDate = $this->normalizeDateString($mEnd[1]);
                if ($parsedDate !== null) {
                    return [$parsedDate, $this->makeTrace($lineObj)];
                }
            }
        }

        // Priority 2: Event date range anywhere ("September 22-26, 2025" or "August 25 to 27, 2026")
        foreach ($cleanLines as $lineObj) {
            if (preg_match('/\b(' . $months . ')\s+(\d{1,2})\s*(?:[-–—]|to)\s*(\d{1,2})\s*,?\s*(\d{4})\b/i', $lineObj['text'], $m)) {
                $ts = strtotime("{$m[1]} {$m[3]}, {$m[4]}");
                if ($ts !== false) {
                    return [date('Y-m-d', $ts), $this->makeTrace($lineObj)];
                }
            }
        }

        // Priority 3: Contextual single event date ("on September 30, 2025" or "effect on ...") before bare document issuance date
        foreach ($cleanLines as $lineObj) {
            if (preg_match('/\b(?:on|held\s+on|visit\s+(?:on|this))\s+(' . $months . '\s+\d{1,2}\s*,?\s*\d{4})\b/i', $lineObj['text'], $m)) {
                $parsedDate = $this->normalizeDateString(preg_replace('/\s+,/', ',', $m[1]) ?? $m[1]);
                if ($parsedDate !== null) {
                    return [$parsedDate, $this->makeTrace($lineObj)];
                }
            }
        }

        // Priority 4: Any single calendar date (issuance date / effectivity start)
        foreach ($cleanLines as $lineObj) {
            if (preg_match('/\b(' . $months . '\s+\d{1,2}\s*,?\s*\d{4}|\d{1,2}\s+' . $months . '\s*,?\s*\d{4}|\d{4}-\d{2}-\d{2})\b/i', $lineObj['text'], $m)) {
                $parsedDate = $this->normalizeDateString(preg_replace('/\s+,/', ',', $m[1]) ?? $m[1]);
                if ($parsedDate !== null) {
                    return [$parsedDate, $this->makeTrace($lineObj)];
                }
            }
        }

        // Priority 5: Flattened multi-line date fallback (e.g. "October\n31,2025")
        $flatText = preg_replace('/,\s*(\d{4})/', ', $1', preg_replace('/\s+/', ' ', $cleanedText) ?? $cleanedText) ?? $cleanedText;
        if (preg_match('/\b(' . $months . '\s+\d{1,2}\s*,?\s*\d{4}|\d{4}-\d{2}-\d{2})\b/i', $flatText, $fm)) {
            $parsedDate = $this->normalizeDateString($fm[1]);
            if ($parsedDate !== null) {
                return [$parsedDate, $this->findLineContaining($cleanLines, $fm[1])];
            }
        }

        return [$fallback, null];
    }

    protected function normalizeDateString(string $raw): ?string
    {
        if (preg_match('/\b([A-Za-z]+)\s+\d{1,2}\s*(?:[-–—]|to)\s*(\d{1,2}),?\s*(\d{4})\b/i', $raw, $rm)) {
            $ts = strtotime("{$rm[1]} {$rm[2]}, {$rm[3]}");

            return $ts !== false ? date('Y-m-d', $ts) : null;
        }
        $ts = strtotime($raw);

        return $ts !== false ? date('Y-m-d', $ts) : null;
    }

    protected function extractOverallChair(array $cleanLines): array
    {
        if (($projectTeam = $this->extractProjectTeamStructure($cleanLines)) !== null
            && $projectTeam['overall_chair']['name'] !== '') {
            $oc = $projectTeam['overall_chair'];

            return [$oc['name'], $oc['source_trace'], $oc['source_role_label']];
        }

        foreach ($cleanLines as $i => $lineObj) {
            $line = $lineObj['text'];
            if (preg_match(self::OVERALL_CHAIR_ROLE_REGEX, $line, $m)) {
                $rawLabel = trim($m[1]);
                $inline = $this->cleanPersonName($m[2]);
                if ($inline !== '') {
                    return [$inline, $this->makeTrace($lineObj), $rawLabel];
                }
                if (isset($cleanLines[$i + 1])) {
                    $nextName = $this->cleanPersonName($cleanLines[$i + 1]['text']);
                    if ($nextName !== '' && $this->looksLikePersonName($nextName)) {
                        return [$nextName, $this->makeTrace($cleanLines[$i + 1]), $rawLabel];
                    }
                }
            }

            // Narrative pattern: "Dr. Jaymer Jayoma is hereby designated as Overall In-Charge / Project Director"
            if (preg_match('/^(.+?)\s+(?:is|are)\s+hereby\s+(?:designated|appointed|assigned)\s+as\s+(Over-?all\s+Chair(?:person)?|General\s+Chair(?:person)?|Project\s+(?:Leader|Director)|Event\s+Director|Overall\s+In-?Charge|Head\s+of\s+Task\s+Force)\b/i', $line, $nm)) {
                $person = $this->cleanPersonName($nm[1]);
                if ($person !== '') {
                    return [$person, $this->makeTrace($lineObj), trim($nm[2])];
                }
            }
        }

        return ['', null, 'Overall Chair'];
    }

    protected function extractEventCoChairs(array $cleanLines): array
    {
        $coChairs = [];
        $projectTeam = $this->extractProjectTeamStructure($cleanLines);
        $overallChairKey = ($projectTeam !== null && $projectTeam['overall_chair']['name'] !== '')
            ? strtolower($this->normalizeName($projectTeam['overall_chair']['name']))
            : '';
        $seenKeys = [];

        $pushCoChair = function (array $entry) use (&$coChairs, &$seenKeys, $overallChairKey): void {
            $key = strtolower($this->normalizeName((string) ($entry['name'] ?? '')));
            if ($key !== '' && $key !== $overallChairKey && ! isset($seenKeys[$key])) {
                $seenKeys[$key] = true;
                $coChairs[] = $entry;
            }
        };

        if ($projectTeam !== null) {
            foreach ($projectTeam['event_co_chairs'] as $entry) {
                $pushCoChair($entry);
            }
        }

        $pendingPreCoChairs = [];
        $collecting = false;
        $seenOverallChair = false;
        $seenCommitteeBlock = false;
        $currentSourceLabel = 'Event Co-Chair';

        foreach ($cleanLines as $lineObj) {
            $line = $lineObj['text'];

            if (preg_match(self::OVERALL_CHAIR_ROLE_REGEX, $line)) {
                $seenOverallChair = true;
                continue;
            }

            if (preg_match(self::EVENT_CO_CHAIR_ROLE_REGEX, $line, $m)) {
                $collecting = true;
                $currentSourceLabel = trim($m[1]) ?: 'Event Co-Chair';
                foreach ($pendingPreCoChairs as $pending) {
                    $pending['source_role_label'] = $currentSourceLabel;
                    $pushCoChair($pending);
                }
                $pendingPreCoChairs = [];
                $inline = trim($m[2]);
                if ($inline !== '') {
                    foreach ($this->splitPersonnelSegment($inline) as $person) {
                        $pushCoChair($this->buildRoleEntry($person, $this->makeTrace($lineObj), $currentSourceLabel, 'event_co_chair'));
                    }
                }
                continue;
            }

            if ($seenOverallChair && ! $seenCommitteeBlock && preg_match(self::CO_CHAIR_ROLE_REGEX, $line, $cm)) {
                $collecting = true;
                $rawLabel = trim($cm[1]);
                $currentSourceLabel = $rawLabel ?: 'Event Co-Chair';
                foreach ($pendingPreCoChairs as $pending) {
                    $pending['source_role_label'] = $currentSourceLabel;
                    $pushCoChair($pending);
                }
                $pendingPreCoChairs = [];
                foreach ($this->splitPersonnelSegment($cm[2]) as $person) {
                    $pushCoChair($this->buildRoleEntry($person, $this->makeTrace($lineObj), $currentSourceLabel, 'event_co_chair'));
                }
                continue;
            }

            if ($collecting) {
                if ($this->isStopSectionLine($line)
                    || preg_match('/^(?:Team\s+Members\s*:|Proponent\b|Functions\s*\||Area\s*(?:\||and)|Criterion\s*(?:\||TASK\s*FORCE|\d+)|\d+\.\s+[A-Z]|I+\.\s+)/i', $line)
                    || preg_match(self::OVERALL_CHAIR_ROLE_REGEX, $line)
                    || preg_match(self::CHAIR_ROLE_REGEX, $line)
                    || preg_match(self::MEMBER_ROLE_REGEX, $line)
                    || $this->looksLikeCommitteeHeading($line)
                    || str_ends_with($line, ':')) {
                    break;
                }
                foreach ($this->splitPersonnelSegment($line) as $person) {
                    if ($this->looksLikePersonName($person)) {
                        $pushCoChair($this->buildRoleEntry($person, $this->makeTrace($lineObj), $currentSourceLabel, 'event_co_chair'));
                    }
                }
            } elseif ($seenOverallChair && ! $seenCommitteeBlock) {
                if (preg_match('/^(?:Team\s+Members\s*:|Criterion\s*\|\s*TASK\s*FORCE|Area\s*\|\s*Members)/i', $line)
                    || preg_match(self::MEMBER_ROLE_REGEX, $line)
                    || (! ($lineObj['right_col'] ?? false) && ($this->looksLikeCommitteeHeading($line) || preg_match(self::CHAIR_ROLE_REGEX, $line)))) {
                    $seenCommitteeBlock = true;
                    $pendingPreCoChairs = [];
                } elseif ($lineObj['right_col'] ?? false) {
                    // Right-column co-chair names stacked above a vertically-centered "CO-CHAIRS" label
                    foreach ($this->splitPersonnelSegment($line) as $person) {
                        if ($this->looksLikePersonName($person)) {
                            $pendingPreCoChairs[] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $currentSourceLabel, 'event_co_chair');
                        }
                    }
                }
            }
        }

        return $coChairs;
    }

    protected function formatSubjectTitle(string $rawTitle): string
    {
        if ($rawTitle === strtoupper($rawTitle)) {
            $words = preg_split('/\s+/', $rawTitle) ?: [];
            $minor = ['of', 'for', 'and', 'the', 'in', 'on', 'to', 's.', 'with', 'at', 'as', 'by', 'or', 'an', 'is', 'from', 'into', 'over', 'upon', 'per'];
            $acronyms = [
                'ITE', 'PICAB', 'PCS', 'CHED', 'COE', 'CSU', 'SO', 'SSR', 'ICT', 'QA', 'ISO',
                'AACCUP', 'LIKHA', 'CISCON', 'ICARES', 'STEMS', 'B2C', 'CCIS',
                'OVPRDIE', 'DOST', 'PCIEERD', 'LDO', 'TBI', 'TTLO', 'OIC', 'GTS',
                'IT', 'AI', 'IP', 'HR',
                'BSCS', 'BSIS', 'BSIT', 'BSDS', 'BSED', 'BSEMC', 'BSBA', 'BSCE', 'BSEE', 'BSME', 'BSABE', 'BSF',
                'MSCS', 'MSIT', 'MSDS', 'MAED', 'DIT', 'MIT', 'PHD',
            ];
            $nonAcronyms = [
                'MARIA', 'MARIO', 'MARC', 'MARK', 'MARY', 'MALL', 'MIND', 'MAIN', 'MAJOR',
                'BACHELOR', 'MASTER', 'BASIC', 'BASED', 'ABOUT', 'ABOVE', 'PROF', 'DEAN', 'HEAD', 'LEAD',
                'DR', 'MR', 'MS', 'MRS', 'JR', 'SR', 'FR', 'ST', 'BY', 'MY', 'TRY', 'DRY', 'FLY', 'WHY',
            ];
            $formatted = array_map(function (string $w, int $idx) use ($minor, $acronyms, $nonAcronyms) {
                $stripped = trim($w, '(),.:;');
                $isNonAcronym = in_array($stripped, $nonAcronyms, true);
                $isDynamicAcronym = ! $isNonAcronym
                    && strlen($stripped) <= 5
                    && (bool) preg_match('/^(?:(?:BS|BA|MS|MA|AB)[A-Z]{1,3}|(?:II|III|IV|VI|VII|VIII|IX|XI|XII)|(?=.*[A-Z])(?=.*\d)[A-Z0-9\-]{2,12})$/', $stripped);
                $isConsonantAcronym = ! $isNonAcronym && preg_match('/^[B-DF-HJ-NP-TV-Z]{2,5}$/', $stripped) === 1;
                if (preg_match('/^\([A-Z0-9\-]{2,12}\)?$/', $w)
                    || $isDynamicAcronym
                    || $isConsonantAcronym
                    || in_array($stripped, $acronyms, true)) {
                    return $w;
                }
                $lower = strtolower($w);
                if ($idx > 0 && in_array($lower, $minor, true)) {
                    return $lower;
                }

                return ucfirst($lower);
            }, $words, array_keys($words));

            return implode(' ', $formatted);
        }

        return $rawTitle;
    }

    protected function cleanPersonName(string $line): string
    {
        $clean = $this->normalizeUtf8(trim($line));
        // Clean minor inline OCR artifact before splitting (e.g., ": Ms. Ivy Naptong" or ". Mr. Dexter Romaguera")
        $clean = preg_replace('/^[.:]\s+(?=(?:Dr|Prof|Engr|For|Mr|Ms|Mrs|Atty|Hon|Dean|Instr|Asst|Assoc)\b)/i', '', $clean) ?? $clean;
        $clean = preg_replace('/^(?:[\x{2022}\x{2023}\x{25E6}\-\*\+]|\d+[.)])\s*/u', '', $clean) ?? $clean;
        $clean = preg_replace('/^(?:Committee\s+|Sub-?Committee\s+)?(?:Over-?all\s+)?(?:Co-?Chair(?:person)?s?|Vice[\s\-]?Chair(?:person)?s?|Chair(?:person|man|woman)?s?|Program\s+Chair(?:person)?|Team\s+Lead(?:er)?|Working\s+Group\s+(?:Chair|Head|Lead)|TWG\s+(?:Chair|Head|Lead)|Cluster\s+(?:Chair|Head|Lead)|Unit\s+(?:Head|Lead)|Head|Lead|Coordinator|Focal\s+Person|Point\s+Person|Person[\s\-]?In[\s\-]?Charge|In-?Charge|Tarpaulin(?:\s+Members?)?|Stage\s+Decoration(?:\s+Members?)?|Committee\s+Members?|TWG\s+Members?|Members?|Support\s+Staff|Technical\s+(?:Staff|Support)|Secretariat|Documentors?|Documenters?|Facilitators?|Moderators?|Rapporteurs?)\s*[:\-\|]\s*/iu', '', $clean) ?? $clean;
        $clean = preg_replace('/^[.:•]\s+(?=(?:Dr|Prof|Engr|For|Mr|Ms|Mrs|Atty|Hon|Dean|Instr|Asst|Assoc|[A-Z][a-z]+)\b)/', '', $clean) ?? $clean;
        $clean = preg_replace('/\s*\((?:Chair(?:person)?|Co-?Chair(?:person)?|Vice[\s\-]?Chair|Committee\s+Head|TWG\s+(?:Head|Lead|Member)|Cluster\s+Lead|Focal\s+Person|Point\s+Person|Coordinator|Head|Lead|Member|Secretariat|Support\s+Staff|Facilitator|Documentor|Rapporteur)\)\s*$/iu', '', $clean) ?? $clean;
        $clean = preg_replace('/\s*[-–—]\s*(?:Chair(?:person)?|Co-?Chair(?:person)?|Vice[\s\-]?Chair|TWG\s+(?:Head|Lead|Member)|Cluster\s+Lead|Focal\s+Person|Coordinator|Head|Lead|Member|Secretariat)\s*$/iu', '', $clean) ?? $clean;
        $clean = trim((string) $clean, " \t\n\r\0\x0B:;-,|_");

        if (strlen($clean) < 3 || strlen($clean) > 95) {
            return '';
        }

        // Reject lowercase/sentence fragments, garbage symbols, letterhead artifacts, and event/committee/unit titles mistaken for names
        $hasTrailingDegreeSuffix = (bool) preg_match('/,\s*(?:Jr\.?|Sr\.?|Ph\.?D\.?|Ed\.?D\.?|D\.?I\.?T\.?|M\.?Sc\.?|M\.?S\.?|M\.?A\.?|MSIT|MIT|MBA|MPA|MEng|M\.?Eng\.?|D\.?Eng\.?|LPT|CPA)\s*$/i', $clean);
        if (preg_match('/^[a-z]/', $clean)
            || (! $hasTrailingDegreeSuffix && preg_match('/[a-z]{2,}\.$/', $clean))
            || preg_match('/[\$ß§Æ«»~]/u', $clean)
            || preg_match('/^(?:all|the|this|pursuant|none|n\/a|to\s+be|proponent|functions|area|areas|members?|subject|of|and|in|on|as|to|under|by|with|from|at)\b|^(?:committee|criterion|indicat|target|deliverable|\d+(?:st|nd|rd|th)\s+)/i', $clean)
            || preg_match('/\b(?:Republic\s+of|Repub[liI]ic|Caraga\s+State|University|Ampayon|Philippines|Bagong\s+Pilipinas|SOCOTEC|ISO\s*9001|Uprightness|Uptightness|Deliverables?|Indicators?|Targets?|Accreditation|Benchmark|Conference|Summit|Symposium|Colloquium|Compliance\s+Report|Narrative\s+Report|Committees?|Main\s+Campus|Cabadbaran\s+Campus|Officer[\-\s]+In[\-\s]+Charge|Laboratory|Laboratories|Department\s+of|College\s+of|(?:Bachelor|Master|Doctorate)\s+of|(?:is|are)\s+hereby|shall\s+(?:be|discharge|carry|act)|designated\s+as|in\s+the\s+absence\s+of|(?:Ozamiz|Butuan|Manila|Cebu|Davao)\s+City)\b/i', $clean)) {
            return '';
        }

        return $this->normalizeUtf8($clean);
    }

    /**
     * Split a segment that may contain multiple people separated by `;`, `|`, `•`, or `,`
     * without breaking "LASTNAME, Firstname" or ", Ph.D." / ", Jr.".
     *
     * @return array<int, string>
     */
    protected function splitPersonnelSegment(string $segment): array
    {
        $trimmed = $this->normalizeUtf8(trim($segment));
        if ($trimmed === '') {
            return [];
        }

        // Split cleanly on semicolons, pipes, or inline Unicode bullets
        $chunks = preg_split('/\s*(?:;|\||\x{2022})\s*/u', $trimmed) ?: [$trimmed];
        $results = [];

        foreach ($chunks as $chunk) {
            $chunk = trim($chunk);
            if ($chunk === '') {
                continue;
            }

            // Detect inline comma-separated names (e.g., "Dr. A. Cruz, Prof. B. Santos, Engr. C. Reyes" or "Juan Dela Cruz, Maria Santos")
            // Do NOT split if it is clearly "SURNAME, Given Name" (2 parts, 2nd part has no space or is First + M.I.)
            if (substr_count($chunk, ',') >= 1) {
                $protected = preg_replace('/,\s*(Jr\.?|Sr\.?|II|III|IV|Ph\.?D\.?|D\.?I\.?T\.?|Ed\.?D\.?|M\.?Sc\.?|M\.?Eng\.?|D\.?Eng\.?|MSIT|MIT|MBA|MPA|CPA|LPT)\b/i', ' __SFX_$1__', $chunk) ?? $chunk;
                $commaParts = array_map('trim', explode(',', $protected));

                $looksLikeMultiplePeople = count($commaParts) >= 3
                    || (count($commaParts) === 2 && str_contains($commaParts[0], ' ') && str_contains($commaParts[1], ' ')
                        && ! preg_match('/^[A-Z][a-z]+\s+[A-Z]\.?$/', $commaParts[1]));

                if ($looksLikeMultiplePeople) {
                    foreach ($commaParts as $cp) {
                        $restored = str_replace(' __SFX_', ', ', str_replace('__', '', $cp));
                        $cleaned = $this->cleanPersonName($restored);
                        if ($cleaned !== '') {
                            $results[] = $cleaned;
                        }
                    }
                    continue;
                }
            }

            $cleaned = $this->cleanPersonName($chunk);
            if ($cleaned !== '') {
                $results[] = $cleaned;
            }
        }

        return $results;
    }

    /**
     * Parse committees across diverse S.O. layouts without needing an Overall Chair trigger line.
     */
    protected function parseCommitteesFromLines(array $cleanLines, string $soNumber, array $deliverables, string $overallChair = '', ?array $overallChairTrace = null, string $eventTitle = ''): array
    {
        if ($multiProgram = $this->parseMultiProgramCommittees($cleanLines, $soNumber, $deliverables)) {
            return $multiProgram;
        }

        if ($borderedAreas = $this->parseBorderedReportAreaCommittees($cleanLines, $soNumber, $deliverables)) {
            return $borderedAreas;
        }

        if ($projectTeam = $this->parseProjectTeamConstitution($cleanLines, $soNumber, $deliverables, $eventTitle)) {
            return $projectTeam;
        }

        if ($unitTable = $this->parseUnitDesignationTable($cleanLines, $soNumber, $deliverables)) {
            return $unitTable;
        }

        $committees = [];
        $currentCommittee = null;
        $currentRole = null; // 'chair' | 'co_chair' | 'members'
        $pendingHeading = null; // ['name' => string, 'trace' => array]

        // Dual-column side-by-side committee cards state
        $leftCard = null;
        $rightCard = null;
        $leftRole = null;
        $rightRole = null;
        $leftLabel = 'Committee Member';
        $rightLabel = 'Committee Member';

        $pushCurrent = function () use (&$committees, &$currentCommittee): void {
            if ($currentCommittee !== null) {
                $committees[] = $currentCommittee;
                $currentCommittee = null;
            }
        };

        $flushDualCards = function () use (&$committees, &$leftCard, &$rightCard, &$leftRole, &$rightRole, &$leftLabel, &$rightLabel): void {
            if ($leftCard !== null) {
                $committees[] = $leftCard;
                $leftCard = null;
            }
            if ($rightCard !== null) {
                $committees[] = $rightCard;
                $rightCard = null;
            }
            $leftRole = null;
            $rightRole = null;
            $leftLabel = 'Committee Member';
            $rightLabel = 'Committee Member';
        };

        $makeCommittee = function (string $name, ?array $trace) use ($soNumber, $deliverables): array {
            return [
                'name' => $this->cleanHeadingName($name),
                'description' => "Committee formed under {$soNumber}",
                'source_trace' => $trace,
                'chairperson' => ['name' => '', 'source_trace' => null],
                'co_chairs' => [],
                'members' => [],
                'suggested_deliverables' => $deliverables,
            ];
        };

        $startCommittee = function (string $name, ?array $trace) use (&$currentCommittee, &$currentRole, $makeCommittee, $pushCurrent): void {
            $pushCurrent();
            $currentCommittee = $makeCommittee($name, $trace);
            $currentRole = null;
        };

        $skipExecutiveBlock = false;
        $inCommitteeTable = false;
        $previousLineWasTableRow = false;
        $currentSourceRoleLabel = 'Committee Member';

        foreach ($cleanLines as $lineIdx => $lineObj) {
            $line = $lineObj['text'];
            if ($line === '') {
                continue;
            }
            $nextLineText = $cleanLines[$lineIdx + 1]['text'] ?? '';

            // Stop when hitting deliverables / duties / footer section
            if ($this->isStopSectionLine($line)) {
                break;
            }

            // Skip header metadata / S.O. number / scanned header lines so they never become committees
            if (preg_match('/^(?:(?:Special\s*Order|S\.?\s*O\.?|Spee[a-z]*O[a-z]*der|No\.?\s*s\.?\s*\d{4}|Office\s*Order|Memorandum\s*Order|TARGET\s+(?:SUBMISSION\s+)?(?:DEADLINE|DATE)|SUBMISSION\s+DEADLINE|Proponent|MEMORANDUM\s+(?:FOR|TO)|(?:I|l)\.\s*TASK\s+FORCE\s+COMMITTEES)\b|[\x{2022}\*\-\.]*\s*(?:SUBJECT|RE|DATE|DEADLINE|VENUE|EFFECTIVITY|TO|FROM)\s*(?:[:\-]|\s*\|))/iu', $line)) {
                $skipExecutiveBlock = false;
                $pendingHeading = null;
                $previousLineWasTableRow = false;
                continue;
            }

            // Top-level Overall Chair / Project Director is skipped ONLY outside explicit committees
            if (preg_match(self::OVERALL_CHAIR_ROLE_REGEX, $line, $om)) {
                $hasExplicitPending = $pendingHeading !== null && ! empty($pendingHeading['explicit']);
                if ($currentCommittee === null && ! $hasExplicitPending && $leftCard === null) {
                    $pendingHeading = null;
                    $skipExecutiveBlock = true;
                    $previousLineWasTableRow = false;
                    continue;
                }
                // Inside an explicit committee (e.g., Organizing Committee / ICARES Overall Chair), treat as Committee Chair
                if ($currentCommittee === null && $hasExplicitPending) {
                    $startCommittee($pendingHeading['name'], $pendingHeading['trace']);
                    $pendingHeading = null;
                }
                if ($currentCommittee !== null) {
                    $rawLabel = trim($om[1]);
                    $currentRole = 'chair';
                    $currentSourceRoleLabel = $rawLabel;
                    foreach ($this->splitPersonnelSegment($om[2]) as $pIdx => $person) {
                        if ($pIdx === 0 && $currentCommittee['chairperson']['name'] === '') {
                            $currentCommittee['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_chair');
                        } else {
                            $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                        }
                    }
                    continue;
                }
            }

            if (preg_match(self::EVENT_CO_CHAIR_ROLE_REGEX, $line)) {
                $skipExecutiveBlock = true;
                $pendingHeading = null;
                $previousLineWasTableRow = false;
                continue;
            }

            if ($skipExecutiveBlock) {
                if ($this->looksLikeCommitteeHeading($line) || preg_match(self::CHAIR_ROLE_REGEX, $line)) {
                    $skipExecutiveBlock = false;
                } else {
                    continue;
                }
            }

            // Skip prose preamble sentences & wrapped preamble fragments before/between headers
            if (preg_match('/^(?:As\s+recommended\s+by|In\s+(?:view|preparation|connection)\s+(?:of|with)|Working\s+Committees\s+for|The\s+following\s+outlines|held\s+as\s+part\s+of)\b|(?:\bconstituted\s+as\s+follows|\breconstituted\s+as\s+follows|\bfollowing\s+constitute\s+the\b|\bis\s+hereby)\s*:?$/i', $line)) {
                $pendingHeading = null;
                $previousLineWasTableRow = false;
                continue;
            }

            // Skip prose preamble sentences (> 120 chars with official directive verbs unless it's a direct designation)
            if (strlen($line) > 120 && preg_match('/\b(?:hereby|pursuant|directed|instructed|required|accordance|effective|undersigned|recommended)\b/i', $line) && ! preg_match('/\bdesignated\s+as\b/i', $line)) {
                $previousLineWasTableRow = false;
                continue;
            }

            // Skip bare event-level Co-chair immediately following top-level Overall Chair before any committee opens
            if ($currentCommittee === null && $pendingHeading === null && $leftCard === null && $overallChair !== ''
                && preg_match(self::CO_CHAIR_ROLE_REGEX, $line)) {
                continue;
            }

            // Dual-column heading pair detection (e.g., "Program Secretariat... Committee: | Registration... Committee:")
            if (! $inCommitteeTable && ($pair = $this->extractDualHeadingPair($line)) !== null) {
                $pushCurrent();
                $flushDualCards();
                $pendingHeading = null;
                $leftCard = $makeCommittee($pair[0], $this->makeTrace($lineObj));
                $rightCard = $makeCommittee($pair[1], $this->makeTrace($lineObj));
                continue;
            }

            // Handle active Dual-Column Committee Cards (side-by-side committees on same page rows)
            if ($leftCard !== null && $rightCard !== null) {
                // Exit dual-card mode if a single full-width committee heading arrives (NOT right-column, NO pipe, NOT wrapped "Committee:")
                $isWrappedLeftCommitteeSuffix = ! $lineObj['right_col']
                    && ! str_contains($line, '|')
                    && $leftCard['chairperson']['name'] === ''
                    && $leftRole === null
                    && preg_match('/^Committees?:?$/i', trim($line));
                if ($isWrappedLeftCommitteeSuffix) {
                    $leftCard['name'] = trim($leftCard['name'] . ' ' . $this->cleanHeadingName($line));
                    continue;
                }

                $isSingleWidthHeading = ! $lineObj['right_col']
                    && ! str_contains($line, '|')
                    && ! $this->looksLikePersonName($line)
                    && ! preg_match(self::CHAIR_ROLE_REGEX, $line)
                    && ! preg_match(self::CO_CHAIR_ROLE_REGEX, $line)
                    && ! preg_match(self::MEMBER_ROLE_REGEX, $line)
                    && ! $this->isContinuationOfLastPerson($leftCard, $leftRole, $line)
                    && ($this->looksLikeCommitteeHeading($line, $leftRole, $leftCard) || strlen($line) > 45);

                if ($isSingleWidthHeading) {
                    $flushDualCards();
                    // Fall through to single-column heading handling below!
                } else {
                    $this->processDualCardRow(
                        $line,
                        $lineObj,
                        $leftCard,
                        $rightCard,
                        $leftRole,
                        $rightRole,
                        $leftLabel,
                        $rightLabel
                    );
                    continue;
                }
            }

            // Detect inline 4-column dual-card row even if dual heading wasn't recognized on preceding line
            if (! $inCommitteeTable && str_contains($line, '|')) {
                $pipeCols = array_values(array_filter(array_map('trim', explode('|', $line)), fn ($c) => $c !== ''));
                if (count($pipeCols) >= 4
                    && preg_match(self::CHAIR_ROLE_REGEX, $pipeCols[0] . ': ' . $pipeCols[1])
                    && preg_match(self::CHAIR_ROLE_REGEX, $pipeCols[2] . ': ' . $pipeCols[3])) {
                    $headingText = $pendingHeading['name'] ?? '';
                    $headingTrace = $pendingHeading['trace'] ?? $this->makeTrace($lineObj);
                    $pendingHeading = null;
                    $pushCurrent();
                    $leftName = $headingText !== '' ? $headingText : ('Committee ' . (count($committees) + 1));
                    $rightName = 'Committee ' . (count($committees) + 2);
                    if ($headingText !== '' && preg_match('/^(.{8,75}?)\s+(?:\|\s*)?([A-Z].{8,75}?Committee:?)$/i', $headingText, $hm)) {
                        $leftName = $hm[1];
                        $rightName = $hm[2];
                    }
                    $leftCard = $makeCommittee($leftName, $headingTrace);
                    $rightCard = $makeCommittee($rightName, $headingTrace);
                    $this->processDualCardRow($line, $lineObj, $leftCard, $rightCard, $leftRole, $rightRole, $leftLabel, $rightLabel);
                    continue;
                }
            }

            // Role headers take precedence BEFORE pipe-table splitting (handles "Focal Person | Name", "TWG Head: Name", "Members | Name")
            if (preg_match(self::CHAIR_ROLE_REGEX, $line, $m)) {
                $rawLabel = trim($m[1]);
                $headingName = $pendingHeading['name'] ?? ('Committee ' . (count($committees) + ($currentCommittee ? 2 : 1)));
                $headingTrace = $pendingHeading['trace'] ?? $this->makeTrace($lineObj);
                $pendingHeading = null;
                $previousLineWasTableRow = false;

                if ($currentCommittee === null || $currentCommittee['chairperson']['name'] !== '' || ! empty($currentCommittee['members'])) {
                    $startCommittee($headingName, $headingTrace);
                } elseif ($headingName !== '' && str_starts_with($currentCommittee['name'], 'Committee ')) {
                    $currentCommittee['name'] = $this->cleanHeadingName($headingName);
                    $currentCommittee['source_trace'] = $headingTrace;
                }

                $currentRole = 'chair';
                $currentSourceRoleLabel = $rawLabel;
                $people = $this->splitPersonnelSegment($m[2]);
                foreach ($people as $pIdx => $person) {
                    if ($pIdx === 0 && $currentCommittee['chairperson']['name'] === '') {
                        $currentCommittee['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_chair');
                    } else {
                        $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                    }
                }
                continue;
            }

            // Role: Co-Chair / Vice-Chair / Assistant Chair / Co-Head / Deputy Lead
            if (preg_match(self::CO_CHAIR_ROLE_REGEX, $line, $m)) {
                $rawLabel = trim($m[1]);
                if ($currentCommittee === null) {
                    $startCommittee($pendingHeading['name'] ?? 'General Committee', $pendingHeading['trace'] ?? $this->makeTrace($lineObj));
                    $pendingHeading = null;
                }
                $previousLineWasTableRow = false;
                $currentRole = 'co_chair';
                $currentSourceRoleLabel = $rawLabel;
                foreach ($this->splitPersonnelSegment($m[2]) as $person) {
                    $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                }
                continue;
            }

            // Role: Members / Secretariat / TWG Member / Technical Staff / Support
            if (preg_match(self::MEMBER_ROLE_REGEX, $line, $m)) {
                $rawLabel = trim($m[1]);
                if ($currentCommittee === null) {
                    $startCommittee($pendingHeading['name'] ?? 'General Committee', $pendingHeading['trace'] ?? $this->makeTrace($lineObj));
                    $pendingHeading = null;
                }
                $previousLineWasTableRow = false;
                $currentRole = 'members';
                $currentSourceRoleLabel = $rawLabel;
                foreach ($this->splitPersonnelSegment($m[2]) as $person) {
                    $currentCommittee['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_member');
                }
                continue;
            }

            // Detect multi-column Committee table header (pipe or 3+ spaces aligned columns)
            $tableLine = $line;
            if (! str_contains($tableLine, '|') && substr_count(preg_replace('/\s{3,}/', ' | ', $tableLine) ?? $tableLine, '|') >= 1) {
                $spacedCols = preg_replace('/\s{3,}/', ' | ', $tableLine);
                if (is_string($spacedCols) && preg_match('/^(?:Committee|Cluster|Group|Unit|Criterion|Area|Office)\b.*\|.*(?:Chair|Head|Lead|Focal|In-?Charge|Members|TWG)/i', $spacedCols)) {
                    $tableLine = $spacedCols;
                }
            }

            if (str_contains($tableLine, '|') && preg_match('/^(?:Committee|Cluster|Group|Unit|Criterion|Area|Office)\b.*\|.*(?:Chair|Head|Lead|Focal|In-?Charge|Members|TWG)/i', $tableLine)) {
                $inCommitteeTable = true;
                $previousLineWasTableRow = false;
                $pendingHeading = null;
                continue;
            }

            // Handle tabular OCR rows (pipe-delimited OR 3+ space columns inside an active committee table)
            $candidatePipeLine = str_contains($line, '|')
                ? $line
                : ($inCommitteeTable && preg_match('/\s{3,}/', $line) ? (preg_replace('/\s{3,}/', ' | ', $line) ?? $line) : $line);

            if (str_contains($candidatePipeLine, '|')) {
                $handled = $this->processTablePipeLine(
                    $candidatePipeLine,
                    $lineObj,
                    $soNumber,
                    $deliverables,
                    $inCommitteeTable,
                    $previousLineWasTableRow,
                    $currentCommittee,
                    $currentRole,
                    $pushCurrent
                );
                if ($handled) {
                    $pendingHeading = null;
                    $previousLineWasTableRow = true;
                    continue;
                }
            }
            $previousLineWasTableRow = false;

            // Inline role annotation on a person line without a prefix header (e.g. "Dr. Maria Santos (TWG Head)" or "Juan Dela Cruz - Focal Person")
            if (preg_match('/^(.+?)\s*(?:\(|[-–—])\s*(Over-?all\s+Chair(?:person)?|Committee\s+(?:Chair(?:person)?|Head)|Co-?Chair(?:person)?|Vice[\s\-]?Chair|Assistant\s+(?:Chair|Head)|TWG\s+(?:Chair|Head|Lead|Member)|Cluster\s+(?:Lead|Head)|Unit\s+(?:Head|Lead)|Focal\s+Person|Point\s+Person|In-?Charge|Coordinator|Secretariat|Support\s+Staff|Facilitator|Moderator|Documentor|Documenter|Rapporteur|Chair(?:person)?|Head|Lead|Member)\s*\)?\s*$/i', $line, $inlineRole)) {
                if ($currentCommittee === null) {
                    $startCommittee($pendingHeading['name'] ?? 'General Committee', $pendingHeading['trace'] ?? $this->makeTrace($lineObj));
                    $pendingHeading = null;
                }
                $rawLabel = trim($inlineRole[2]);
                $person = $this->cleanPersonName($inlineRole[1]);
                if ($person !== '') {
                    $translated = $this->translateRoleLabel($rawLabel, 'committee_member');
                    if ($translated['role_slot'] === 'committee_co_chair' || $translated['role_slot'] === 'event_co_chair') {
                        $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                    } elseif ($translated['role_slot'] === 'committee_member') {
                        $currentCommittee['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_member');
                    } elseif ($currentCommittee['chairperson']['name'] === '') {
                        $currentCommittee['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_chair');
                    } else {
                        $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                    }
                    $currentRole = 'members';
                    $currentSourceRoleLabel = $rawLabel;
                    continue;
                }
            }

            // Wrapped short continuation of an open heading before Chair/Members starts (e.g. "... - formerly LIKHA" + "Dunong")
            if ($pendingHeading !== null && $currentRole === null && ! str_contains($line, '|')
                && ! $this->looksLikePersonName($line)
                && ! preg_match(self::CHAIR_ROLE_REGEX, $line)
                && ! preg_match(self::CO_CHAIR_ROLE_REGEX, $line)
                && ! preg_match(self::MEMBER_ROLE_REGEX, $line)
                && strlen($line) <= 50) {
                $pendingHeading['name'] = trim($pendingHeading['name'] . ' ' . $this->cleanHeadingName($line));
                continue;
            }

            // Wrapped surname/suffix continuation (e.g., "Engr. James Audrey Guian G." + "Roluna")
            if ($currentCommittee !== null && $currentRole !== null && $this->isContinuationOfLastPerson($currentCommittee, $currentRole, $line)) {
                $this->appendContinuationToLastPerson($currentCommittee, $currentRole, $line);
                continue;
            }

            // Committee Heading detection (with or without trailing colon, plus strict 1-line Chair lookahead)
            $isLookaheadHeading = $nextLineText !== ''
                && preg_match(self::CHAIR_ROLE_REGEX, $nextLineText)
                && ! preg_match(self::CHAIR_ROLE_REGEX, $line)
                && ! preg_match(self::CO_CHAIR_ROLE_REGEX, $line)
                && ! preg_match(self::MEMBER_ROLE_REGEX, $line)
                && ! $this->looksLikePersonName($line)
                && preg_match('/^[A-Z]/', $line)
                && ! preg_match('/[.;]\s*$/', $line)
                && ! preg_match('/\b(?:constitute|reconstituted|scheduled\s+on|following\s+functions|survey\s+visit|bachelor\s+of|master\s+of|doctor\s+of)\b/i', $line)
                && ! preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/iu', $line)
                && strlen($line) <= 110;

            if ($this->looksLikeCommitteeHeading($line, $currentRole, $currentCommittee) || $isLookaheadHeading) {
                if ($currentCommittee !== null
                    && ($currentCommittee['chairperson']['name'] !== '' || ! empty($currentCommittee['co_chairs']) || ! empty($currentCommittee['members']))) {
                    $pushCurrent();
                }
                $pendingHeading = [
                    'name' => $this->cleanHeadingName($line),
                    'trace' => $this->makeTrace($lineObj),
                    'explicit' => true,
                ];
                $currentRole = null;
                continue;
            }

            // If we have a pending explicit committee heading and see a plain person name without "Chair:" label,
            // auto-open the committee and assign roles gracefully (first person -> chair, subsequent -> members)!
            if ($pendingHeading !== null && $this->looksLikePersonName($line)) {
                $startCommittee($pendingHeading['name'], $pendingHeading['trace']);
                $pendingHeading = null;
                $people = $this->splitPersonnelSegment($line);
                if (! empty($people)) {
                    $currentCommittee['chairperson'] = $this->buildRoleEntry($people[0], $this->makeTrace($lineObj), 'Chairperson', 'committee_chair');
                    foreach (array_slice($people, 1) as $extra) {
                        $currentCommittee['members'][] = $this->buildRoleEntry($extra, $this->makeTrace($lineObj), 'Member', 'committee_member');
                    }
                    $currentRole = 'members';
                }
                continue;
            }

            // Continuation lines inside an active role block or plain person lines under an active committee
            if ($currentCommittee !== null && ($currentRole !== null || $this->looksLikePersonName($line))) {
                $effectiveRole = $currentRole ?? ($currentCommittee['chairperson']['name'] === '' ? 'chair' : 'members');
                foreach ($this->splitPersonnelSegment($line) as $person) {
                    if ($effectiveRole === 'chair') {
                        if ($currentCommittee['chairperson']['name'] === '') {
                            $currentCommittee['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $currentSourceRoleLabel ?: 'Chairperson', 'committee_chair');
                        } else {
                            $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $currentSourceRoleLabel ?: 'Co-Chair', 'committee_co_chair');
                        }
                    } elseif ($effectiveRole === 'co_chair') {
                        $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $currentSourceRoleLabel ?: 'Co-Chair', 'committee_co_chair');
                    } else {
                        $currentCommittee['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $currentSourceRoleLabel ?: 'Member', 'committee_member');
                    }
                }
                continue;
            }

            // Unclaimed short non-person heading candidate (ignore lowercase/sentence fragments & institution noise)
            if (! $this->looksLikePersonName($line)
                && ! preg_match('/^[a-z]/', $line)
                && ! preg_match('/[.;]\s*$/', $line)
                && ! preg_match('/\b(?:constitute|reconstituted|scheduled\s+on|following\s+functions|survey\s+visit|bachelor\s+of|master\s+of|doctor\s+of)\b/i', $line)
                && strlen($line) <= 110) {
                $pendingHeading = [
                    'name' => $this->cleanHeadingName($line),
                    'trace' => $this->makeTrace($lineObj),
                    'explicit' => false,
                ];
            }
        }

        $flushDualCards();
        $pushCurrent();

        return $committees;
    }

    /**
     * Detect & extract a single-team project-constitution layout ("Project Manager", "Project Leader",
     * "Project Staff [L2/L3]", "Project Members", "Project Support Staff") into ITASK's 1-Event + 1-Committee structure.
     *
     * @return array{overall_chair: array, event_co_chairs: array, chair: array, co_chairs: array, members: array, trace: ?array}|null
     */
    protected function extractProjectTeamStructure(array $cleanLines): ?array
    {
        if ($this->hasMultiProgramAreaHeaders($cleanLines)) {
            return null;
        }

        $managerRoleRegex = '/^(Project\s+Manager(?:\/Leader)?)\s*(?:[:\|\-]+\s*|\s+)(.*)$/i';
        $leaderRoleRegex = '/^(Project\s+Leader)\s*(?:[:\|\-]+\s*|\s+)(.*)$/i';
        $staffRoleRegex = '/^(Project\s+(?:Research\s+)?Staffs?(?:\s*(?:Level\s*\d+|L\d+))?)\s*(?:[:\|\-]+\s*|\s+)(.*)$/i';
        $memberRoleRegex = '/^(Project\s+Members?|Project\s+Support\s+Staffs?(?:\s*(?:Level\s*\d+|L\d+))?|Support\s+Staff(?:\s*(?:Level\s*\d+|L\d+))?|Faculty\s*\(Pro\s*Bono\))\s*(?:[:\|\-]+\s*|\s+)(.*)$/i';

        $hasManager = false;
        $hasLeader = false;
        $hasTeamRole = false;
        $functionalHeadings = [];
        $functionalChairs = 0;

        foreach ($cleanLines as $lineObj) {
            $t = $lineObj['text'];
            if ($t === '') {
                continue;
            }
            if ($this->isStopSectionLine($t)) {
                break;
            }
            if (preg_match('/\b(?:shall\s+be\s+entitled|deloading|honorarium|supersedes\s+other\s+orders)\b/i', $t)) {
                continue;
            }
            if (preg_match($managerRoleRegex, $t)) {
                $hasManager = true;
                continue;
            }
            if (preg_match($leaderRoleRegex, $t)) {
                $hasLeader = true;
                continue;
            }
            if (preg_match($staffRoleRegex, $t) || preg_match($memberRoleRegex, $t)) {
                $hasTeamRole = true;
                continue;
            }

            if (preg_match('/^(?:SUBJECT|RE)\s*[:\-|]/i', $t)
                || preg_match('/^(?:Pursuant|By\s+virtue|Whereas|The\s+following)\b/i', $t)) {
                continue;
            }

            if ($dual = $this->extractDualHeadingPair($t)) {
                $functionalHeadings[] = strtolower($dual[0]);
                $functionalHeadings[] = strtolower($dual[1]);
                continue;
            }

            if (preg_match(self::CHAIR_ROLE_REGEX, $t)) {
                $functionalChairs++;
                continue;
            }

            if ($this->looksLikeCommitteeHeading($t)
                && ! preg_match('/^(?:Project\s+Team(?:\s+Members)?|Team\s+Members?)\s*:?$/i', $t)) {
                $functionalHeadings[] = strtolower($this->cleanHeadingName($t));
            }
        }

        if ((! $hasManager && ! $hasLeader) || (! $hasTeamRole && ! ($hasManager && $hasLeader))) {
            return null;
        }

        if (count(array_unique(array_filter($functionalHeadings))) >= 2 || $functionalChairs >= 2) {
            return null;
        }

        $managers = [];
        $leaders = [];
        $staff = [];
        $rawMembers = [];
        $activeSlot = null; // 'manager' | 'leader' | 'staff' | 'member'
        $activeLabel = 'Project Member';
        $tableTrace = null;

        $pushRaw = static function (array &$bucket, string $name, ?array $trace, string $label): void {
            $bucket[] = ['name' => $name, 'trace' => $trace, 'label' => $label];
        };

        foreach ($cleanLines as $lineObj) {
            $line = $lineObj['text'];
            if ($line === '') {
                continue;
            }
            if ($this->isStopSectionLine($line)) {
                break;
            }
            if (preg_match('/\b(?:shall\s+be\s+entitled|deloading|honorarium|supersedes\s+other\s+orders)\b/i', $line)) {
                continue;
            }

            if (preg_match($managerRoleRegex, $line, $m)) {
                $tableTrace ??= $this->makeTrace($lineObj);
                $label = trim($m[1]);
                $activeLabel = $label;
                $activeSlot = 'manager';
                foreach ($this->splitPersonnelSegment($m[2]) as $p) {
                    $pushRaw($managers, $p, $this->makeTrace($lineObj), $label);
                }
                continue;
            }

            if (preg_match($leaderRoleRegex, $line, $m)) {
                $tableTrace ??= $this->makeTrace($lineObj);
                $label = trim($m[1]);
                $activeLabel = $label;
                $activeSlot = 'leader';
                foreach ($this->splitPersonnelSegment($m[2]) as $p) {
                    $pushRaw($leaders, $p, $this->makeTrace($lineObj), $label);
                }
                continue;
            }

            if (preg_match($staffRoleRegex, $line, $m)) {
                $tableTrace ??= $this->makeTrace($lineObj);
                $label = trim($m[1]);
                $activeLabel = $label;
                $activeSlot = 'staff';
                foreach ($this->splitPersonnelSegment($m[2]) as $p) {
                    $pushRaw($staff, $p, $this->makeTrace($lineObj), $label);
                }
                continue;
            }

            if (preg_match($memberRoleRegex, $line, $m)) {
                $tableTrace ??= $this->makeTrace($lineObj);
                $label = trim($m[1]);
                $activeLabel = $label;
                $activeSlot = 'member';
                foreach ($this->splitPersonnelSegment($m[2]) as $p) {
                    $pushRaw($rawMembers, $p, $this->makeTrace($lineObj), $label);
                }
                continue;
            }

            if ($activeSlot !== null) {
                $seg = trim(ltrim($line, "| \t"));
                if ($seg === '' || ! $this->looksLikePersonName($seg)) {
                    continue;
                }
                foreach ($this->splitPersonnelSegment($seg) as $p) {
                    if ($activeSlot === 'manager') {
                        $pushRaw($managers, $p, $this->makeTrace($lineObj), $activeLabel);
                    } elseif ($activeSlot === 'leader') {
                        $pushRaw($leaders, $p, $this->makeTrace($lineObj), $activeLabel);
                    } elseif ($activeSlot === 'staff') {
                        $pushRaw($staff, $p, $this->makeTrace($lineObj), $activeLabel);
                    } else {
                        $pushRaw($rawMembers, $p, $this->makeTrace($lineObj), $activeLabel);
                    }
                }
            }
        }

        if (empty($managers) && empty($leaders) && empty($staff) && empty($rawMembers)) {
            return null;
        }

        $personKey = fn (string $name): string => strtolower($this->normalizeName($name) ?: trim($name));
        $overallChair = $this->buildRoleEntry('', null, 'Overall Chair', 'overall_chair');
        $eventCoChairs = [];
        $committeeChair = null;
        $committeeCoChairs = [];
        $committeeMembers = [];

        $seenCommitteeKeys = [];
        $seenEventCoKeys = [];

        if (! empty($managers)) {
            // Project Manager -> Event Chairperson; Project Leader -> Committee Chair (+ Event Co-Chair)
            $primaryMgr = array_shift($managers);
            $overallChair = $this->buildRoleEntry($primaryMgr['name'], $primaryMgr['trace'], $primaryMgr['label'], 'overall_chair');
            $overallKey = $personKey($primaryMgr['name']);

            foreach ($managers as $extraMgr) {
                $k = $personKey($extraMgr['name']);
                if ($k !== '' && $k !== $overallKey && ! isset($seenEventCoKeys[$k])) {
                    $seenEventCoKeys[$k] = true;
                    $eventCoChairs[] = $this->buildRoleEntry($extraMgr['name'], $extraMgr['trace'], $extraMgr['label'], 'event_co_chair');
                }
            }

            if (! empty($leaders)) {
                $primaryLeader = array_shift($leaders);
                $leaderKey = $personKey($primaryLeader['name']);
                $committeeChair = $this->buildRoleEntry($primaryLeader['name'], $primaryLeader['trace'], $primaryLeader['label'], 'committee_chair');
                if ($leaderKey !== '') {
                    $seenCommitteeKeys[$leaderKey] = true;
                    if ($leaderKey !== $overallKey && ! isset($seenEventCoKeys[$leaderKey])) {
                        $seenEventCoKeys[$leaderKey] = true;
                        $eventCoChairs[] = $this->buildRoleEntry($primaryLeader['name'], $primaryLeader['trace'], $primaryLeader['label'], 'event_co_chair');
                    }
                }

                foreach ($leaders as $extraLeader) {
                    $k = $personKey($extraLeader['name']);
                    if ($k !== '' && $k !== $overallKey && ! isset($seenEventCoKeys[$k])) {
                        $seenEventCoKeys[$k] = true;
                        $eventCoChairs[] = $this->buildRoleEntry($extraLeader['name'], $extraLeader['trace'], $extraLeader['label'], 'event_co_chair');
                    }
                    if ($k !== '' && ! isset($seenCommitteeKeys[$k])) {
                        $seenCommitteeKeys[$k] = true;
                        $committeeCoChairs[] = $this->buildRoleEntry($extraLeader['name'], $extraLeader['trace'], $extraLeader['label'], 'committee_co_chair');
                    }
                }
            } else {
                // Fallback if Project Manager appears without a separate Project Leader row
                $committeeChair = $this->buildRoleEntry($primaryMgr['name'], $primaryMgr['trace'], $primaryMgr['label'], 'committee_chair');
                if ($overallKey !== '') {
                    $seenCommitteeKeys[$overallKey] = true;
                }
            }

            // Avoid adding Event Chairperson into subordinate committee roles if listed again
            if ($overallKey !== '' && $committeeChair !== null && $personKey($committeeChair['name']) !== $overallKey) {
                $seenCommitteeKeys[$overallKey] = true;
            }
        } else {
            // Only Project Leader is present -> Event Chairperson AND Committee Chair of "Project Team"
            $primaryLeader = array_shift($leaders);
            $overallChair = $this->buildRoleEntry($primaryLeader['name'], $primaryLeader['trace'], $primaryLeader['label'], 'overall_chair');
            $committeeChair = $this->buildRoleEntry($primaryLeader['name'], $primaryLeader['trace'], $primaryLeader['label'], 'committee_chair');
            $leaderKey = $personKey($primaryLeader['name']);
            if ($leaderKey !== '') {
                $seenCommitteeKeys[$leaderKey] = true;
            }

            foreach ($leaders as $extraLeader) {
                $k = $personKey($extraLeader['name']);
                if ($k !== '' && ! isset($seenCommitteeKeys[$k])) {
                    $seenCommitteeKeys[$k] = true;
                    $committeeCoChairs[] = $this->buildRoleEntry($extraLeader['name'], $extraLeader['trace'], $extraLeader['label'], 'committee_co_chair');
                }
            }
        }

        foreach ($staff as $s) {
            $k = $personKey($s['name']);
            if ($k === '' || isset($seenCommitteeKeys[$k])) {
                continue;
            }
            $seenCommitteeKeys[$k] = true;
            $committeeCoChairs[] = $this->buildRoleEntry($s['name'], $s['trace'], $s['label'], 'committee_co_chair');
        }

        foreach ($rawMembers as $mem) {
            $k = $personKey($mem['name']);
            if ($k === '' || isset($seenCommitteeKeys[$k])) {
                continue;
            }
            $seenCommitteeKeys[$k] = true;
            $committeeMembers[] = $this->buildRoleEntry($mem['name'], $mem['trace'], $mem['label'], 'committee_member');
        }

        return [
            'overall_chair' => $overallChair,
            'event_co_chairs' => $eventCoChairs,
            'chair' => $committeeChair ?? $this->buildRoleEntry('', null, 'Project Leader', 'committee_chair'),
            'co_chairs' => $committeeCoChairs,
            'members' => $committeeMembers,
            'trace' => $tableTrace,
        ];
    }

    /**
     * Parse research/project team constitution blocks ("Project Manager", "Project Leader", "Project Staff [L2/L3]", "Project Members", "Project Support Staff").
     */
    protected function parseProjectTeamConstitution(array $cleanLines, string $soNumber, array $deliverables, string $eventTitle = ''): ?array
    {
        $structured = $this->extractProjectTeamStructure($cleanLines);
        if ($structured === null) {
            return null;
        }

        return [[
            'name' => 'Project Team',
            'description' => "Project team constituted under {$soNumber}",
            'source_trace' => $structured['trace'],
            'chairperson' => $structured['chair'],
            'co_chairs' => $structured['co_chairs'],
            'members' => $structured['members'],
            'suggested_deliverables' => $deliverables,
            '_is_project_team' => true,
        ]];
    }

    /**
     * Parse administrative unit/college/laboratory designation tables without Chair/Member headers.
     */
    protected function parseUnitDesignationTable(array $cleanLines, string $soNumber, array $deliverables): ?array
    {
        foreach ($cleanLines as $lineObj) {
            $t = $lineObj['text'];
            if (preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/iu', $t)
                || preg_match(self::CHAIR_ROLE_REGEX, $t)
                || preg_match(self::CO_CHAIR_ROLE_REGEX, $t)
                || preg_match(self::MEMBER_ROLE_REGEX, $t)
                || preg_match('/^(?:Committee|Cluster|Group|Unit|Criterion|Area|Office)\b.*\|.*(?:Chair|Head|Lead|Focal|In-?Charge|Members|TWG)/i', $t)) {
                return null;
            }
        }

        $extractUnitAndPerson = function (string $line): ?array {
            $normalized = $line;
            if (! str_contains($normalized, '|')) {
                if (preg_match('/^(.+?)\s+(College\s+of\s+.+)$/i', $normalized, $m)) {
                    $normalized = trim($m[1]) . ' | ' . trim($m[2]);
                } elseif (preg_match('/^([A-Z][A-Za-z0-9\s,&\-\/]{2,60}?)\s+((?:Dr\.|Prof\.|Engr\.|For\.|Mr\.|Ms\.|Mrs\.|Atty\.|Hon\.)\s+.+)$/i', $normalized, $m)) {
                    $normalized = trim($m[1]) . ' | ' . trim($m[2]);
                } else {
                    return null;
                }
            }

            $cols = array_values(array_filter(array_map('trim', explode('|', $normalized)), fn (string $c) => $c !== ''));
            // Strip campus indicator column (e.g. "CSU-Butuan City", "CSU-Cabadbaran City")
            $cols = array_values(array_filter($cols, fn (string $c) => ! preg_match('/^CSU[\-\s]*(?:Butuan|Cabadbaran)\s*City$/i', $c)));

            if (count($cols) < 2) {
                return null;
            }

            if (count($cols) >= 3) {
                $personCandidate = $this->cleanPersonName($cols[count($cols) - 1]);
                $unitCandidate = $cols[count($cols) - 2];
                if ($personCandidate !== '' && $this->looksLikePersonName($personCandidate) && ! $this->looksLikePersonName($unitCandidate)) {
                    return ['unit' => $this->cleanHeadingName($unitCandidate), 'person' => $personCandidate];
                }
            }

            $left = $cols[0];
            $right = $cols[1];
            $leftClean = $this->cleanPersonName($left);
            $rightClean = $this->cleanPersonName($right);
            $leftIsPerson = $leftClean !== '' && $this->looksLikePersonName($leftClean);
            $rightIsPerson = $rightClean !== '' && $this->looksLikePersonName($rightClean);

            if ($rightIsPerson && ! $leftIsPerson && ! preg_match('/^(?:SUBJECT|RE|Special\s+Order|No\.?)\b/i', $left)) {
                return ['unit' => $this->cleanHeadingName($left), 'person' => $rightClean];
            }
            if ($leftIsPerson && ! $rightIsPerson && ! preg_match('/^(?:SUBJECT|RE|Special\s+Order|No\.?)\b/i', $right)) {
                return ['unit' => $this->cleanHeadingName($right), 'person' => $leftClean];
            }

            return null;
        };

        $candidates = [];
        foreach ($cleanLines as $idx => $lineObj) {
            if ($this->isStopSectionLine($lineObj['text'])) {
                break;
            }
            if ($pair = $extractUnitAndPerson($lineObj['text'])) {
                $candidates[] = ['idx' => $idx, 'line' => $lineObj, 'unit' => $pair['unit'], 'person' => $pair['person']];
            }
        }

        if (count($candidates) < 2) {
            return null;
        }

        $committees = [];
        foreach ($candidates as $cand) {
            if ($cand['unit'] === '' || $cand['person'] === '') {
                continue;
            }
            $committees[] = [
                'name' => $cand['unit'],
                'description' => "Unit designation under {$soNumber}",
                'source_trace' => $this->makeTrace($cand['line']),
                'chairperson' => $this->buildRoleEntry($cand['person'], $this->makeTrace($cand['line']), 'Designated Head', 'committee_chair'),
                'co_chairs' => [],
                'members' => [],
                'suggested_deliverables' => $deliverables,
            ];
        }

        return ! empty($committees) ? $committees : null;
    }

    /**
     * Parse prose-only individual or Officer-In-Charge (OIC) designations ("<Name> is hereby designated as <Role>").
     */
    protected function parseProseDesignations(array $bodyLines, string $soNumber, string $eventTitle, array $deliverables): ?array
    {
        $proseLines = [];
        foreach ($bodyLines as $lineObj) {
            $t = trim($lineObj['text']);
            if ($t === ''
                || preg_match('/^(?:Special\s*Order|No\.?\s*|[\x{2022}\*\-\.]*\s*(?:SUBJECT|RE)\b|January|February|March|April|May|June|July|August|September|October|November|December)\b/iu', $t)) {
                continue;
            }
            $proseLines[] = $t;
        }

        $proseText = preg_replace('/\s+/', ' ', implode(' ', $proseLines)) ?? '';
        $honorificLead = '(?:Dr\.|Prof\.|Engr\.|For\.|Atty\.|Hon\.|Dean|Dir\.|Instr\.|Asst\.|Assoc\.|Mr\.|Ms\.|Mrs\.)';
        $personToken = '(?:' . $honorificLead . '\s+[A-Z][A-Za-z\.\'\-]+(?:\s+[A-Za-z\.\'\-]+){1,5}|[A-Z]{2,}(?:\s+[A-Z]\.?)?(?:\s+[A-Z]{2,}){1,4})';

        $primaryName = '';
        $primaryRole = '';
        $primaryTrace = null;

        if (preg_match('/(' . $personToken . ')(?:\s*,\s*(?:Instructor|Associate\s+Professor|Assistant\s+Professor|Professor|Project\s+Staff|University|Dean|Director|Faculty)[^,]*)?\s*,?\s+(?:is|are)\s+hereby\s+(?:designated|appointed|assigned)\s+as\s+(?:the\s+)?([^\.,;]{3,120})/i', $proseText, $m)) {
            $candidate = $this->cleanPersonName($m[1]);
            if ($candidate !== '' && $this->looksLikePersonName($candidate)) {
                $primaryName = $candidate;
                $primaryRole = trim(preg_replace('/\s+(?:effective|to\s+ensure|in\s+addition|on\s+top).*$/i', '', $m[2]) ?? $m[2]);
                $primaryTrace = $this->findLineContaining($bodyLines, $candidate);
            }
        }

        // Backup from SUBJECT line ("DESIGNATION OF <NAME> AS <ROLE>") when OCR garbles the body paragraph
        if ($primaryName === '' && preg_match('/Designation\s+of\s+(' . $personToken . ')\s+as\s+(.{3,100})/i', $eventTitle, $sm)) {
            $candidate = $this->cleanPersonName($sm[1]);
            if ($candidate !== '' && $this->looksLikePersonName($candidate)) {
                $primaryName = $candidate;
                $primaryRole = trim($sm[2]);
                $primaryTrace = $this->findLineContaining($bodyLines, $candidate);
            }
        }

        if ($primaryName === '') {
            return null;
        }

        $coChairs = [];
        if (preg_match('/In\s+the\s+absence\s+of\s+[^,]{3,80}?,\s*(' . $personToken . ')\s+shall\s+(?:be|act\s+as)\s+(?:the\s+)?(Alternate\s+(?:OIC|Officer[\-\s]+In[\-\s]+Charge)[^\.,;]{0,60})/i', $proseText, $am)) {
            $altName = $this->cleanPersonName($am[1]);
            if ($altName !== '' && $this->looksLikePersonName($altName)) {
                $altRole = trim(preg_replace('/\s+and\s+shall.*$/i', '', $am[2]) ?? $am[2]);
                $coChairs[] = $this->buildRoleEntry($altName, $this->findLineContaining($bodyLines, $altName), $altRole ?: 'Alternate OIC', 'committee_co_chair');
            }
        }

        $roleLabel = $primaryRole !== '' ? Str::limit($primaryRole, 80, '') : 'Designated Officer';
        $committeeName = $roleLabel;

        return [
            'overall_chair' => $this->buildRoleEntry($primaryName, $primaryTrace, $roleLabel, 'overall_chair'),
            'committees' => [[
                'name' => $committeeName,
                'description' => "Designation issued under {$soNumber}",
                'source_trace' => $primaryTrace,
                'chairperson' => $this->buildRoleEntry($primaryName, $primaryTrace, $roleLabel, 'committee_chair'),
                'co_chairs' => $coChairs,
                'members' => [],
                'suggested_deliverables' => $deliverables,
            ]],
        ];
    }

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
        if (! $this->hasMultiProgramAreaHeaders($cleanLines)) {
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

            // Append wrapped program title continuation or parenthesized acronym onto next line (e.g. "(BSEMC)")
            if ($justOpenedTeam
                && ! preg_match('/^(?:Functions|Area|Program\s+Chair|Chair|Co-?Chair)\b/i', $line)
                && preg_match('/\([A-Z0-9\-]{2,12}\)\s*$/', $line)) {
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

            // Program Chair / Co-Chair rows (works with "|", ":", or whitespace separator)
            if (preg_match('/^(Program\s+Chair(?:person)?s?|Chair(?:person)?s?)\s*(?:[:\|]\s*|\s+)(.+)$/i', $line, $cm)) {
                foreach ($this->splitPersonnelSegment($cm[2]) as $idx => $person) {
                    if ($idx === 0 && $currentProg['chairperson']['name'] === '') {
                        $currentProg['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), trim($cm[1]), 'committee_chair');
                    } else {
                        $currentProg['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), trim($cm[1]), 'committee_co_chair');
                    }
                }
                continue;
            }

            if (preg_match('/^(Co-?Chair(?:person)?s?)\s*(?:[:\|]\s*|\s+)(.+)$/i', $line, $ccm)) {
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
                // Handle rows where OCR missed the column gap (e.g. "Laboratory Equipment Mr. Ronnel O. Cacho")
                $openArea($areaSplit[1], $lineObj);
                $personSeg = $areaSplit[2];
            } elseif (! ($lineObj['right_col'] ?? false)
                && ! $this->looksLikePersonName($line)
                && ! preg_match('/^(?:Program\s+Chair|Chair|Co-?Chair|Functions|Area|Team\s+Members|Overall)\b/i', $line)
                && ! preg_match('/[.;,]\s*$/', $line)
                && ! preg_match('/\b(?:University|Republic|Philippines|President|College|Department)\b/i', $line)
                && preg_match('/^[A-Z][A-Za-z0-9\s\-\/&]{2,42}$/u', $line)) {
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

    /**
     * Parse multi-section bordered Area tables ("AREA | MEMBERS" with section headers like COMPLIANCE REPORT / NARRATIVE REPORT)
     * where Column 2 Chairperson lines may OCR slightly above vertically-centered Column 1 Area names.
     */
    protected function parseBorderedReportAreaCommittees(array $cleanLines, string $soNumber, array $deliverables): ?array
    {
        $hasAreaHeader = false;
        $hasColTableHeader = false;
        $numberedAreas = 0;
        foreach ($cleanLines as $lineObj) {
            $t = $lineObj['text'];
            if (preg_match('/^(?:AREA|CRITERION|CRITERIA)\s*\|\s*(?:MEMBERS?|TASK\s*FORCE)\b/i', $t)) {
                $hasAreaHeader = true;
                $hasColTableHeader = true;
            } elseif (preg_match('/^(?:COMPLIANCE|NARRATIVE)\s+REPORT\b/i', $t)) {
                $hasAreaHeader = true;
            }
            if (! $lineObj['right_col'] && preg_match('/^\d+\.\s+[A-Za-z]/', $t)) {
                $numberedAreas++;
            }
        }

        if (! $hasAreaHeader || $numberedAreas < 2) {
            return null;
        }

        $committees = [];
        $current = null;
        $currentRole = 'members';
        $sectionPrefix = '';
        $tableStarted = ! $hasColTableHeader;
        $pendingRoles = ['chair' => null, 'co_chairs' => [], 'members' => [], 'open_role' => null];

        $flushCurrent = function () use (&$committees, &$current): void {
            if ($current !== null) {
                $committees[] = $current;
                $current = null;
            }
        };

        $openAreaCommittee = function (string $areaLabel, ?array $trace) use (&$current, &$currentRole, &$pendingRoles, &$sectionPrefix, $soNumber, $deliverables, $flushCurrent): void {
            $flushCurrent();
            $cleanArea = trim($areaLabel, " \t:-");
            $fullName = $sectionPrefix !== '' ? "{$sectionPrefix} - {$cleanArea}" : $cleanArea;

            $current = [
                'name' => $fullName,
                'description' => "Committee formed under {$soNumber}",
                'source_trace' => $trace,
                'chairperson' => $pendingRoles['chair'] ?? $this->buildRoleEntry('', null, 'Chairperson', 'committee_chair'),
                'co_chairs' => $pendingRoles['co_chairs'],
                'members' => $pendingRoles['members'],
                'suggested_deliverables' => $deliverables,
            ];
            $currentRole = $pendingRoles['open_role'] ?? 'members';
            $pendingRoles = ['chair' => null, 'co_chairs' => [], 'members' => [], 'open_role' => null];
        };

        $applyCol2Segment = function (string $seg, array $lineObj, bool $forceBufferNext = false) use (&$current, &$currentRole, &$pendingRoles): void {
            $seg = trim($seg);
            if ($seg === '') {
                return;
            }

            if (preg_match(self::CHAIR_ROLE_REGEX, $seg, $cm)) {
                $rawLabel = trim($cm[1]);
                $people = $this->splitPersonnelSegment($cm[2]);
                $needNextRow = $forceBufferNext || $current === null || $current['chairperson']['name'] !== '';
                if ($needNextRow) {
                    if (! empty($people)) {
                        $pendingRoles['chair'] = $this->buildRoleEntry($people[0], $this->makeTrace($lineObj), $rawLabel, 'committee_chair');
                        foreach (array_slice($people, 1) as $p) {
                            $pendingRoles['co_chairs'][] = $this->buildRoleEntry($p, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                        }
                    }
                    $pendingRoles['open_role'] = 'chair';
                } elseif (! empty($people)) {
                    $current['chairperson'] = $this->buildRoleEntry($people[0], $this->makeTrace($lineObj), $rawLabel, 'committee_chair');
                    foreach (array_slice($people, 1) as $p) {
                        $current['co_chairs'][] = $this->buildRoleEntry($p, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                    }
                    $currentRole = 'members';
                }

                return;
            }

            if (preg_match(self::CO_CHAIR_ROLE_REGEX, $seg, $ccm)) {
                $rawLabel = trim($ccm[1]);
                $people = $this->splitPersonnelSegment($ccm[2]);
                if ($pendingRoles['chair'] !== null && $current !== null && $current['chairperson']['name'] !== '') {
                    $pendingRoles['open_role'] = 'co_chairs';
                    foreach ($people as $p) {
                        $pendingRoles['co_chairs'][] = $this->buildRoleEntry($p, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                    }

                    return;
                }
                if ($current !== null) {
                    $currentRole = 'co_chairs';
                    foreach ($people as $p) {
                        $current['co_chairs'][] = $this->buildRoleEntry($p, $this->makeTrace($lineObj), $rawLabel, 'committee_co_chair');
                    }
                }

                return;
            }

            // Look for inline "Members:" following another line or standalone
            if (preg_match('/^(Members?|Committee\s+Members?)\s*:\s*(.*)$/i', $seg, $mm)) {
                $rawLabel = trim($mm[1]);
                $rest = trim($mm[2]);
                if ($forceBufferNext && $current === null) {
                    $pendingRoles['open_role'] = 'members';
                } elseif ($pendingRoles['chair'] !== null && $current !== null && $current['chairperson']['name'] !== '') {
                    // Belongs to the pending next row ("Chairperson: Mr. X" followed by empty "Members:" above "1. Research")
                    $pendingRoles['open_role'] = 'members';
                    if ($rest !== '') {
                        foreach ($this->splitPersonnelSegment($rest) as $p) {
                            $pendingRoles['members'][] = $this->buildRoleEntry($p, $this->makeTrace($lineObj), $rawLabel, 'committee_member');
                        }
                    }

                    return;
                }
                $currentRole = 'members';
                if ($rest !== '' && $current !== null) {
                    foreach ($this->splitPersonnelSegment($rest) as $p) {
                        $current['members'][] = $this->buildRoleEntry($p, $this->makeTrace($lineObj), $rawLabel, 'committee_member');
                    }
                }

                return;
            }

            if ($current !== null) {
                $roleSlot = $currentRole === 'co_chairs' ? 'committee_co_chair' : 'committee_member';
                $roleLabel = $currentRole === 'co_chairs' ? 'Co-Chair' : 'Member';
                $targetKey = $currentRole === 'co_chairs' ? 'co_chairs' : 'members';
                foreach ($this->splitPersonnelSegment($seg) as $p) {
                    $current[$targetKey][] = $this->buildRoleEntry($p, $this->makeTrace($lineObj), $roleLabel, $roleSlot);
                }
            }
        };

        foreach ($cleanLines as $lineObj) {
            $line = $lineObj['text'];
            if ($line === '' || $this->isStopSectionLine($line)) {
                if ($this->isStopSectionLine($line)) {
                    break;
                }
                continue;
            }

            if (preg_match('/^((?:COMPLIANCE|NARRATIVE|TECHNICAL)\s+REPORT)\b(?:\s*\([^)]+\))?$/i', $line, $sm)) {
                $flushCurrent();
                $pendingRoles = ['chair' => null, 'co_chairs' => [], 'members' => [], 'open_role' => null];
                $sectionPrefix = ucwords(strtolower($sm[1]));
                $tableStarted = true;
                continue;
            }

            if (preg_match('/^(?:AREA|CRITERION|CRITERIA)\s*\|\s*(?:MEMBERS?|TASK\s*FORCE)\b/i', $line)) {
                $tableStarted = true;
                continue;
            }

            if (! $tableStarted) {
                continue;
            }

            if (preg_match('/^(?:Special\s*Order|No\.|SUBJECT|In\s+(?:view\s+of|preparation)|Survey\s+Visit|hereby\s+reconstituted)/i', $line)) {
                continue;
            }

            // Recover missing OCR pipe before inline Col-2 role labels ("2. Staff Development Tradition Chairperson: ...")
            $normalizedRowLine = $line;
            if (! str_contains($normalizedRowLine, '|') && ! ($lineObj['right_col'] ?? false)
                && preg_match('/^([A-Z0-9].{2,80}?)\s+((?:Chair(?:person)?s?|Co-?Chair(?:person)?s?|Members?)\s*:\s*.+)$/i', $normalizedRowLine, $rowSplit)) {
                $normalizedRowLine = trim($rowSplit[1]) . '  |  ' . trim($rowSplit[2]);
            }

            if (str_contains($normalizedRowLine, '|')) {
                $cols = array_values(array_filter(array_map('trim', explode('|', $normalizedRowLine)), fn ($c) => $c !== ''));
                $left = $cols[0] ?? '';
                $right = implode(' | ', array_slice($cols, 1));

                $isNewUnnumberedHeading = ! ($lineObj['right_col'] ?? false)
                    && $left !== ''
                    && ! preg_match(self::CHAIR_ROLE_REGEX, $left)
                    && ! preg_match(self::CO_CHAIR_ROLE_REGEX, $left)
                    && ! preg_match(self::MEMBER_ROLE_REGEX, $left)
                    && ! $this->looksLikePersonName($left)
                    && ($pendingRoles['chair'] !== null || $current === null || preg_match(self::CHAIR_ROLE_REGEX, $right));

                if (preg_match('/^\d+\.\s+[A-Za-z]/', $left) || $isNewUnnumberedHeading) {
                    $openAreaCommittee($left, $this->makeTrace($lineObj));
                    $applyCol2Segment($right, $lineObj);
                    continue;
                }

                // Continuation of Area name in Col 1 + Role/Member in Col 2 (e.g., "Involvement | Member: Ms. Pitao" or "Quality | Co-Chairs: ...")
                if ($current !== null && ! $lineObj['right_col'] && $left !== ''
                    && ! preg_match(self::CHAIR_ROLE_REGEX, $left)
                    && ! preg_match(self::CO_CHAIR_ROLE_REGEX, $left)
                    && ! preg_match(self::MEMBER_ROLE_REGEX, $left)
                    && ! $this->looksLikePersonName($left)
                    && $right !== '') {
                    $current['name'] = trim($current['name'] . ' ' . $left);
                    $applyCol2Segment($right, $lineObj);
                    continue;
                }
            }

            if (! $lineObj['right_col'] && preg_match('/^\d+\.\s+([A-Za-z].+)$/', $normalizedRowLine, $am)) {
                // Handle OCR line merging Area title + inline "Members: Person" (e.g., "5. Well-developed Planning Process Members: Dr. X")
                if (preg_match('/^(\d+\.\s+.+?)\s+(Members?\s*:\s*.+)$/i', $normalizedRowLine, $inlineMix)) {
                    $openAreaCommittee($inlineMix[1], $this->makeTrace($lineObj));
                    $applyCol2Segment($inlineMix[2], $lineObj);
                } else {
                    $openAreaCommittee($normalizedRowLine, $this->makeTrace($lineObj));
                }
                continue;
            }

            $applyCol2Segment($normalizedRowLine, $lineObj);
        }

        $flushCurrent();

        return ! empty($committees) ? $committees : null;
    }

    /**
     * Split two side-by-side committee headings on the same horizontal OCR row.
     *
     * @return array{0: string, 1: string}|null
     */
    protected function extractDualHeadingPair(string $line): ?array
    {
        if (str_contains($line, '|')) {
            $cols = array_values(array_filter(array_map('trim', explode('|', $line)), fn ($c) => $c !== ''));
            if (count($cols) === 2
                && ! preg_match(self::CHAIR_ROLE_REGEX, $cols[0])
                && ! preg_match(self::CO_CHAIR_ROLE_REGEX, $cols[0])
                && ! preg_match(self::MEMBER_ROLE_REGEX, $cols[0])
                && ! preg_match(self::CHAIR_ROLE_REGEX, $cols[1])
                && ! preg_match(self::CO_CHAIR_ROLE_REGEX, $cols[1])
                && ! preg_match(self::MEMBER_ROLE_REGEX, $cols[1])
                && ! preg_match('/^(?:Committee\s+Members?|Conference\s+Evaluation|CSU\s+Security\s+Services|General\s+Services\s+Staff|Members?)$/i', $cols[0])
                && ! preg_match('/^(?:Committee\s+Members?|Conference\s+Evaluation|CSU\s+Security\s+Services|General\s+Services\s+Staff|Members?)$/i', $cols[1])
                && ! $this->looksLikePersonName($cols[0])
                && ! $this->looksLikePersonName($cols[1])
                && (preg_match('/\bCommittees?:?$/i', $cols[0]) || str_ends_with($cols[0], ':') || preg_match('/\bCommittees?:?$/i', $cols[1]) || str_ends_with($cols[1], ':'))
                && strlen($cols[0]) <= 80
                && strlen($cols[1]) <= 80) {
                return [$cols[0], $cols[1]];
            }

            return null;
        }

        if (preg_match('/^(.{8,75}?\bCommittees?:?)\s+([A-Z].{8,75}?\bCommittees?:?)$/i', $line, $m)) {
            return [$m[1], $m[2]];
        }

        return null;
    }

    /**
     * Route a row in dual-column committee card mode into Left and/or Right committee cards.
     */
    protected function processDualCardRow(
        string $line,
        array $lineObj,
        array &$leftCard,
        array &$rightCard,
        ?string &$leftRole,
        ?string &$rightRole,
        string &$leftLabel,
        string &$rightLabel
    ): void {
        if ($lineObj['right_col']) {
            $this->applyCardSegment($rightCard, $rightRole, $rightLabel, $line, $lineObj);

            return;
        }

        if (! str_contains($line, '|')) {
            $this->applyCardSegment($leftCard, $leftRole, $leftLabel, $line, $lineObj);

            return;
        }

        $cols = array_values(array_filter(array_map('trim', explode('|', $line)), fn ($c) => $c !== ''));
        if (empty($cols)) {
            return;
        }

        $isRoleToken = fn (string $c): bool => (bool) (preg_match('/^(?:Over-?all\s+Chair|Chair(?:person)?s?|Co-?Chair(?:person)?s?|Members?|Member|Tarpaulin(?:\s+Members?)?|Stage\s+Decoration(?:\s+Members?)?)$/i', $c)
            || preg_match(self::CHAIR_ROLE_REGEX, $c)
            || preg_match(self::CO_CHAIR_ROLE_REGEX, $c)
            || preg_match(self::MEMBER_ROLE_REGEX, $c));

        if (count($cols) >= 4) {
            $leftSeg = $cols[0] . ': ' . $cols[1];
            $rightSeg = $cols[2] . ': ' . implode(' | ', array_slice($cols, 3));
            $this->applyCardSegment($leftCard, $leftRole, $leftLabel, $leftSeg, $lineObj);
            $this->applyCardSegment($rightCard, $rightRole, $rightLabel, $rightSeg, $lineObj);

            return;
        }

        if (count($cols) === 3) {
            if ($isRoleToken($cols[0]) && ! $isRoleToken($cols[1])) {
                $this->applyCardSegment($leftCard, $leftRole, $leftLabel, $cols[0] . ': ' . $cols[1], $lineObj);
                $this->applyCardSegment($rightCard, $rightRole, $rightLabel, $cols[2], $lineObj);
            } else {
                $this->applyCardSegment($leftCard, $leftRole, $leftLabel, $cols[0], $lineObj);
                $this->applyCardSegment($rightCard, $rightRole, $rightLabel, $cols[1] . ': ' . $cols[2], $lineObj);
            }

            return;
        }

        if (count($cols) === 2) {
            if ($isRoleToken($cols[0]) && ! $isRoleToken($cols[1])) {
                $this->applyCardSegment($leftCard, $leftRole, $leftLabel, $cols[0] . ': ' . $cols[1], $lineObj);
            } else {
                $this->applyCardSegment($leftCard, $leftRole, $leftLabel, $cols[0], $lineObj);
                $this->applyCardSegment($rightCard, $rightRole, $rightLabel, $cols[1], $lineObj);
            }
        } else {
            $this->applyCardSegment($leftCard, $leftRole, $leftLabel, $cols[0], $lineObj);
        }
    }

    protected function applyCardSegment(array &$card, ?string &$role, string &$sourceLabel, string $segment, array $lineObj): void
    {
        $seg = trim($segment);
        if ($seg === '' || preg_match('/^Stage$/i', $seg)) {
            return;
        }

        // Normalize wrapped "Decoration • Mr. X" as Stage Decoration member
        $seg = preg_replace('/^Decoration\s*[:\-\x{2022}]?\s*/iu', 'Stage Decoration: ', $seg) ?? $seg;

        if (preg_match(self::CHAIR_ROLE_REGEX, $seg, $m)) {
            $role = 'chair';
            $sourceLabel = trim($m[1]);
            foreach ($this->splitPersonnelSegment($m[2]) as $pIdx => $person) {
                if ($pIdx === 0 && $card['chairperson']['name'] === '') {
                    $card['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $sourceLabel, 'committee_chair');
                } else {
                    $card['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $sourceLabel, 'committee_co_chair');
                }
            }

            return;
        }

        if (preg_match(self::CO_CHAIR_ROLE_REGEX, $seg, $m)) {
            $role = 'co_chair';
            $sourceLabel = trim($m[1]);
            foreach ($this->splitPersonnelSegment($m[2]) as $person) {
                $card['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $sourceLabel, 'committee_co_chair');
            }

            return;
        }

        if (preg_match(self::MEMBER_ROLE_REGEX, $seg, $m)) {
            $role = 'members';
            $sourceLabel = trim($m[1]);
            foreach ($this->splitPersonnelSegment($m[2]) as $person) {
                $card['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $sourceLabel, 'committee_member');
            }

            return;
        }

        if ($this->isContinuationOfLastPerson($card, $role ?? 'members', $seg)) {
            $this->appendContinuationToLastPerson($card, $role ?? 'members', $seg);

            return;
        }

        $effective = $role ?? ($card['chairperson']['name'] === '' ? 'chair' : 'members');
        foreach ($this->splitPersonnelSegment($seg) as $person) {
            if ($effective === 'chair' && $card['chairperson']['name'] === '') {
                $card['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $sourceLabel ?: 'Chair', 'committee_chair');
                $effective = 'members';
            } elseif ($effective === 'co_chair') {
                $card['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $sourceLabel ?: 'Co-Chair', 'committee_co_chair');
            } else {
                $card['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $sourceLabel ?: 'Member', 'committee_member');
            }
        }
    }

    protected function isContinuationOfLastPerson(array $committee, ?string $role, string $line): bool
    {
        if ($role === null) {
            return false;
        }
        $trimmed = trim($line);
        if ($trimmed === '' || str_contains($trimmed, '|') || preg_match('/^(?:Dr|Prof|Engr|Mr|Ms|Mrs|Atty|Hon|Dean|Instr|Asst|Assoc)\b/i', $trimmed)) {
            return false;
        }
        if (! preg_match('/^[A-Z][a-zA-Z\'\-\.]{1,28}(?:\s+(?:Jr\.?|Sr\.?|II|III|IV|Ph\.?D\.?|Ed\.?D\.?))?$/', $trimmed)) {
            return false;
        }

        $list = $role === 'co_chair' ? $committee['co_chairs'] : $committee['members'];
        if (empty($list)) {
            return false;
        }
        $last = end($list)['name'] ?? '';

        return (bool) preg_match('/\s+[A-Z]\.$/', $last);
    }

    protected function appendContinuationToLastPerson(array &$committee, string $role, string $line): void
    {
        $key = $role === 'co_chair' ? 'co_chairs' : 'members';
        $idx = count($committee[$key]) - 1;
        if ($idx >= 0) {
            $committee[$key][$idx]['name'] = trim($committee[$key][$idx]['name'] . ' ' . trim($line));
        }
    }

    /**
     * Process a pipe-delimited OCR table row (3-column new row, 2-column continuation/co-chair, or embedded person heading).
     */
    protected function processTablePipeLine(
        string $line,
        array $lineObj,
        string $soNumber,
        array $deliverables,
        bool $inCommitteeTable,
        bool $previousLineWasTableRow,
        ?array &$currentCommittee,
        ?string &$currentRole,
        callable $pushCurrent
    ): bool {
        $cols = array_values(array_filter(array_map('trim', explode('|', $line)), fn ($c) => $c !== ''));
        if (count($cols) < 2) {
            return false;
        }

        // Ignore table header rows (also handles custom columns like Focal Person | TWG Members | Secretariat)
        if (preg_match('/^(?:Committee|Cluster|Group|Unit|Criterion|Area|Office|Role|Designation|Chair)/i', $cols[0])
            && preg_match('/^(?:Chair|Head|Lead|Focal|In-?Charge|Name|Personnel|Members|TWG|Secretariat|Support)/i', $cols[1])) {
            return true;
        }

        // Case 0: Designation/Role table row ("TWG Head | Dr. Roland P. Abao" or "Secretariat | Juan Dela Cruz")
        if (count($cols) === 2 && (preg_match(self::CHAIR_ROLE_REGEX, $cols[0] . ': ' . $cols[1]) || preg_match(self::CO_CHAIR_ROLE_REGEX, $cols[0] . ': ' . $cols[1]) || preg_match(self::MEMBER_ROLE_REGEX, $cols[0] . ': ' . $cols[1]))) {
            if ($currentCommittee === null) {
                $currentCommittee = [
                    'name' => 'General Committee',
                    'description' => "Committee formed under {$soNumber}",
                    'source_trace' => $this->makeTrace($lineObj),
                    'chairperson' => $this->buildRoleEntry('', null, 'Committee Chair', 'committee_chair'),
                    'co_chairs' => [],
                    'members' => [],
                    'suggested_deliverables' => $deliverables,
                ];
            }
            $translated = $this->translateRoleLabel($cols[0], 'committee_member');
            $people = $this->splitPersonnelSegment($cols[1]);
            foreach ($people as $pIdx => $person) {
                if ($translated['role_slot'] === 'committee_chair' || $translated['role_slot'] === 'overall_chair') {
                    if ($pIdx === 0 && $currentCommittee['chairperson']['name'] === '') {
                        $currentCommittee['chairperson'] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $cols[0], 'committee_chair');
                    } else {
                        $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $cols[0], 'committee_co_chair');
                    }
                } elseif ($translated['role_slot'] === 'committee_co_chair' || $translated['role_slot'] === 'event_co_chair') {
                    $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $cols[0], 'committee_co_chair');
                } else {
                    $currentCommittee['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $cols[0], 'committee_member');
                }
            }
            $currentRole = 'members';

            return true;
        }

        // Case 1: Column 0 is itself a bullet or person name
        // In explicit 3-column Committee tables ("Committee | Chairperson(s) | Members"), col 0 is Co-Chair and col 1+ are Members.
        // In plain 2-column member lists (not a Committee table), BOTH columns are Members!
        $col0Clean = $this->cleanPersonName($cols[0]);
        $col0StartsBullet = (bool) preg_match('/^[\x{2022}\-\*]/u', trim($cols[0]));
        if ($currentCommittee !== null && ($col0StartsBullet || ($col0Clean !== '' && $this->looksLikePersonName($col0Clean)))) {
            if ($inCommitteeTable) {
                foreach ($this->splitPersonnelSegment($cols[0]) as $person) {
                    $currentCommittee['co_chairs'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), 'Table Co-Lead', 'committee_co_chair');
                }
            } else {
                foreach ($this->splitPersonnelSegment($cols[0]) as $person) {
                    $currentCommittee['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), 'Member', 'committee_member');
                }
            }
            foreach (array_slice($cols, 1) as $restCol) {
                foreach ($this->splitPersonnelSegment($restCol) as $person) {
                    $currentCommittee['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), $inCommitteeTable ? 'Table Member' : 'Member', 'committee_member');
                }
            }
            $currentRole = 'members';

            return true;
        }

        // Case 2: 2-column continuation wrapping previous committee name (e.g. "PEO and Student" + "Outcomes | • Dr. X")
        if (count($cols) === 2
            && $currentCommittee !== null
            && $previousLineWasTableRow
            && (preg_match('/(?:and|&|Additional|of|for)$/i', $currentCommittee['name']) || preg_match('/^[\x{2022}\-\*]/u', $cols[1]))
            && ! preg_match('/^(?:Students|Facilities|Services|Programs|Logistics|Registration|Finance|Secretariat)\b/i', $cols[0])) {
            $currentCommittee['name'] = trim($currentCommittee['name'] . ' ' . $this->cleanHeadingName($cols[0]));
            foreach ($this->splitPersonnelSegment($cols[1]) as $person) {
                $currentCommittee['members'][] = $this->buildRoleEntry($person, $this->makeTrace($lineObj), 'Table Member', 'committee_member');
            }
            $currentRole = 'members';

            return true;
        }

        // Case 3: Split col 0 if OCR merged Committee Name + Title Person (e.g. "Industry-Academe Linkage Prof. X")
        $commName = $cols[0];
        $chairPeople = $this->splitPersonnelSegment($cols[1]);
        $memberPeople = isset($cols[2]) ? $this->splitPersonnelSegment($cols[2]) : [];

        if (preg_match('/^(.+?)\s+((?:Dr\.|Prof\.|Engr\.|Mr\.|Ms\.|Mrs\.|Atty\.|Hon\.|Dean)\s+.+)$/i', $cols[0], $splitEmbed)) {
            $commName = trim($splitEmbed[1]);
            $memberPeople = array_merge($chairPeople, $memberPeople);
            $chairPeople = $this->splitPersonnelSegment($splitEmbed[2]);
        }

        if (empty($chairPeople) && empty($memberPeople)) {
            return false;
        }

        $pushCurrent();
        $currentCommittee = [
            'name' => $this->cleanHeadingName($commName),
            'description' => "Committee formed under {$soNumber}",
            'source_trace' => $this->makeTrace($lineObj),
            'chairperson' => $this->buildRoleEntry($chairPeople[0] ?? '', $this->makeTrace($lineObj), 'Table Lead', 'committee_chair'),
            'co_chairs' => array_map(fn ($p) => $this->buildRoleEntry($p, $this->makeTrace($lineObj), 'Table Co-Lead', 'committee_co_chair'), array_slice($chairPeople, 1)),
            'members' => array_map(fn ($p) => $this->buildRoleEntry($p, $this->makeTrace($lineObj), 'Table Member', 'committee_member'), $memberPeople),
            'suggested_deliverables' => $deliverables,
        ];
        $currentRole = 'members';

        return true;
    }

    protected function isStopSectionLine(string $line): bool
    {
        if (preg_match('/^Functions\s*\|\s*Name\b/i', $line)) {
            return false;
        }

        if (preg_match('/(?:COMMITTEE|DESIGNATION|EXPECTED)\s+DELIVERABLES\b/i', $line)
            || preg_match('/\bINDICATORS\s*(?:\|\s*)?TARGETS?\b/i', $line)
            || preg_match('/^(?:As|The)\s+(?:the\s+)?(?:CCIS|Overall|Task\s+Force).*?(?:Chairperson|Member)\b/i', $line)) {
            return true;
        }

        return (bool) preg_match('/^(?:(?:[IVXLCDM]+|Ill|\d+)\.\s*)?(?:DELIVERABLES\s*:?|DUTIES\s+AND\s+RESPONSIBILITIES|FUNCTIONS\s*:?|TERMS\s+OF\s+REFERENCE|INDICATORS\s+(?:AND\s+)?TARGETS|The\s+said\s+Committees\s+shall\s+discharge)|^(?:As\s+(?:the\s+)?[A-Z0-9][A-Za-z0-9\s,&\-\/]+,\s+(?:he|she|they|the\s+assigned)\b|As\s+such,\s+(?:he|she|they)\s+shall\b|These\s+designations\s+are\s+on\s+top\b|This\s+order\s+(?:takes\s+effect|supersedes)|For\s+(?:your\s+)?information(?:,\s*guidance)?\s+and\s+compliance)/i', $line);
    }

    protected function looksLikePersonName(string $line): bool
    {
        $trimmed = trim($line);
        if ($trimmed === '' || str_ends_with($trimmed, ':')) {
            return false;
        }

        // Reject symbol-prefixed or OCR seal/border garbage lines
        if (preg_match('/[\$ß§Æ«»~]|^[•\-\*\$ß]{2,}|^[^A-Za-z\x{2022}\-\*\s]/u', $trimmed)) {
            return false;
        }

        $trimmedNoBullet = trim((string) (preg_replace('/^[\x{2022}\-\*\s.:]+/u', '', $trimmed) ?? $trimmed), " \t\n\r\0\x0B_");
        if ($trimmedNoBullet === '') {
            return false;
        }

        // Common academic/honorific prefixes strongly indicate a person unless line contains institutional boilerplate
        $hasHonorific = (bool) preg_match('/^(?:Dr\.?|Prof\.?|Engr\.?|For\.?|Mr\.?|Ms\.?|Mrs\.?|Atty\.?|Hon\.?|Dean|Dir\.?|Instr\.?|Asst\.?|Assi\.?|Assoc\.?|Rev\.?|Fr\.?|Arch\.?)\s+/i', $trimmedNoBullet);

        // Reject known non-person document phrases, letterhead, seals & institutions
        if (preg_match('/\b(?:Republic\s+of|Repub[liI]ic|Caraga\s+State|University|Office\s+of\s+the|Ampayon|Butuan\s+City|Philippines|Bagong\s+Pilipinas|Bacong|SOCOTEC|ISO\s*9001|PAB|Competence|Service|Uprightness|Uptightness|Deliverables?|Indicators?|Targets?|Conference|Summit|Symposium|Colloquium|Committee|Sub-?Committee|Criterion|Task\s+Force|Working\s+Group|Secretariat|Preparation|Documentation|Logistics|Registration|Finance|Ways\s+and\s+Means|Invitation|Program|Hospitality|Physical|Ushering|Certificates|Security|Evaluation|Publicity|Media|Technical|Food|Awards|Outcomes|Requirements|Facilities|Support|Improvement|Compliance\s+Report|Narrative\s+Report|Overall\s+Organizing|Bachelor\s+of|Proponent|Main\s+Campus|Cabadbaran\s+Campus|Officer[\-\s]+In[\-\s]+Charge|Subject)\b/i', $trimmedNoBullet)) {
            return false;
        }

        if ($hasHonorific) {
            return true;
        }

        // Reject academic unit / department / laboratory / discipline headings lacking honorifics
        if (preg_match('/\b(?:College|Department|Campus|Laboratory|Laboratories|Unit|Center|Centre|Institute|School|Sciences?|Engineering|Technology|Education|Management|Administration|Agriculture|Forestry|Economics|Accountancy|Humanities|Mathematics|Physics|Chemistry|Biology|Psychology|Sociology|Geology|Tourism|Hospitality|Industrial|Electronics|Electrical|Mechanical|Civil|Mining|Geodetic|Environmental|Agroforestry|Information|Computing|Business|Teacher|Studies|Order|Resolution|January|February|March|April|May|June|July|August|September|October|November|December)\b/i', $trimmedNoBullet)) {
            return false;
        }

        $trimmedNoSuffix = trim((string) (preg_replace('/,\s*(?:Jr\.?|Sr\.?|II|III|IV|Ph\.?D\.?|D\.?I\.?T\.?|Ed\.?D\.?|M\.?Sc\.?|M\.?S\.?|M\.?A\.?|MSIT|MIT|MBA|MPA|MEng|M\.?Eng\.?|D\.?Eng\.?|CPA|LPT|PECE|ECE|PME)\.?\s*$/i', '', $trimmedNoBullet) ?? $trimmedNoBullet));

        // "SURNAME, Firstname M." or "Firstname M. Lastname" (2 to 5 capitalized words, no numbers)
        if (! preg_match('/\d/', $trimmedNoSuffix) && preg_match('/^(?:[A-Z][a-zA-Z\'\-]+,\s+[A-Z][a-zA-Z\.\'\-\s]+|(?:[A-Z][a-zA-Z\'\-]+\s+){1,4}(?:[A-Z]\.?\s+)?[A-Z][a-zA-Z\'\-]+)$/u', $trimmedNoSuffix)) {
            return true;
        }

        return false;
    }

    protected function looksLikeCommitteeHeading(string $line, ?string $currentRole = null, ?array $currentCommittee = null): bool
    {
        if (preg_match('/^[a-z]/', $line)
            || preg_match('/[\$ß§Æ«»]|^[•\-\*]{2,}/u', $line)
            || preg_match('/^(?:The\s+following\b|In\s+(?:view|preparation|connection|exigency|line)\b|By\s+virtue\s+of\b|Subject\s+to\s+the\b|As\s+recommended\b|Working\s+Committees\s+for\b)/i', $line)
            || preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/iu', $line)
            || preg_match('/\b(?:shall\s+discharge|constitute\s+the|constituted\s+as\s+follows|reconstituted\s+as\s+follows|following\s+functions|accreditation\s+standards|benchmark\s+statements)\b/i', $line)) {
            return false;
        }

        if ($this->looksLikePersonName($line)) {
            return false;
        }

        if (preg_match(self::CHAIR_ROLE_REGEX, $line)
            || preg_match(self::CO_CHAIR_ROLE_REGEX, $line)
            || preg_match(self::MEMBER_ROLE_REGEX, $line)) {
            return false;
        }

        if (preg_match('/^(?:Criterion\s+\d+|Area\s+\d+|Committee\s+on\b|(?:COMPLIANCE|NARRATIVE)\s+REPORT\b|\d+(?:st|nd|rd|th)\s+[A-Za-z]|\d+[.)]\s+[A-Za-z]|[IVXLCDM]+\.\s+[A-Za-z]|[A-Z]\.\s+[A-Za-z])/i', $line)) {
            return strlen($line) <= 130 && ! preg_match('/[.;]\s*$/', $line);
        }

        if (preg_match('/\b(?:Committee|Sub-?Committee|Working\s+Group|Task\s+Force|Secretariat|Team|Unit|Cluster|Conference|Summit|Symposium|Colloquium|Convention|Geo-STEMS|HuESSCon|CISCon|ICARES|B2C)\b/i', $line)
            && ! preg_match('/^(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d+/i', $line)
            && strlen($line) <= 130) {
            return true;
        }

        if (str_ends_with($line, ':')
            && preg_match('/^[A-Z0-9]/', $line)
            && ! preg_match('/\b(?:scheduled\s+on|constitute|constituted|reconstituted|following|hereby|pursuant)\b/i', $line)
            && strlen($line) <= 95) {
            return true;
        }

        return false;
    }

    protected function cleanHeadingName(string $raw): string
    {
        $clean = trim($raw, " \t\n\r\0\x0B:-");
        $clean = preg_replace('/^(?:[A-Z]|\d+|[IVXLCDM]+)[.)]\s+/i', '', $clean) ?? $clean;

        return trim($clean);
    }

    /**
     * Extract any titled/named personnel lines when no explicit committee structure is present.
     *
     * @return array<int, array{name: string, source_trace: array|null}>
     */
    protected function extractUnstructuredPersonnel(array $cleanLines): array
    {
        $people = [];
        $seen = [];

        foreach ($cleanLines as $lineObj) {
            $line = $lineObj['text'];
            if (preg_match('/^(?:Dr\.|Prof\.|Engr\.|For\.|Atty\.|Hon\.|Mr\.|Ms\.|Mrs\.|Dean|Instr\.|Asst\.|Assoc\.)\s+.+/i', $line)) {
                foreach ($this->splitPersonnelSegment($line) as $name) {
                    $key = strtolower($name);
                    if (! isset($seen[$key])) {
                        $seen[$key] = true;
                        $people[] = ['name' => $name, 'source_trace' => $this->makeTrace($lineObj)];
                    }
                }
            }
        }

        return $people;
    }

    /**
     * Extract deliverables from Deliverables / Duties / Functions / Indicators blocks with trace.
     */
    protected function parseDeliverablesFromLines(array $cleanLines): array
    {
        return $this->parseDeliverableBundles($cleanLines)['all'];
    }

    /**
     * Extract deliverables grouped by section/designation header so each committee gets its exact indicators
     * while preserving complete multi-line indicator text across vertically centered targets.
     *
     * @return array{all: array<int, array>, sections: array<int, array{scope: string, is_shared: bool, is_generic: bool, items: array}>}
     */
    protected function parseDeliverableBundles(array $cleanLines): array
    {
        $inBlock = false;
        $inIndicatorTable = false;
        $sections = [];
        $activeSecIdx = null;
        $collectScopeLines = 0;
        $current = null;
        $lastAppended = '';

        $startSection = function (string $initialScope) use (&$sections, &$activeSecIdx, &$collectScopeLines): void {
            $sections[] = [
                'scope' => trim($initialScope),
                'is_shared' => false,
                'is_generic' => false,
                'items' => [],
            ];
            $activeSecIdx = count($sections) - 1;
            $collectScopeLines = 2;
        };

        $isTargetValue = static fn (string $val): bool => (bool) preg_match('/^(?:100%|80%|\d{1,3}%?)$/', trim($val));

        $pushCurrent = function () use (&$sections, &$activeSecIdx, &$current, &$lastAppended): void {
            if ($current === null) {
                return;
            }
            $title = trim(preg_replace('/\s+/', ' ', $current['title']) ?? $current['title']);
            // Clean inline target artifacts only when isolated inside wrapped lines (preserve as fallback target if empty)
            if (preg_match('/\s+\b(100%|80%)\b/', $title, $inlineTargetMatch)) {
                if (empty($current['target'])) {
                    $current['target'] = $inlineTargetMatch[1];
                }
                $title = trim(preg_replace('/\s+\b(?:100%|80%)\b/', '', $title) ?? $title);
            }
            if ($title !== '' && strlen($title) >= 4 && ! preg_match('/^(?:INDICATORS|TARGET|100%|\d+)$/i', $title)) {
                $targetPrefix = trim((string) ($current['target'] ?? ''));
                if ($targetPrefix !== '' && ! preg_match('/^' . preg_quote($targetPrefix, '/') . '\b/i', $title)) {
                    $title = "{$targetPrefix} {$title}";
                }
                unset($current['target']);
                $current['title'] = $title;
                if ($activeSecIdx === null) {
                    $sections[] = ['scope' => '', 'is_shared' => false, 'is_generic' => true, 'items' => []];
                    $activeSecIdx = count($sections) - 1;
                }
                $sections[$activeSecIdx]['items'][] = $current;
            }
            $current = null;
            $lastAppended = '';
        };

        $seenIndicatorsHeader = false;
        $hasTwoColRowsInBlock = false;
        foreach ($cleanLines as $scanLineObj) {
            if (str_contains($scanLineObj['text'], '|') || ($scanLineObj['right_col'] ?? false)) {
                $hasTwoColRowsInBlock = true;
                break;
            }
        }

        foreach ($cleanLines as $lineIdx => $lineObj) {
            $line = $lineObj['text'];
            if ($line === '') {
                continue;
            }
            $nextLineText = $cleanLines[$lineIdx + 1]['text'] ?? '';

            // Detect start of a scoped DELIVERABLES / DESIGNATION DELIVERABLES / Project Staffs DELIVERABLES table
            $deliverableHeaderPattern = '(?:(?:COMMITTEE|DESIGNATION|EXPECTED|PROJECT\s+(?:TEAM|MANAGER|LEADER|STAFFS?(?:\s*(?:LEVEL\s*\d+|L\d+))?|MEMBERS?|SUPPORT\s+STAFF))\s+DELIVERABLES|[A-Z][A-Za-z0-9\s\/,\-\(\)&]{1,40}\s+DELIVERABLES)';
            $isNamedDeliverablesHeading = (bool) preg_match('/(?:COMMITTEE|DESIGNATION|EXPECTED|PROJECT\s+(?:TEAM|MANAGER|LEADER|STAFFS?(?:\s*(?:LEVEL\s*\d+|L\d+))?|MEMBERS?|SUPPORT\s+STAFF))\s+DELIVERABLES\b/i', $line)
                || (bool) preg_match('/^(?:(?:[IVXLCDM]+|Ill|\d+)\.\s*)?DELIVERABLES(?:\s*:|\s*$)/', $line)
                || (bool) preg_match('/(?:^|\|\s*)[A-Za-z][A-Za-z0-9\s\/,\-\(\)&]{1,50}\s+DELIVERABLES\s*:?\s*(?:\|\s*TARGETS?)?$/', $line);

            if ($isNamedDeliverablesHeading) {
                $pushCurrent();
                $inBlock = true;
                if (str_contains($line, '|') || ($lineObj['right_col'] ?? false) || $hasTwoColRowsInBlock) {
                    $inIndicatorTable = true;
                }
                $leftHeader = trim((string) preg_replace('/\s*\|\s*' . $deliverableHeaderPattern . '.*$/i', '', $line));
                if (($lineObj['right_col'] ?? false) || (strcasecmp($leftHeader, $line) === 0 && stripos($line, 'DELIVERABLES') !== false)) {
                    $leftHeader = (! ($lineObj['right_col'] ?? false) && str_contains($line, '|'))
                        ? trim(explode('|', $line)[0])
                        : '';
                }
                $startSection(str_replace('  |  ', ' ', $leftHeader));
                continue;
            }

            if (! $inBlock && preg_match('/^(?:(?:[IVXLCDM]+|Ill|\d+)\.\s*)?(?:DUTIES\s+AND\s+RESPONSIBILITIES|FUNCTIONS|TERMS\s+OF\s+REFERENCE|INDICATORS\s+(?:AND\s+)?TARGETS)\b/i', $line)) {
                $inBlock = true;
                if (preg_match('/INDICATORS\s*\|\s*TARGET/i', $line) || $hasTwoColRowsInBlock) {
                    $inIndicatorTable = true;
                }
                $startSection($line);
                continue;
            }

            if (! $inBlock) {
                continue;
            }

            if (preg_match('/^(?:These\s+designations\s+are\s+on\s+top\b|This\s+order\s+(?:supersedes|takes\s+effect)|For\s+(?:your\s+)?information(?:,\s*guidance)?\s+and\s+compliance|Approved\s*:)/i', $line)) {
                break;
            }

            // Capture wrapped left-column designation/committee name lines immediately after a section trigger
            if ($collectScopeLines > 0 && $activeSecIdx !== null) {
                $leftPart = (! ($lineObj['right_col'] ?? false))
                    ? trim(str_contains($line, '|') ? explode('|', $line)[0] : $line)
                    : '';
                if ($leftPart !== ''
                    && ! preg_match('/^(?:INDICATORS|TARGET|\d+[.)]\s+)/i', $leftPart)) {
                    $sections[$activeSecIdx]['scope'] = trim($sections[$activeSecIdx]['scope'] . ' ' . $leftPart);
                    $collectScopeLines--;
                    if (preg_match('/(?:functions\s*:|Chairperson\s*:|Member\/?\s*s\s*:)$/i', $leftPart)) {
                        $collectScopeLines = 0;
                    }
                } else {
                    $collectScopeLines = 0;
                }
            }

            if (preg_match('/^(?:INDICATORS(?:\s*(?:\|\s*)?TARGETS?)?|TARGETS?)$/i', $line)) {
                $seenIndicatorsHeader = true;
                if (! $inIndicatorTable) {
                    $pushCurrent();
                    if (str_contains($line, '|') && $hasTwoColRowsInBlock) {
                        $inIndicatorTable = true;
                    }
                }
                continue;
            }

            // Never close an open multi-line indicator just because its vertically-centered Target value sits on its own row;
            // capture that standalone Target value for the active indicator instead.
            if ($isTargetValue($line)) {
                if ($inIndicatorTable) {
                    if ($current !== null && empty($current['target'])) {
                        $current['target'] = trim($line);
                    }
                } else {
                    $pushCurrent();
                }
                continue;
            }

            // In 2-column "Duties | INDICATORS | TARGET" tables, isolate the indicator column and capture any TARGET cell
            $candidateText = $line;
            $rowTarget = null;
            $kpiStarterRegex = '/^(?:No\.?\s+of|Number\s+of|Percentage\s+(?:of|compliance\b)|Rate\s+of|Completion\s+(?:rate|status)|Progress\s+reports?|Submission\s+of|Draft\s+of|Count\s+of)\b/i';
            if ($inIndicatorTable) {
                if (preg_match('/\bINDICATORS\s*(?:\|\s*)?TARGETS?\b/i', $line) || strcasecmp(trim($line), 's') === 0) {
                    $pushCurrent();
                    continue;
                }
                if ($lineObj['right_col'] ?? false) {
                    $parts = array_values(array_filter(array_map('trim', explode('|', $line)), fn ($c) => $c !== ''));
                    $filteredParts = [];
                    foreach ($parts as $c) {
                        if ($isTargetValue($c)) {
                            $rowTarget = $c;
                        } else {
                            $filteredParts[] = $c;
                        }
                    }
                    $candidateText = implode(' ', $filteredParts);
                } elseif (str_contains($line, '|')) {
                    $parts = array_map('trim', explode('|', $line));
                    $rescuedLeadingNumber = null;
                    $rescuedKpiTail = null;
                    if (preg_match('/[A-Za-z,;]\s+(\d{1,2}[.,)])\s*$/', $parts[0] ?? '', $numTail)) {
                        $rescuedLeadingNumber = $numTail[1];
                    } elseif (preg_match('/[.!?]\s+((?:No\.?\s+of|Number\s+of|Percentage\s+(?:of|compliance\b)|Rate\s+of|Completion\s+(?:rate|status)|Progress\s+reports?|Submission\s+of|Draft\s+of|Count\s+of)\b.+)$/i', $parts[0] ?? '', $kpiTail)) {
                        $rescuedKpiTail = trim($kpiTail[1]);
                    }
                    $rightParts = array_slice($parts, 1);
                    if (count($parts) >= 3
                        && preg_match('/^\d+[.,)]?$/', $parts[0])
                        && ! preg_match('/^(?:\d+[.,)]\s+|No\.?\s+of|Number\s+of|Percentage|Rate\s+of|Completion|Progress|Submission|Draft|Count)/i', $parts[1])) {
                        $rightParts = array_slice($parts, 2);
                    }
                    $filteredRight = [];
                    foreach ($rightParts as $c) {
                        if ($c === '') {
                            continue;
                        }
                        if ($isTargetValue($c)) {
                            $rowTarget = $c;
                        } else {
                            $filteredRight[] = $c;
                        }
                    }
                    // Preserve indicator item numeral or sentence-split KPI start when WinRT OCR merged left prose before '|'
                    if ($rescuedLeadingNumber !== null && ! empty($filteredRight) && ! preg_match('/^\d+[.,)]\s*/', $filteredRight[0])) {
                        $filteredRight[0] = $rescuedLeadingNumber . ' ' . $filteredRight[0];
                    } elseif ($rescuedKpiTail !== null && empty($filteredRight)) {
                        $filteredRight[] = $rescuedKpiTail;
                    }
                    // If justified left-column text produced extra pipes, jump directly to any numbered indicator segment
                    foreach ($filteredRight as $rpIdx => $rp) {
                        if (preg_match('/^\d+[.,)]\s+[A-Za-z]/', $rp)) {
                            $filteredRight = array_slice($filteredRight, $rpIdx);
                            break;
                        }
                    }
                    $candidateText = implode(' ', $filteredRight);
                } else {
                    // Recover wrapped indicator tail when a duty sentence ends cleanly right before a KPI phrase on an unpiped row
                    if (preg_match('/[.!?]\s+((?:No\.?\s+of|Number\s+of|Percentage\s+(?:of|compliance\b)|Rate\s+of|Completion\s+(?:rate|status)|Progress\s+reports?|Submission\s+of|Draft\s+of|Count\s+of)\b.+)$/i', $line, $unpipedKpi)) {
                        $candidateText = trim($unpipedKpi[1]);
                    } else {
                        // Left-column duty/function prose -> ignore in indicator-table mode
                        continue;
                    }
                }

                $candidateText = trim($candidateText);
                if ($candidateText === '') {
                    if ($rowTarget !== null && $current !== null && empty($current['target'])) {
                        $current['target'] = $rowTarget;
                    }
                    continue;
                }

                // Handle OCR vertical offset where bare "2." / "1." lands on the row below the first line of the indicator
                if (preg_match('/^\d+[.)]$/', $candidateText)) {
                    if ($current !== null
                        && $lastAppended !== ''
                        && ! preg_match('/^\d+[.)]/', $lastAppended)
                        && preg_match($kpiStarterRegex, $lastAppended)) {
                        $trimmedBase = trim((string) substr($current['title'], 0, max(0, strlen($current['title']) - strlen($lastAppended))));
                        $current['title'] = $trimmedBase;
                        $seed = $lastAppended;
                        $pushCurrent();
                        $current = [
                            'title' => trim($seed),
                            'target' => $rowTarget,
                            'description' => '',
                            'selected' => true,
                            'source_trace' => $this->makeTrace($lineObj),
                        ];
                        $lastAppended = trim($seed);
                    }
                    continue;
                }
            } elseif (preg_match('/^(?:As\s+(?:the\s+)?[A-Z0-9].{3,100},|The\s+(?:CCIS|said)\b)/i', $line)) {
                $pushCurrent();
                continue;
            }

            $stripTrailingTarget = static function (string $text) use (&$rowTarget, $inIndicatorTable, $seenIndicatorsHeader): string {
                if (preg_match('/\s+(?:\|\s*)?(\d{1,3}%)\s*$/', $text, $tm)) {
                    $rowTarget ??= $tm[1];

                    return trim((string) preg_replace('/\s+(?:\|\s*)?\d{1,3}%\s*$/', '', $text));
                }
                if ($inIndicatorTable && preg_match('/(?:[.!?])\s+(?:\|\s*)?(\d{1,3})\s*$/', $text, $tm)) {
                    $rowTarget ??= $tm[1];

                    return trim((string) preg_replace('/\s+(?:\|\s*)?\d{1,3}\s*$/', '', $text));
                }
                if (($inIndicatorTable || $seenIndicatorsHeader)
                    && preg_match('/^(?!.*\b(?:No\.?|Area|Level|Criterion|Phase|Part|Step|Table|Annex|Figure|Form|Batch|Cluster|Section|Article|Rule|CY|FY)\s+\d+\s*$).*[A-Za-z\)]\s+(?:\|\s*)?(100|[1-9]?\d)\s*$/', $text, $tm)) {
                    $rowTarget ??= $tm[1];

                    return trim((string) preg_replace('/\s+(?:\|\s*)?(?:100|[1-9]?\d)\s*$/', '', $text));
                }

                return trim($text);
            };

            // Numbered/bulleted deliverable start (supports OCR "." or "," after numeral, e.g. "2, Percentage...")
            if (preg_match('/^(?:(\d+)[.,)\s]|[\x{2022}\-\*])\s*(.+)$/u', $candidateText, $m)) {
                $pushCurrent();
                $cleanTitle = $stripTrailingTarget(trim($m[2]));
                $current = [
                    'title' => $cleanTitle,
                    'target' => $rowTarget,
                    'description' => '',
                    'selected' => true,
                    'source_trace' => $this->makeTrace($lineObj),
                ];
                $lastAppended = $cleanTitle;
            } elseif ($inIndicatorTable
                && ($current === null || ! empty($current['target']))
                && preg_match($kpiStarterRegex, $candidateText)) {
                $pushCurrent();
                $cleanTitle = $stripTrailingTarget($candidateText);
                $current = [
                    'title' => $cleanTitle,
                    'target' => $rowTarget,
                    'description' => '',
                    'selected' => true,
                    'source_trace' => $this->makeTrace($lineObj),
                ];
                $lastAppended = $cleanTitle;
            } elseif ($current !== null) {
                $extra = $stripTrailingTarget($candidateText);
                if ($rowTarget !== null && empty($current['target'])) {
                    $current['target'] = $rowTarget;
                }
                if ($extra !== '') {
                    $current['title'] = trim($current['title'] . ' ' . $extra);
                    $lastAppended = $extra;
                }
            }
        }

        $pushCurrent();

        // Deduplicate within each section and classify shared / generic vs committee-specific sections
        $allUnique = [];
        $seenAll = [];
        foreach ($sections as &$sec) {
            $secUnique = [];
            $seenSec = [];
            foreach ($sec['items'] as $item) {
                $key = strtolower(preg_replace('/[^a-z0-9]+/i', '', $item['title']) ?? $item['title']);
                if ($key !== '' && ! isset($seenSec[$key])) {
                    $seenSec[$key] = true;
                    $secUnique[] = $item;
                    if (! isset($seenAll[$key])) {
                        $seenAll[$key] = true;
                        $allUnique[] = $item;
                    }
                }
            }
            $sec['items'] = $secUnique;
            $scope = trim($sec['scope']);
            $hasSpecificDomain = (bool) preg_match('/\b(?:Compliance|Narrative|Technical|Venue|Hall|Finance|Procurement|Accommodation|Transportation|Stage|Decoration|Tarpaulin|Reception|Ushers|Multimedia|Social\s+Media|Documentation|Registration|Certificate|Certificates|Leis|Tokens|Plaques|Food|Evaluation|Peace|Order|International|Engagement|Resource|Sponsorship|Cultural|Performances|Subconference|Secretariat|Programs?|Invitations?|Awards?|Website|Steering|Organizing)\b/i', $scope);

            if (! $hasSpecificDomain && preg_match('/\b(?:Member\s*\/?\s*s|Members?|Project\s+Support\s+Staff)\b/i', $scope)) {
                $sec['is_shared'] = true;
            } elseif ($scope === ''
                || preg_match('/^(?:EXPECTED\s+DELIVERABLES|DUTIES\s+AND\s+RESPONSIBILITIES|DELIVERABLES|TERMS\s+OF\s+REFERENCE|INDICATORS)/i', $scope)
                || (! $hasSpecificDomain && preg_match('/\b(?:Overall\s+Chair|Overall\s+Co-?chair|Program\s+Chair|Project\s+Manager|Project\s+Leader|Project\s+Staffs?)\b/i', $scope))) {
                $sec['is_generic'] = true;
            }
        }
        unset($sec);

        $sections = array_values(array_filter($sections, fn ($s) => ! empty($s['items'])));
        $finalAll = ! empty($allUnique) ? $allUnique : $this->getDefaultDeliverables();

        return [
            'all' => $finalAll,
            'sections' => $sections,
        ];
    }

    /**
     * Attribute section-specific and shared deliverables accurately to each committee.
     *
     * @param  array<int, array>  $committees
     * @param  array<int, array{scope: string, is_shared: bool, is_generic: bool, items: array}>  $sections
     * @param  array<int, array>  $allDeliverables
     * @return array<int, array>
     */
    protected function assignDeliverablesToCommittees(array $committees, array $sections, array $allDeliverables): array
    {
        if (count($committees) === 1) {
            $committees[0]['suggested_deliverables'] = ! empty($allDeliverables) ? $allDeliverables : $this->getDefaultDeliverables();

            return $committees;
        }

        if (empty($sections) || count($sections) === 1 && ($sections[0]['is_generic'] ?? false)) {
            return $committees;
        }

        $tokenize = function (string $text): array {
            $norm = strtolower(str_replace(
                ['hall', 'usherette', 'usherettes', 'kits', 'tokens', 'invitations', 'programs', 'certificates', 'performances', 'reviews'],
                ['venue', 'usher', 'usher', 'kit', 'token', 'invitation', 'program', 'certificate', 'performance', 'review'],
                $text
            ));
            $words = preg_split('/[^a-z0-9]+/', $norm) ?: [];
            $stop = [
                'as', 'the', 'of', 'and', 'for', 'in', 'on', 'to', 'by', 'with', 'shall', 'discharge',
                'following', 'functions', 'assigned', 'person', 'committee', 'committees', 'task', 'force',
                'chairperson', 'chair', 'member', 'members', 'deliverables', 'designation', 'report',
                'ccis', 'accreditation', 'expected', 'he', 'she', 'they',
            ];

            return array_values(array_unique(array_filter(
                $words,
                fn (string $w) => strlen($w) >= 3 && ! in_array($w, $stop, true) && ! ctype_digit($w)
            )));
        };

        $sharedItems = [];
        $genericItems = [];
        $specificSections = [];
        foreach ($sections as $sec) {
            if ($sec['is_shared']) {
                $sharedItems = array_merge($sharedItems, $sec['items']);
            } elseif ($sec['is_generic']) {
                $genericItems = array_merge($genericItems, $sec['items']);
            } else {
                $sec['tokens'] = $tokenize($sec['scope']);
                $specificSections[] = $sec;
            }
        }

        if (empty($specificSections)) {
            return $committees;
        }

        foreach ($committees as &$committee) {
            $cName = (string) ($committee['name'] ?? '');
            $cTokens = $tokenize($cName);
            $matchedItems = [];
            $bestScore = 0;

            foreach ($specificSections as $sec) {
                $scope = $sec['scope'];
                $score = 0;

                // Report section pairing (Compliance Report vs Narrative Report)
                if (stripos($scope, 'Compliance Report') !== false) {
                    if (stripos($cName, 'Compliance Report') !== false) {
                        $score = 100;
                    } else {
                        continue;
                    }
                } elseif (stripos($scope, 'Narrative Report') !== false) {
                    if (stripos($cName, 'Narrative Report') !== false) {
                        $score = 100;
                    } else {
                        continue;
                    }
                } elseif (stripos($scope, 'Subconference') !== false) {
                    if (preg_match('/\b(?:Conference|Sub-?conference|Symposium|Colloquium|ICARES|HuESSCon|CISCon|Geo-STEMS|B2C)\b/i', $cName)) {
                        $score = 100;
                    } else {
                        continue;
                    }
                } else {
                    $overlap = count(array_intersect($cTokens, $sec['tokens']));
                    $minLen = min(count($cTokens), count($sec['tokens']));
                    $requiredOverlap = $minLen <= 1 ? 1 : 2;
                    if ($overlap >= $requiredOverlap) {
                        $score = $overlap * 10 - abs(count($cTokens) - count($sec['tokens']));
                    }
                }

                if ($score > 0) {
                    if ($score > $bestScore) {
                        $bestScore = $score;
                        $matchedItems = $sec['items'];
                    } elseif ($score === $bestScore) {
                        $matchedItems = array_merge($matchedItems, $sec['items']);
                    }
                }
            }

            $combined = ! empty($matchedItems)
                ? array_merge($matchedItems, $sharedItems)
                : (! empty($sharedItems) || ! empty($genericItems)
                    ? array_merge($sharedItems, $genericItems)
                    : (count($specificSections) >= 2 ? $this->getDefaultDeliverables() : $allDeliverables));

            $unique = [];
            $seen = [];
            foreach ($combined as $item) {
                $key = strtolower(preg_replace('/[^a-z0-9]+/i', '', $item['title']) ?? $item['title']);
                if ($key !== '' && ! isset($seen[$key])) {
                    $seen[$key] = true;
                    $unique[] = $item;
                }
            }

            $committee['suggested_deliverables'] = ! empty($unique) ? $unique : $allDeliverables;
        }
        unset($committee);

        return $committees;
    }

    /**
     * Optional local Ollama JSON extraction when heuristic parsing fails, collapses, or needs disambiguation.
     */
    protected function tryOllamaStructuredExtraction(
        string $cleanedText,
        array $indexedLines,
        array $preExtractedDeliverables = [],
        string $heuristicOverallChair = '',
        array $heuristicEventCoChairs = []
    ): ?array {
        if (app()->runningUnitTests() && ! config('services.ollama.allow_in_tests', false)) {
            return null;
        }

        $host = rtrim((string) config('services.ollama.host', 'http://127.0.0.1:11434'), '/');
        $model = (string) config('services.ollama.model', 'llama3.2:latest');
        $timeout = max(15, (int) config('services.ollama.so_timeout', 90));

        try {
            $healthKey = 'ollama_health_' . md5($host);
            $ollamaReady = (bool) Cache::remember($healthKey, 20, function () use ($host) {
                try {
                    return Http::connectTimeout(0.4)->timeout(0.8)->get("{$host}/api/tags")->successful();
                } catch (\Throwable $e) {
                    return false;
                }
            });
            if (! $ollamaReady) {
                return null;
            }

            // Build line-bounded chunks (~2000 chars) so local llama3.2 stays well inside latency limits
            $chunks = $this->chunkTextForOllama($cleanedText, 2000, 12);
            $mergedCommittees = [];
            $committeeIdxByKey = [];
            $mergedDeliverables = $preExtractedDeliverables;
            $soNumber = '';
            $eventTitle = '';
            $submissionDeadline = '';
            $overallChairEntry = null;
            $eventCoChairEntries = [];

            $normalizeAiPerson = function (mixed $raw, string $defaultLabel, string $fallbackScope) use ($indexedLines): ?array {
                if (is_string($raw)) {
                    $name = trim($raw);
                    $label = $defaultLabel;
                } elseif (is_array($raw)) {
                    $name = trim((string) ($raw['name'] ?? ''));
                    $label = trim((string) ($raw['source_role_label'] ?? $defaultLabel)) ?: $defaultLabel;
                } else {
                    return null;
                }

                $name = $this->cleanPersonName($name);
                if ($name === '') {
                    return null;
                }

                // Grounding guard: must appear (exact or token-level) in the extracted document lines
                $trace = $this->findLineContaining($indexedLines, $name);
                if ($trace === null) {
                    return null;
                }

                return $this->buildRoleEntry($name, $trace, $label, $fallbackScope);
            };

            $normPersonKey = fn (string $n): string => strtolower($this->normalizeName($this->cleanPersonName($n) ?: $n));
            $execKeys = [];
            $rebuildExecKeys = function () use (&$execKeys, &$overallChairEntry, &$eventCoChairEntries, $heuristicOverallChair, $heuristicEventCoChairs, $normPersonKey): void {
                $keys = [];
                if ($heuristicOverallChair !== '') {
                    $keys[] = $normPersonKey($heuristicOverallChair);
                }
                foreach ($heuristicEventCoChairs as $hecc) {
                    if (! empty($hecc['name'])) {
                        $keys[] = $normPersonKey((string) $hecc['name']);
                    }
                }
                if (! empty($overallChairEntry['name'])) {
                    $keys[] = $normPersonKey((string) $overallChairEntry['name']);
                }
                foreach ($eventCoChairEntries as $ecc) {
                    if (! empty($ecc['name'])) {
                        $keys[] = $normPersonKey((string) $ecc['name']);
                    }
                }
                $execKeys = array_values(array_unique(array_filter($keys)));
            };
            $rebuildExecKeys();

            $isExecutiveRoleEntry = function (array $entry) use (&$execKeys, $normPersonKey): bool {
                $name = trim((string) ($entry['name'] ?? ''));
                $label = trim((string) ($entry['source_role_label'] ?? ''));
                if ($name === '' || $label === '') {
                    return false;
                }
                $hasExecLabel = preg_match('/\b(?:Over-?all\s+(?:Organizing\s+)?(?:Co-?)?Chair(?:person)?s?|Event\s+Co-?Chair(?:person)?s?)\b/i', $label) === 1
                    || preg_match(self::OVERALL_CHAIR_ROLE_REGEX, "{$label}:") === 1
                    || preg_match(self::EVENT_CO_CHAIR_ROLE_REGEX, "{$label}:") === 1;
                if (! $hasExecLabel) {
                    return false;
                }

                return in_array($normPersonKey($name), $execKeys, true)
                    || preg_match('/\b(?:Over-?all|Event\s+Co-?Chair)\b/i', $label) === 1;
            };

            $activeProgramHeader = '';
            foreach ($chunks as $chunkIdx => $chunkText) {
                $effectiveChunk = $chunkText;
                if ($chunkIdx > 0 && $activeProgramHeader !== ''
                    && ! preg_match('/^\s*Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/iu', ltrim($chunkText))) {
                    $effectiveChunk = "[Continued Program Leadership Context]\n{$activeProgramHeader}\n\n{$chunkText}";
                }

                $prompt = <<<PROMPT
Extract committees and personnel from this university Special Order chunk as JSON.
Rules:
1. Preserve the exact source role title in "source_role_label" (e.g., "Over-all Chair", "Program Chairperson", "TWG Head", "Focal Person", "Committee Member (Administration)", "Secretariat").
2. Two-column rows separated by " | " where each side has its own Chair/Members are TWO separate committees (Left committee and Right committee).
3. Multi-program offering tables ("Team Members: <Program Name> (<ACRONYM>)" + "Program Chairperson" + "Co-Chair" + "Area | Committee Members:"):
   - Keep "Overall Chairperson" in "overall_chair" and "Overall Co-chairperson" in "event_co_chairs" ONLY. NEVER repeat them onto area committees.
   - Create ONE committee per Area row named "<ACRONYM> <Area>" (e.g., "BSDS Administration", "BSDS Faculty", "BSEMC Curriculum").
   - Inherit ONLY that program's "Program Chairperson" into "chairperson" and "Co-Chair" into "co_chairs" on EVERY area committee of that program, and do NOT duplicate them in "members".
Example multi-program mapping:
Input snippet:
Overall Chairperson: Dr. Sample Leader | Overall Co-chairperson: Prof. Sample CoLead
Team Members: Bachelor of Science in Example Computing (BSEC)
Program Chairperson: Ms. Alice Example | Co-Chair: Mr. Bob Sample
Curriculum: Mr. Bob Sample, Dr. Carol Demo
Output committees:
[{"name":"BSEC Curriculum","chairperson":{"name":"Ms. Alice Example","source_role_label":"Program Chairperson"},"co_chairs":[{"name":"Mr. Bob Sample","source_role_label":"Co-Chair"}],"members":[{"name":"Dr. Carol Demo","source_role_label":"Committee Member (Curriculum)"}]}]
4. Do NOT invent or guess any person or committee missing from the text.
Return ONLY valid JSON:
{
  "so_number": "string",
  "event_title": "string",
  "submission_deadline": "YYYY-MM-DD or empty string",
  "overall_chair": {"name": "string", "source_role_label": "string"} or null,
  "event_co_chairs": [{"name": "string", "source_role_label": "string"}],
  "committees": [
    {
      "name": "string",
      "chairperson": {"name": "string", "source_role_label": "string"} or null,
      "co_chairs": [{"name": "string", "source_role_label": "string"}],
      "members": [{"name": "string", "source_role_label": "string"}]
    }
  ]
}

Chunk text:
{$effectiveChunk}
PROMPT;

                $resp = Http::timeout($timeout)->post("{$host}/api/chat", [
                    'model' => $model,
                    'format' => 'json',
                    'stream' => false,
                    'messages' => [
                        ['role' => 'system', 'content' => 'Extract grounded committee hierarchies and source role labels from Special Order OCR text into concise strict JSON.'],
                        ['role' => 'user', 'content' => $prompt],
                    ],
                    'options' => [
                        'temperature' => 0.1,
                        'num_ctx' => 4096,
                        'num_predict' => 1100,
                    ],
                ]);

                if (! $resp->successful()) {
                    continue;
                }

                $content = $resp->json('message.content');
                $decoded = is_string($content) ? json_decode($content, true) : null;
                if (! is_array($decoded)) {
                    continue;
                }

                if ($chunkIdx === 0) {
                    $soNumber = trim((string) ($decoded['so_number'] ?? ''));
                    $eventTitle = trim((string) ($decoded['event_title'] ?? ''));
                    $submissionDeadline = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($decoded['submission_deadline'] ?? '')) ? $decoded['submission_deadline'] : '';
                    $overallChairEntry = $normalizeAiPerson($decoded['overall_chair'] ?? '', 'Overall Chair', 'overall_chair');
                    $eventCoChairEntries = array_values(array_filter(array_map(
                        fn ($p) => $normalizeAiPerson($p, 'Event Co-Chair', 'event_co_chair'),
                        (array) ($decoded['event_co_chairs'] ?? [])
                    )));
                    $rebuildExecKeys();
                }

                foreach ($decoded['committees'] ?? [] as $c) {
                    if (! is_array($c) || empty($c['name'])) {
                        continue;
                    }
                    $cName = trim((string) $c['name']);
                    $isCompositeArea = false;
                    if (preg_match('/^[A-Z0-9\-]{2,12}\s+\S/', $cName) === 1) {
                        $cTrace = $this->findLineContaining($indexedLines, $cName, true);
                        if ($cTrace === null) {
                            $cTrace = $this->findCompositeHeadingTrace($indexedLines, $cName);
                            $isCompositeArea = $cTrace !== null;
                        }
                    } else {
                        $cTrace = $this->findLineContaining($indexedLines, $cName);
                    }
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

                    if ($isExecutiveRoleEntry($chairEntry)) {
                        $chairEntry = $this->buildRoleEntry('', null, 'Committee Chair', 'committee_chair');
                    }

                    $chairKey = $chairEntry['name'] !== '' ? $normPersonKey((string) $chairEntry['name']) : '';
                    $seenCoKeys = [];
                    $dedupedCoChairs = [];
                    foreach ($coChairEntries as $cc) {
                        if ($isExecutiveRoleEntry($cc)) {
                            continue;
                        }
                        $ccKey = $normPersonKey((string) ($cc['name'] ?? ''));
                        if ($ccKey === '' || ($chairKey !== '' && $ccKey === $chairKey) || isset($seenCoKeys[$ccKey])) {
                            continue;
                        }
                        $seenCoKeys[$ccKey] = true;
                        $dedupedCoChairs[] = $cc;
                    }
                    $coChairEntries = $dedupedCoChairs;
                    $memberEntries = array_values(array_filter(
                        $memberEntries,
                        fn (array $m) => ! $isExecutiveRoleEntry($m)
                    ));

                    $resolved = $this->resolveAreaMemberOverlaps($chairEntry, $coChairEntries, $memberEntries);
                    $chairEntry = $resolved['chairperson'];
                    $coChairEntries = $resolved['co_chairs'];
                    $memberEntries = $resolved['members'];

                    if ($chairEntry['name'] === '' && empty($coChairEntries) && empty($memberEntries)) {
                        continue;
                    }

                    $cKey = strtolower(preg_replace('/\s+/', ' ', $cName) ?? $cName);
                    if (isset($committeeIdxByKey[$cKey])) {
                        $existingIdx = $committeeIdxByKey[$cKey];
                        $existing = $mergedCommittees[$existingIdx];
                        $mergedChair = ! empty($existing['chairperson']['name']) ? $existing['chairperson'] : $chairEntry;
                        $mergedChairKey = ! empty($mergedChair['name']) ? $normPersonKey((string) $mergedChair['name']) : '';
                        if ($mergedChairKey !== ''
                            && ! empty($chairEntry['name'])
                            && $normPersonKey((string) $chairEntry['name']) === $mergedChairKey
                            && str_contains((string) ($chairEntry['source_role_label'] ?? ''), '(also Area Member)')
                            && ! str_contains((string) ($mergedChair['source_role_label'] ?? ''), '(also Area Member)')) {
                            $mergedChair['source_role_label'] = $chairEntry['source_role_label'];
                        }

                        $mergedCoChairs = $existing['co_chairs'];
                        $seenCo = [];
                        foreach ($mergedCoChairs as $idx => $ecc) {
                            $k = $normPersonKey((string) ($ecc['name'] ?? ''));
                            if ($k !== '') {
                                $seenCo[$k] = $idx;
                            }
                        }
                        foreach ($coChairEntries as $ncc) {
                            $k = $normPersonKey((string) ($ncc['name'] ?? ''));
                            if ($k === '' || ($mergedChairKey !== '' && $k === $mergedChairKey)) {
                                continue;
                            }
                            if (isset($seenCo[$k])) {
                                if (str_contains((string) ($ncc['source_role_label'] ?? ''), '(also Area Member)')
                                    && ! str_contains((string) ($mergedCoChairs[$seenCo[$k]]['source_role_label'] ?? ''), '(also Area Member)')) {
                                    $mergedCoChairs[$seenCo[$k]]['source_role_label'] = $ncc['source_role_label'];
                                }
                                continue;
                            }
                            $seenCo[$k] = count($mergedCoChairs);
                            $mergedCoChairs[] = $ncc;
                        }

                        $mergedMembers = $existing['members'];
                        $seenMem = [];
                        foreach ($mergedMembers as $em) {
                            $k = $normPersonKey((string) ($em['name'] ?? ''));
                            if ($k !== '') {
                                $seenMem[$k] = true;
                            }
                        }
                        foreach ($memberEntries as $nm) {
                            $k = $normPersonKey((string) ($nm['name'] ?? ''));
                            if ($k === '' || isset($seenMem[$k])) {
                                continue;
                            }
                            $seenMem[$k] = true;
                            $mergedMembers[] = $nm;
                        }

                        $reResolved = $this->resolveAreaMemberOverlaps($mergedChair, $mergedCoChairs, $mergedMembers);
                        $mergedCommittees[$existingIdx]['chairperson'] = $reResolved['chairperson'];
                        $mergedCommittees[$existingIdx]['co_chairs'] = $reResolved['co_chairs'];
                        $mergedCommittees[$existingIdx]['members'] = $reResolved['members'];
                        if ($isCompositeArea) {
                            $mergedCommittees[$existingIdx]['_is_multi_program_area'] = true;
                        }
                    } else {
                        $committeeEntry = [
                            'name' => $cName,
                            'description' => 'Committee extracted with AI semantic role mapping and provenance match.',
                            'source_trace' => $cTrace,
                            'chairperson' => $chairEntry,
                            'co_chairs' => $coChairEntries,
                            'members' => $memberEntries,
                            'suggested_deliverables' => ! empty($mergedDeliverables) ? $mergedDeliverables : $this->getDefaultDeliverables(),
                        ];
                        if ($isCompositeArea) {
                            $committeeEntry['_is_multi_program_area'] = true;
                        }
                        $committeeIdxByKey[$cKey] = count($mergedCommittees);
                        $mergedCommittees[] = $committeeEntry;
                    }
                }

                $headerSource = preg_replace('/^\[Continued Program Leadership Context\]\r?\n/u', '', $effectiveChunk) ?? $effectiveChunk;
                $detectedHeader = $this->extractMultiProgramHeaderContext($headerSource);
                if ($detectedHeader !== '') {
                    $activeProgramHeader = $detectedHeader;
                }
            }

            if (empty($mergedCommittees)) {
                return null;
            }

            return [
                'so_number' => $soNumber,
                'event_title' => $eventTitle,
                'submission_deadline' => $submissionDeadline,
                'overall_chair' => $overallChairEntry,
                'event_co_chairs' => $eventCoChairEntries,
                'committees' => $mergedCommittees,
                'deliverables' => ! empty($mergedDeliverables) ? $mergedDeliverables : $this->getDefaultDeliverables(),
            ];
        } catch (\Throwable $e) {
            Log::debug('Ollama SO refinement skipped: ' . $e->getMessage());

            return null;
        }
    }

    /**
     * Split compact Special Order text cleanly along line boundaries for bounded Ollama prompts.
     *
     * @return array<int, string>
     */
    protected function chunkTextForOllama(string $text, int $maxChars = 2000, int $maxChunks = 4): array
    {
        if (strlen($text) <= $maxChars) {
            return [$text];
        }

        $lines = preg_split('/\r?\n/', $text) ?: [$text];
        $chunks = [];
        $buf = '';

        foreach ($lines as $line) {
            if ($buf !== '' && (strlen($buf) + strlen($line) + 1) > $maxChars) {
                $chunks[] = $buf;
                $buf = $line;
                if (count($chunks) >= $maxChunks) {
                    return $chunks;
                }
            } else {
                $buf = $buf === '' ? $line : ($buf . "\n" . $line);
            }
        }

        if ($buf !== '' && count($chunks) < $maxChunks) {
            $chunks[] = $buf;
        }

        return $chunks;
    }

    /**
     * Extract the active Team Members program header and leadership lines for chunk carryover.
     */
    protected function extractMultiProgramHeaderContext(string $chunkText): string
    {
        $lines = preg_split('/\r?\n/', $chunkText) ?: [];
        $activeLines = [];
        $justOpenedTeam = false;
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '') {
                continue;
            }
            if (preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/iu', $trimmed)) {
                $activeLines = [$trimmed];
                $justOpenedTeam = true;
                continue;
            }
            if (empty($activeLines)) {
                continue;
            }
            if ($justOpenedTeam) {
                $justOpenedTeam = false;
                if (! preg_match('/^(?:Functions|Area|Program\s+Chair|Chair|Co-?Chair)\b/i', $trimmed)
                    && preg_match('/\([A-Z0-9\-]{2,12}\)\s*$/', $trimmed)) {
                    $activeLines[] = $trimmed;
                    continue;
                }
            }
            if (count($activeLines) < 5
                && preg_match('/^(?:\([A-Z0-9\-]{2,12}\)\s*$|(?:Program\s+Chair(?:person)?|Chair(?:person)?|Co-?Chair(?:person)?)\b)/i', $trimmed)
                && ! in_array($trimmed, $activeLines, true)) {
                $activeLines[] = $trimmed;
            }
        }

        return implode("\n", $activeLines);
    }

    /**
     * Ground composite "<ACRONYM> <Area>" committee names when acronym and area appear on separate lines.
     */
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

        $prefixPattern = '/\b' . preg_quote($prefix, '/') . '\b/' . (strlen($prefix) <= 3 ? '' : 'i');
        $hasTeamHeaders = false;
        $inMatchingBlock = false;
        $justOpenedTeam = false;
        $matchingBlockLines = [];

        foreach ($lines as $lineObj) {
            if (! empty($lineObj['is_noise'])) {
                continue;
            }
            $t = (string) ($lineObj['text'] ?? '');
            if ($t === '') {
                continue;
            }

            if (preg_match('/^Team\s+(?:I[‘\'\x{2018}\x{2019}]?\s*)?Members\s*:/iu', $t)) {
                $hasTeamHeaders = true;
                $inMatchingBlock = preg_match($prefixPattern, $t) === 1;
                $justOpenedTeam = true;
                continue;
            }

            if ($justOpenedTeam) {
                $justOpenedTeam = false;
                if (! $inMatchingBlock
                    && ! preg_match('/^(?:Functions|Area|Program\s+Chair|Chair|Co-?Chair)\b/i', $t)
                    && preg_match('/\([A-Z0-9\-]{2,12}\)\s*$/', $t)
                    && preg_match($prefixPattern, $t) === 1) {
                    $inMatchingBlock = true;
                    continue;
                }
            }

            if ($inMatchingBlock) {
                if ($this->isStopSectionLine($t)) {
                    $inMatchingBlock = false;
                    continue;
                }
                $matchingBlockLines[] = $lineObj;
            }
        }

        if ($hasTeamHeaders) {
            foreach ($matchingBlockLines as $lineObj) {
                $t = (string) ($lineObj['text'] ?? '');
                if ($t !== '' && stripos($t, $area) !== false) {
                    return $this->makeTrace($lineObj);
                }
            }

            return null;
        }

        $prefixMatched = false;
        foreach ($lines as $lineObj) {
            if (! empty($lineObj['is_noise'])) {
                continue;
            }
            $t = (string) ($lineObj['text'] ?? '');
            if ($t !== '' && preg_match($prefixPattern, $t) === 1) {
                $prefixMatched = true;
                break;
            }
        }
        if (! $prefixMatched) {
            return null;
        }

        foreach ($lines as $lineObj) {
            if (! empty($lineObj['is_noise'])) {
                continue;
            }
            $t = (string) ($lineObj['text'] ?? '');
            if ($t !== '' && stripos($t, $area) !== false) {
                return $this->makeTrace($lineObj);
            }
        }

        return null;
    }

    /**
     * Find the best matching raw line in indexed document pages for provenance tracing.
     */
    protected function findLineContaining(array $lines, string $needle, bool $exactOnly = false): ?array
    {
        $q = trim($needle);
        if ($q === '') {
            return null;
        }

        foreach ($lines as $lineObj) {
            if (! empty($lineObj['is_noise'])) {
                continue;
            }
            if (! empty($lineObj['text']) && stripos($lineObj['text'], $q) !== false) {
                return $this->makeTrace($lineObj);
            }
        }

        if ($exactOnly) {
            return null;
        }

        $tokens = preg_split('/\s+/', preg_replace('/[^a-zA-Z0-9\s]/', ' ', $q) ?? '') ?: [];
        $tokens = array_values(array_filter($tokens, fn ($t) => strlen($t) >= 4));
        if (empty($tokens)) {
            return null;
        }

        foreach ($lines as $lineObj) {
            if (! empty($lineObj['is_noise'])) {
                continue;
            }
            $hits = 0;
            foreach ($tokens as $tok) {
                if (stripos($lineObj['text'], $tok) !== false) {
                    $hits++;
                }
            }
            if ($hits >= min(2, count($tokens))) {
                return $this->makeTrace($lineObj);
            }
        }

        return null;
    }

    /**
     * Match extracted names with registered users in the database while preserving source_trace provenance.
     */
    public function matchPersonnelToAccounts(array $data): array
    {
        $allUsers = User::select('id', 'name', 'email')->get();
        $userCandidates = $allUsers->map(fn ($u) => [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
        ])->values()->all();

        // Pre-normalize each user once so personnel matching avoids O(P * U) regex overhead
        $precomputedUsers = $allUsers->map(function ($u) {
            $norm = $this->normalizeName($u->name);

            return [
                'user' => $u,
                'norm' => $norm,
                'tokens' => array_values(array_filter(explode(' ', $norm))),
            ];
        })->values()->all();

        $translationsCount = 0;
        $countTranslation = function (array $matched) use (&$translationsCount): array {
            if (! empty($matched['name']) && ! empty($matched['source_role_label']) && ! empty($matched['system_role'])) {
                if (strcasecmp((string) $matched['source_role_label'], (string) $matched['system_role']) !== 0) {
                    $translationsCount++;
                }
            }

            return $matched;
        };

        // Match Overall Chair
        $data['overall_chair'] = $countTranslation(
            $this->matchPersonnelEntry($data['overall_chair'], $precomputedUsers, $userCandidates, 'overall_chair')
        );

        // Match Event Co-Chairs
        $matchedCoChairs = [];
        foreach ($data['event_co_chairs'] ?? [] as $coChair) {
            $matchedCoChairs[] = $countTranslation(
                $this->matchPersonnelEntry($coChair, $precomputedUsers, $userCandidates, 'event_co_chair')
            );
        }
        $data['event_co_chairs'] = $matchedCoChairs;

        // Match Committees
        $matchedCommittees = [];
        foreach ($data['committees'] ?? [] as $committee) {
            $matchedChair = $countTranslation(
                $this->matchPersonnelEntry($committee['chairperson'] ?? '', $precomputedUsers, $userCandidates, 'committee_chair')
            );

            $matchedCommitteeCoChairs = [];
            foreach ($committee['co_chairs'] ?? [] as $coChair) {
                $matchedCommitteeCoChairs[] = $countTranslation(
                    $this->matchPersonnelEntry($coChair, $precomputedUsers, $userCandidates, 'committee_co_chair')
                );
            }

            $matchedMembers = [];
            foreach ($committee['members'] ?? [] as $member) {
                $matchedMembers[] = $countTranslation(
                    $this->matchPersonnelEntry($member, $precomputedUsers, $userCandidates, 'committee_member')
                );
            }

            $matchedCommittees[] = [
                'name' => $committee['name'],
                'description' => $committee['description'] ?? "Committee formed under {$data['so_number']}",
                'source_trace' => $committee['source_trace'] ?? null,
                'chairperson' => $matchedChair,
                'co_chairs' => $matchedCommitteeCoChairs,
                'members' => $matchedMembers,
                'suggested_deliverables' => $committee['suggested_deliverables'] ?? $this->getDefaultDeliverables(),
            ];
        }
        $data['committees'] = $matchedCommittees;
        $data['all_candidates'] = $userCandidates;
        if (isset($data['extraction_meta']) && is_array($data['extraction_meta'])) {
            $data['extraction_meta']['role_translations_count'] = $translationsCount;
        }

        return $data;
    }

    /**
     * Normalize either string or ['name' => ..., 'source_trace' => ...] before matching while preserving role translation metadata.
     */
    protected function matchPersonnelEntry(string|array $entry, Collection|array $allUsers, array $userCandidates, string $fallbackScope = 'committee_member'): array
    {
        $name = is_array($entry) ? (string) ($entry['name'] ?? '') : $entry;
        $trace = is_array($entry) ? ($entry['source_trace'] ?? null) : null;
        $sourceRoleLabel = is_array($entry) ? (string) ($entry['source_role_label'] ?? '') : '';

        $roleInfo = $this->translateRoleLabel($sourceRoleLabel, $fallbackScope);

        $matched = $this->matchSingleName($name, $allUsers, $userCandidates);
        $matched['source_trace'] = $trace;
        $matched['source_role_label'] = $roleInfo['source_role_label'];
        $matched['system_role'] = $roleInfo['system_role'];
        $matched['translation_reason'] = $roleInfo['translation_reason'];

        return $matched;
    }

    /**
     * Match a single name against the User collection.
     */
    protected function matchSingleName(string $rawName, Collection|array $allUsers, array $userCandidates): array
    {
        $normalizedRaw = $this->normalizeName($rawName);
        if ($normalizedRaw === '') {
            return [
                'name' => $rawName,
                'user_id' => null,
                'matched_name' => null,
                'matched_email' => null,
                'matched' => false,
                'confidence' => 'unmatched',
                'candidates' => $userCandidates,
                'source_trace' => null,
            ];
        }

        $rawTokens = array_values(array_filter(explode(' ', $normalizedRaw)));
        $rawTokenCount = count($rawTokens);
        $bestMatch = null;
        $highestScore = 0;

        foreach ($allUsers as $entry) {
            if (is_array($entry) && isset($entry['user'])) {
                $user = $entry['user'];
                $normalizedUser = $entry['norm'];
                $userTokens = $entry['tokens'];
            } else {
                $user = $entry;
                $normalizedUser = $this->normalizeName($user->name);
                $userTokens = array_values(array_filter(explode(' ', $normalizedUser)));
            }

            if ($normalizedRaw === $normalizedUser) {
                return [
                    'name' => $rawName,
                    'user_id' => $user->id,
                    'matched_name' => $user->name,
                    'matched_email' => $user->email,
                    'matched' => true,
                    'confidence' => 'exact',
                    'candidates' => $userCandidates,
                    'source_trace' => null,
                ];
            }

            $common = array_intersect($rawTokens, $userTokens);
            $maxTokens = max($rawTokenCount, count($userTokens));
            $tokenScore = $rawTokenCount > 0 && $maxTokens > 0 ? (count($common) / $maxTokens) : 0;

            similar_text($normalizedRaw, $normalizedUser, $percent);
            $combinedScore = ($tokenScore * 0.6) + (($percent / 100) * 0.4);

            if ($combinedScore > $highestScore) {
                $highestScore = $combinedScore;
                $bestMatch = $user;
            }
        }

        if ($highestScore >= 0.75 && $bestMatch) {
            return [
                'name' => $rawName,
                'user_id' => $bestMatch->id,
                'matched_name' => $bestMatch->name,
                'matched_email' => $bestMatch->email,
                'matched' => true,
                'confidence' => 'high',
                'candidates' => $userCandidates,
                'source_trace' => null,
            ];
        }

        return [
            'name' => $rawName,
            'user_id' => null,
            'matched_name' => null,
            'matched_email' => null,
            'matched' => false,
            'confidence' => 'unmatched',
            'candidates' => $userCandidates,
            'source_trace' => null,
        ];
    }

    /**
     * Normalize a name by handling "LASTNAME, Firstname", removing academic titles, suffixes, and middle initials.
     */
    protected function normalizeName(string $name): string
    {
        $clean = strtolower(trim($name));

        // Convert "DELA CRUZ, Juan P." -> "Juan P. DELA CRUZ" before punctuation removal, ignoring OCR "."->"," after middle initial (e.g., "Prof. Regien B, Nakazato")
        if (preg_match('/^([^,]+),\s*(.+)$/', $clean, $commaFlip)) {
            $leftTrim = trim($commaFlip[1]);
            $rightTrim = trim($commaFlip[2]);
            $isSuffixOnly = preg_match('/^(?:' . implode('|', self::NAME_SUFFIXES) . ')$/i', str_replace('.', '', $rightTrim));
            $isMiddleInitialCommaTypo = (bool) preg_match('/\s+[a-z]$/i', $leftTrim);
            if (! $isSuffixOnly && ! $isMiddleInitialCommaTypo) {
                $clean = $rightTrim . ' ' . $leftTrim;
            }
        }

        foreach (self::TITLE_PREFIXES as $prefix) {
            $clean = preg_replace('/\b' . $prefix . '(?=\s|$|\b)/i', '', $clean) ?? $clean;
        }
        foreach (self::NAME_SUFFIXES as $suffix) {
            $clean = preg_replace('/\b' . $suffix . '\b/i', '', $clean) ?? $clean;
        }

        // Remove middle initials like " p. ", " m "
        $clean = preg_replace('/\s+[a-z]\.?(?=\s|$)/i', ' ', $clean) ?? $clean;
        $clean = preg_replace('/[^a-z0-9\s]/', '', $clean) ?? $clean;

        return trim(preg_replace('/\s+/', ' ', $clean) ?? '');
    }

    /**
     * Get the canonical data structure for Special Order No. 755, s. 2025.
     */
    public function getSampleSO755Data(): array
    {
        $deliverables = $this->getDefaultDeliverables();
        $rawStructure = [
            'so_number' => 'S.O. No. 755, s. 2025',
            'event_title' => 'Center of Excellence for ITE Education Application Task Force',
            'submission_deadline' => '2025-10-31',
            'overall_chair' => [
                'name' => 'Dr. Jaymer M. Jayoma',
                'source_trace' => ['page' => 1, 'line' => 8, 'snippet' => 'Overall Chair: Dr. Jaymer M. Jayoma'],
            ],
            'event_co_chairs' => [
                ['name' => 'Dr. Roland P. Abao', 'source_trace' => ['page' => 1, 'line' => 10, 'snippet' => 'EVENT CO-CHAIRS: Dr. Roland P. Abao']],
                ['name' => 'Dr. Michelle V. Japitana', 'source_trace' => ['page' => 1, 'line' => 11, 'snippet' => 'Dr. Michelle V. Japitana']],
                ['name' => 'Engr. Jeffrey T. Dellosa', 'source_trace' => ['page' => 1, 'line' => 12, 'snippet' => 'Engr. Jeffrey T. Dellosa']],
                ['name' => 'Dr. Alexander T. Demetillo', 'source_trace' => ['page' => 1, 'line' => 13, 'snippet' => 'Dr. Alexander T. Demetillo']],
                ['name' => 'Dr. Rolyn C. Daguil', 'source_trace' => ['page' => 1, 'line' => 14, 'snippet' => 'Dr. Rolyn C. Daguil']],
                ['name' => 'Dr. Joycelyn S. Jamero', 'source_trace' => ['page' => 1, 'line' => 15, 'snippet' => 'Dr. Joycelyn S. Jamero']],
            ],
            'committees' => [
                [
                    'name' => 'Criterion 1: Innovation Culture',
                    'description' => 'Governance, administration, and innovation culture assessment according to CHED COE guidelines.',
                    'source_trace' => ['page' => 1, 'line' => 17, 'snippet' => 'Criterion 1: Innovation Culture'],
                    'chairperson' => ['name' => 'Dr. Roland P. Abao', 'source_trace' => ['page' => 1, 'line' => 18, 'snippet' => 'Chairperson: Dr. Roland P. Abao']],
                    'co_chairs' => [
                        ['name' => 'Engr. Maria Elena P. Cuestas', 'source_trace' => ['page' => 1, 'line' => 19, 'snippet' => 'Co-Chairs: Engr. Maria Elena P. Cuestas']],
                        ['name' => 'Dr. Alexander T. Demetillo', 'source_trace' => ['page' => 1, 'line' => 19, 'snippet' => 'Dr. Alexander T. Demetillo']],
                    ],
                    'members' => [
                        ['name' => 'Juan Dela Cruz', 'source_trace' => ['page' => 1, 'line' => 20, 'snippet' => 'Members: Juan Dela Cruz']],
                        ['name' => 'Maria Santos', 'source_trace' => ['page' => 1, 'line' => 20, 'snippet' => 'Maria Santos']],
                        ['name' => 'Mark Anthony Reyes', 'source_trace' => ['page' => 1, 'line' => 20, 'snippet' => 'Mark Anthony Reyes']],
                    ],
                ],
                [
                    'name' => 'Criterion 2: Staff Development Tradition',
                    'description' => 'Quality of faculty, instructional development, and academic tradition.',
                    'source_trace' => ['page' => 1, 'line' => 22, 'snippet' => 'Criterion 2: Staff Development Tradition'],
                    'chairperson' => ['name' => 'Dr. Michelle V. Japitana', 'source_trace' => ['page' => 1, 'line' => 23, 'snippet' => 'Chairperson: Dr. Michelle V. Japitana']],
                    'co_chairs' => ['Dr. Rolyn C. Daguil', 'Dr. Joycelyn S. Jamero'],
                    'members' => ['Angelica Flores', 'Christian Bautista', 'Bea Alonzo'],
                ],
                [
                    'name' => 'Criterion 3: Learner and Graduate Quality',
                    'description' => 'Student admissions, performance in licensure, employment, and graduate outcomes.',
                    'source_trace' => ['page' => 1, 'line' => 27, 'snippet' => 'Criterion 3: Learner and Graduate Quality'],
                    'chairperson' => 'Engr. Jeffrey T. Dellosa',
                    'co_chairs' => ['Engr. Jason M. Bato', 'Prof. Rhea S. Subere'],
                    'members' => ['John Paul Garcia', 'Claire Mendoza', 'Paolo Torres'],
                ],
                [
                    'name' => 'Criterion 4: Culture of Research and Creativity',
                    'description' => 'Publications, patents, creative works, and research grants under ITE programs.',
                    'source_trace' => ['page' => 2, 'line' => 2, 'snippet' => 'Criterion 4: Culture of Research and Creativity'],
                    'chairperson' => 'Dr. Alexander T. Demetillo',
                    'co_chairs' => ['Dr. Roland P. Abao', 'Dr. Michelle V. Japitana'],
                    'members' => ['Dianne Ramos', 'Kenneth Navarro', 'Alyssa Valdez'],
                ],
                [
                    'name' => 'Criterion 5: International Outlook',
                    'description' => 'Cross-border academic partnerships, student/faculty mobility, and international standards.',
                    'source_trace' => ['page' => 2, 'line' => 8, 'snippet' => 'Criterion 5: International Outlook'],
                    'chairperson' => 'Dr. Rolyn C. Daguil',
                    'co_chairs' => ['Dr. Jaymer M. Jayoma', 'Dr. Joycelyn S. Jamero'],
                    'members' => ['Gabriel Castillo', 'Patricia Aquino', 'Miguel Villanueva'],
                ],
                [
                    'name' => 'Criterion 6: Service Orientation',
                    'description' => 'Extension services, community impact, industry linkages, and institutional support.',
                    'source_trace' => ['page' => 2, 'line' => 14, 'snippet' => 'Criterion 6: Service Orientation'],
                    'chairperson' => 'Dr. Joycelyn S. Jamero',
                    'co_chairs' => ['Engr. Jeffrey T. Dellosa', 'Dr. Michelle V. Japitana'],
                    'members' => ['Joshua Tan', 'Sarah Geronimo', 'Carlos Yulo'],
                ],
                [
                    'name' => 'Video Preparation',
                    'description' => 'Production of high-definition institutional video showcase highlighting CCIS capabilities.',
                    'source_trace' => ['page' => 2, 'line' => 20, 'snippet' => 'Video Preparation'],
                    'chairperson' => 'Engr. Maria Elena P. Cuestas',
                    'co_chairs' => ['Engr. Jason M. Bato', 'Prof. Rhea S. Subere'],
                    'members' => ['Mark Anthony Reyes', 'Christian Bautista', 'John Paul Garcia'],
                ],
                [
                    'name' => 'Overall Document Preparation',
                    'description' => 'Consolidation, cross-referencing, formatting, and binding of complete COE portfolio.',
                    'source_trace' => ['page' => 2, 'line' => 26, 'snippet' => 'Overall Document Preparation'],
                    'chairperson' => 'Dr. Jaymer M. Jayoma',
                    'co_chairs' => ['Dr. Roland P. Abao'],
                    'members' => ['Claire Mendoza', 'Paolo Torres', 'Patricia Aquino'],
                ],
            ],
            'suggested_deliverables' => $deliverables,
            'field_traces' => [
                'so_number' => ['page' => 1, 'line' => 2, 'snippet' => 'Special Order No. 755, s. 2025'],
                'event_title' => ['page' => 1, 'line' => 4, 'snippet' => 'Subject: Constitution of the Center of Excellence for ITE Education Application Task Force'],
                'submission_deadline' => ['page' => 3, 'line' => 12, 'snippet' => 'Target Submission Deadline: October 31, 2025'],
            ],
            'extraction_meta' => [
                'method' => 'sample_preset',
                'method_label' => 'Sample Special Order Preset (S.O. 755)',
                'parser_mode' => 'canonical_so755',
                'page_count' => 3,
                'warnings' => [],
                'pages' => [
                    [
                        'page' => 1,
                        'line_count' => 4,
                        'lines' => [
                            ['line' => 2, 'text' => 'Special Order No. 755, s. 2025'],
                            ['line' => 4, 'text' => 'Subject: Constitution of the Center of Excellence for ITE Education Application Task Force'],
                            ['line' => 8, 'text' => 'Overall Chair: Dr. Jaymer M. Jayoma'],
                            ['line' => 17, 'text' => 'Criterion 1: Innovation Culture'],
                        ],
                    ],
                ],
            ],
        ];

        return $this->matchPersonnelToAccounts($rawStructure);
    }

    /**
     * Default deliverables extracted from Page 3 of the S.O.
     */
    public function getDefaultDeliverables(): array
    {
        return [
            [
                'title' => 'Completion of assigned review tasks',
                'description' => 'Execute initial evaluation checklist and committee-specific milestone assessments.',
                'selected' => true,
                'source_trace' => ['page' => 3, 'line' => 4, 'snippet' => '1. Completion of assigned review tasks'],
            ],
            [
                'title' => 'Review of supporting documents and evidence',
                'description' => 'Collect, verify, and catalog all institutional documentation, artifacts, and syllabi.',
                'selected' => true,
                'source_trace' => ['page' => 3, 'line' => 5, 'snippet' => '2. Review of supporting documents and evidence'],
            ],
            [
                'title' => 'Evidence alignment checks against COE standards',
                'description' => 'Perform matrix cross-validation against CHED Center of Excellence benchmarks.',
                'selected' => true,
                'source_trace' => ['page' => 3, 'line' => 6, 'snippet' => '3. Evidence alignment checks against COE standards'],
            ],
            [
                'title' => 'Completion of comprehensive review cycles',
                'description' => 'Submit final criterion chapter portfolio and participate in mock audit presentations.',
                'selected' => true,
                'source_trace' => ['page' => 3, 'line' => 7, 'snippet' => '4. Completion of comprehensive review cycles'],
            ],
        ];
    }
}
