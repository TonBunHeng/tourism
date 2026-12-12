<?php

namespace App\Services\Reports\Export;

use RuntimeException;
use XMLWriter;
use ZipArchive;

/**
 * Minimal streaming Excel (.xlsx) writer: several sheets, a bold frozen header row
 * with filters, column widths and real number cells. Each sheet is written to a
 * temporary file as it streams, then everything is zipped on close().
 */
class XlsxWriter extends SheetWriter
{
    // Cell style ids (see styles()).
    private const S_HEADER = 1;
    private const S_MONEY = 2;
    private const S_INT = 3;
    private const S_PERCENT = 4;
    private const S_LABEL = 5;
    private const S_WRAP = 6;

    private const MAX_CELL_CHARS = 32767;

    /** @var array<int, array{name:string, file:string, filterRef:?string}> */
    private array $sheets = [];

    private array $usedNames = [];

    private array $temporaryFiles = [];

    public function maxSheets(): int
    {
        return 250;
    }

    public function addSheet(string $name, array $columns, iterable $rows, array $options = []): array
    {
        $iterator = (function () use ($rows) { yield from $rows; })();
        $iterator->rewind();
        $parts = [];
        do {
            if (count($this->sheets) >= $this->maxSheets()) {
                throw new RuntimeException('Too many sheets. Narrow the period or use CSV for one dataset.');
            }
            $chunk = (function () use ($iterator) {
                for ($i = 0; $i < self::MAX_ROWS && $iterator->valid(); $i++) {
                    $row = $iterator->current();
                    $iterator->next();
                    yield $row;
                }
            })();
            $parts[] = $this->writeSheet($name, $columns, $chunk, $options);
        } while ($iterator->valid());

        return [
            'name' => $parts[0]['name'],
            'rows' => array_sum(array_column($parts, 'rows')),
            'truncated' => false,
            'parts' => $parts,
        ];
    }

