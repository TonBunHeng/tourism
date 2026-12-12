<?php

namespace App\Services\Reports\Export;

use Carbon\CarbonInterface;
use RuntimeException;

/**
 * Writes report sheets to a file. Rows are streamed: a writer never holds a whole
 * sheet in memory, so exports are complete however many rows they have.
 *
 * A column is ['key' => string, 'label' => string, 'type' => one of TYPES, 'width' => ?int].
 * A row is an array keyed by column key.
 */
abstract class SheetWriter
{
    public const TYPES = ['string', 'text', 'id', 'int', 'number', 'money', 'percent', 'datetime', 'date', 'bool'];

    /** Excel data rows per sheet; larger datasets continue on additional sheets. */
    public const MAX_ROWS = 200000;

    public function __construct(protected string $path)
    {
    }

    public static function for(string $format, string $path): self
    {
        return match ($format) {
            'xlsx' => new XlsxWriter($path),
            'csv' => new CsvWriter($path),
            default => throw new RuntimeException("Unsupported export format [{$format}]."),
        };
    }

    /**
     * Adds one sheet. $options: freeze (bool, default true), filter (bool, default true),
     * first (bool: place it before the sheets already added).
     *
     * @return array{name:string, rows:int, truncated:bool}
     */
    abstract public function addSheet(string $name, array $columns, iterable $rows, array $options = []): array;

    /** Finishes the file. */
    abstract public function close(): void;

    /** How many data sheets this format can hold (CSV holds one). */
    abstract public function maxSheets(): int;

    /** Plain-text form of a cell, used by CSV and by text cells in XLSX. */
    protected static function text(mixed $value, string $type): string
    {
        if ($value === null) {
            return '';
        }
        if ($value instanceof CarbonInterface) {
            return $type === 'date' ? $value->format('Y-m-d') : $value->format('Y-m-d H:i');
        }
        if ($type === 'bool') {
            return $value ? 'Yes' : 'No';
        }
        if (is_array($value) || is_object($value)) {
            $value = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
        $value = (string) $value;

        if (($type === 'datetime' || $type === 'date') && $value !== '') {
            $time = strtotime($value);
            if ($time !== false) {
                return date($type === 'date' ? 'Y-m-d' : 'Y-m-d H:i', $time);
            }
        }

        return $value;
    }

    /** Numeric value of a cell, or null when it is empty or not a number. */
    protected static function numeric(mixed $value, string $type): int|float|null
    {
        if ($value === null || $value === '' || ! is_numeric($value)) {
            return null;
        }
        return in_array($type, ['int', 'id'], true) ? (int) $value : (float) $value;
    }

    protected static function isNumericType(string $type): bool
    {
        return in_array($type, ['id', 'int', 'number', 'money', 'percent'], true);
    }
}
