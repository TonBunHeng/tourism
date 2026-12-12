<?php

namespace App\Services\Reports\Export;

use RuntimeException;

/** One sheet as a UTF-8 CSV file (with a BOM so Excel shows Khmer text correctly). */
class CsvWriter extends SheetWriter
{
    /** @var resource|null */
    private $handle = null;

    private bool $written = false;

    public function maxSheets(): int
    {
        return 1;
    }

    public function addSheet(string $name, array $columns, iterable $rows, array $options = []): array
    {
        if ($this->written) {
            throw new RuntimeException('A CSV file holds one sheet.');
        }
        $this->written = true;
        $this->handle = fopen($this->path, 'wb');
        if ($this->handle === false) {
            throw new RuntimeException('Could not open the export file for writing.');
        }
        fwrite($this->handle, "\xEF\xBB\xBF");
        fputcsv($this->handle, array_column($columns, 'label'), ',', '"', '');

        $count = 0;
        foreach ($rows as $row) {
            $line = [];
            foreach ($columns as $col) {
                $type = $col['type'] ?? 'string';
                $value = $row[$col['key']] ?? null;
                if (self::isNumericType($type) && ($n = self::numeric($value, $type)) !== null) {
                    $line[] = $type === 'money' ? number_format($n, 2, '.', '') : (string) $n;
                    continue;
                }
                $line[] = self::guardFormula(self::text($value, $type));
            }
            fputcsv($this->handle, $line, ',', '"', '');
            $count++;
        }

        return ['name' => $name, 'rows' => $count, 'truncated' => false];
    }

    public function close(): void
    {
        if ($this->handle === null) {
            // Always leave a valid (empty) file behind.
            file_put_contents($this->path, "\xEF\xBB\xBF");
            return;
        }
        fclose($this->handle);
        $this->handle = null;
    }

    public function __destruct()
    {
        if (is_resource($this->handle)) {
            fclose($this->handle);
        }
    }

    /**
     * Text starting with = + - @ (or a tab / carriage return) is run as a formula by
     * spreadsheet apps. Prefixing an apostrophe keeps user-entered text as plain text.
     */
    private static function guardFormula(string $value): string
    {
        return $value !== '' && str_contains("=+-@\t\r", $value[0]) ? "'" . $value : $value;
    }
}