    private function writeSheet(string $name, array $columns, iterable $rows, array $options): array
    {
        $name = $this->uniqueName($name);
        $file = tempnam(sys_get_temp_dir(), 'xlsx');
        if ($file === false) {
            throw new RuntimeException('Could not create a temporary file for the export.');
        }
        $this->temporaryFiles[] = $file;

        $freeze = $options['freeze'] ?? true;
        $filter = $options['filter'] ?? true;
        $colCount = max(1, count($columns));
        $lastCol = self::columnLetter($colCount);

        $x = new XMLWriter();
        $x->openUri($file);
        $x->startDocument('1.0', 'UTF-8', 'yes');
        $x->startElement('worksheet');
        $x->writeAttribute('xmlns', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main');
        $x->writeAttribute('xmlns:r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships');

        if ($freeze) {
            $x->startElement('sheetViews');
            $x->startElement('sheetView');
            $x->writeAttribute('workbookViewId', '0');
            $x->startElement('pane');
            $x->writeAttribute('ySplit', '1');
            $x->writeAttribute('topLeftCell', 'A2');
            $x->writeAttribute('activePane', 'bottomLeft');
            $x->writeAttribute('state', 'frozen');
            $x->endElement();
            $x->endElement();
            $x->endElement();
        }

        $x->startElement('cols');
        foreach (array_values($columns) as $i => $col) {
            $x->startElement('col');
            $x->writeAttribute('min', (string) ($i + 1));
            $x->writeAttribute('max', (string) ($i + 1));
            $x->writeAttribute('width', (string) ($col['width'] ?? self::defaultWidth($col)));
            $x->writeAttribute('customWidth', '1');
            $x->endElement();
        }
        $x->endElement();

        $x->startElement('sheetData');
        $this->writeRow($x, 1, array_map(fn ($c) => ['v' => $c['label'], 's' => self::S_HEADER], array_values($columns)));

        $count = 0;
        foreach ($rows as $row) {
            $cells = [];
            foreach ($columns as $col) {
                $type = $col['type'] ?? 'string';
                $value = $row[$col['key']] ?? null;
                if (self::isNumericType($type) && ($n = self::numeric($value, $type)) !== null) {
                    $cells[] = ['n' => $n, 's' => match ($type) {
                        'money' => self::S_MONEY,
                        'int' => self::S_INT,
                        'percent' => self::S_PERCENT,
                        default => 0,
                    }];
                    continue;
                }
                $style = match (true) {
                    ($col['style'] ?? null) === 'label' => self::S_LABEL,
                    $type === 'text' => self::S_WRAP,
                    default => 0,
                };
                $cells[] = ['v' => self::text($value, $type), 's' => $style];
            }
            $this->writeRow($x, $count + 2, $cells);
            $count++;
            if ($count % 2000 === 0) {
                $x->flush();
            }
        }
        $x->endElement(); // sheetData

        $filterRef = null;
        if ($filter && $count > 0) {
            $filterRef = "A1:{$lastCol}" . ($count + 1);
            $x->startElement('autoFilter');
            $x->writeAttribute('ref', $filterRef);
            $x->endElement();
        }

        $x->endElement(); // worksheet
        $x->endDocument();
        $x->flush();

        $entry = ['name' => $name, 'file' => $file, 'filterRef' => $filterRef];
        if ($options['first'] ?? false) {
            array_unshift($this->sheets, $entry); // e.g. the info sheet, written last but shown first
        } else {
            $this->sheets[] = $entry;
        }

        return ['name' => $name, 'rows' => $count, 'truncated' => false];
    }

    public function close(): void
    {
        if ($this->sheets === []) {
            $this->addSheet('Report', [['key' => 'note', 'label' => 'No data']], [], ['filter' => false]);
        }

        $zip = new ZipArchive();
        if ($zip->open($this->path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('Could not create the export file.');
        }

        $zip->addFromString('[Content_Types].xml', $this->contentTypes());
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            . '</Relationships>');
        $zip->addFromString('xl/workbook.xml', $this->workbook());
        $zip->addFromString('xl/_rels/workbook.xml.rels', $this->workbookRels());
        $zip->addFromString('xl/styles.xml', $this->styles());
        foreach ($this->sheets as $i => $sheet) {
            $zip->addFile($sheet['file'], 'xl/worksheets/sheet' . ($i + 1) . '.xml');
        }
        $ok = $zip->close();

        foreach ($this->sheets as $sheet) {
            @unlink($sheet['file']);
        }
        if (! $ok) {
            throw new RuntimeException('Could not write the export file.');
        }
    }

    public function __destruct()
    {
        foreach ($this->temporaryFiles as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }
    }

    // ---------------------------------------------------------------------

    /** @param array<int, array{v?:string, n?:int|float, s:int}> $cells */
    private function writeRow(XMLWriter $x, int $r, array $cells): void
    {
        $x->startElement('row');
        $x->writeAttribute('r', (string) $r);
        foreach ($cells as $i => $cell) {
            $x->startElement('c');
            $x->writeAttribute('r', self::columnLetter($i + 1) . $r);
            if ($cell['s']) {
                $x->writeAttribute('s', (string) $cell['s']);
            }
            if (array_key_exists('n', $cell)) {
                $x->writeElement('v', (string) $cell['n']);
            } elseif (($cell['v'] ?? '') !== '') {
                $x->writeAttribute('t', 'inlineStr');
                $x->startElement('is');
                $x->startElement('t');
                $x->writeAttribute('xml:space', 'preserve');
                $x->text(self::clean($cell['v']));
                $x->endElement();
                $x->endElement();
            }
            $x->endElement();
        }
        $x->endElement();
    }

    /** Removes characters XML cannot hold and cuts text to Excel's cell limit. */
    private static function clean(string $value): string
    {
        $value = preg_replace('/[^\x{9}\x{A}\x{D}\x{20}-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u', '', $value) ?? '';
        return mb_strlen($value) > self::MAX_CELL_CHARS ? mb_substr($value, 0, self::MAX_CELL_CHARS - 1) . '…' : $value;
    }

    private static function defaultWidth(array $col): int
    {
        return match ($col['type'] ?? 'string') {
            'id', 'int', 'percent', 'bool' => max(10, min(18, mb_strlen($col['label']) + 3)),
            'money', 'number' => max(13, min(20, mb_strlen($col['label']) + 3)),
            'datetime' => 18,
            'date' => 12,
            'text' => 60,
            default => max(14, min(40, mb_strlen($col['label']) + 6)),
        };
    }

    public static function columnLetter(int $n): string
    {
        $s = '';
        while ($n > 0) {
            $m = ($n - 1) % 26;
            $s = chr(65 + $m) . $s;
            $n = intdiv($n - 1, 26);
        }
        return $s;
    }

    /** Excel sheet names: at most 31 characters, none of []:*?/\, unique ignoring case. */
    private function uniqueName(string $name): string
    {
        $base = trim(preg_replace('/[\[\]:*?\/\\\\]/', ' ', $name) ?? '') ?: 'Sheet';
        $base = mb_substr($base, 0, 31);
        $candidate = $base;
        $i = 2;
        while (in_array(mb_strtolower($candidate), $this->usedNames, true)) {
            $suffix = " ({$i})";
            $candidate = mb_substr($base, 0, 31 - mb_strlen($suffix)) . $suffix;
            $i++;
        }
        $this->usedNames[] = mb_strtolower($candidate);
        return $candidate;
    }

    private function contentTypes(): string
    {
        $sheets = '';
        foreach (array_keys($this->sheets) as $i) {
            $sheets .= '<Override PartName="/xl/worksheets/sheet' . ($i + 1) . '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        }
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            . '<Default Extension="xml" ContentType="application/xml"/>'
            . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            . $sheets
            . '</Types>';
    }

    private function workbook(): string
    {
        $sheets = '';
        $names = '';
        foreach ($this->sheets as $i => $sheet) {
            $escaped = htmlspecialchars($sheet['name'], ENT_XML1 | ENT_QUOTES, 'UTF-8');
            $sheets .= '<sheet name="' . $escaped . '" sheetId="' . ($i + 1) . '" r:id="rId' . ($i + 1) . '"/>';
            if ($sheet['filterRef']) {
                [$from, $to] = explode(':', $sheet['filterRef']);
                $abs = fn (string $ref) => preg_replace('/^([A-Z]+)(\d+)$/', '\$$1\$$2', $ref);
                $quoted = "'" . str_replace("'", "''", $sheet['name']) . "'";
                $names .= '<definedName name="_xlnm._FilterDatabase" localSheetId="' . $i . '" hidden="1">'
                    . htmlspecialchars($quoted . '!' . $abs($from) . ':' . $abs($to), ENT_XML1, 'UTF-8')
                    . '</definedName>';
            }
        }
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . '<bookViews><workbookView/></bookViews>'
            . '<sheets>' . $sheets . '</sheets>'
            . ($names !== '' ? '<definedNames>' . $names . '</definedNames>' : '')
            . '</workbook>';
    }

    private function workbookRels(): string
    {
        $rels = '';
        foreach (array_keys($this->sheets) as $i) {
            $rels .= '<Relationship Id="rId' . ($i + 1) . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' . ($i + 1) . '.xml"/>';
        }
        $rels .= '<Relationship Id="rId' . (count($this->sheets) + 1) . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' . $rels . '</Relationships>';
    }

    private function styles(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts>'
            . '<fonts count="2">'
            . '<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'
            . '<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>'
            . '</fonts>'
            . '<fills count="3">'
            . '<fill><patternFill patternType="none"/></fill>'
            . '<fill><patternFill patternType="gray125"/></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F7"/><bgColor indexed="64"/></patternFill></fill>'
            . '</fills>'
            . '<borders count="2">'
            . '<border><left/><right/><top/><bottom/><diagonal/></border>'
            . '<border><left/><right/><top/><bottom style="thin"><color rgb="FFB6C2D2"/></bottom><diagonal/></border>'
            . '</borders>'
            . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            . '<cellXfs count="7">'
            . '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            . '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>'
            . '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
            . '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
            . '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
            . '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            . '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
            . '</cellXfs>'
            . '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
            . '</styleSheet>';
    }
}
