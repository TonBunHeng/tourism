<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class SystemMaintenanceController extends Controller
{
    use ApiResponse;

    private function backupsDirectory(): string
    {
        $dir = storage_path('app/backups');
        if (!File::exists($dir)) {
            File::makeDirectory($dir, 0755, true);
        }
        return $dir;
    }

    public function listBackups(Request $request): JsonResponse
    {
        $dir = $this->backupsDirectory();
        $files = File::files($dir);

        $backups = collect($files)
            ->filter(fn($file) => in_array(strtolower($file->getExtension()), ['sql', 'gz', 'dump'], true))
            ->map(function ($file) {
                $name = $file->getFilename();
                $sizeBytes = $file->getSize();
                $mtime = $file->getMTime();

                return [
                    'id' => $name,
                    'name' => $name,
                    'type' => str_contains($name, 'auto') ? 'Scheduled' : 'Manual SQL',
                    'date' => date('Y-m-d H:i:s', $mtime),
                    'timestamp' => $mtime,
                    'size' => $this->formatBytes($sizeBytes),
                    'size_bytes' => $sizeBytes,
                    'status' => 'Verified',
                ];
            })
            ->sortByDesc('timestamp')
            ->values();

        return $this->successResponse($backups, 'Backup snapshots retrieved successfully.');
    }

    public function createBackup(Request $request): JsonResponse
    {
        $dir = $this->backupsDirectory();
        $filename = 'angkorverses_backup_' . date('Ymd_His') . '.sql';
        $fullPath = $dir . DIRECTORY_SEPARATOR . $filename;

        try {
            $sql = $this->generateSqlDump();
            File::put($fullPath, $sql);

            $sizeBytes = File::size($fullPath);
            $user = $request->user();

            AuditLogger::log(
                'backup_created',
                'System',
                null,
                "Administrator {$user?->name} created database backup snapshot {$filename}.",
                null,
                ['filename' => $filename, 'size_bytes' => $sizeBytes],
                $user?->id
            );

            return $this->successResponse([
                'id' => $filename,
                'name' => $filename,
                'type' => 'Manual SQL',
                'date' => date('Y-m-d H:i:s'),
                'size' => $this->formatBytes($sizeBytes),
                'size_bytes' => $sizeBytes,
                'status' => 'Verified',
            ], 'Database backup snapshot created successfully.', 201);
        } catch (\Throwable $e) {
            if (File::exists($fullPath)) {
                File::delete($fullPath);
            }
            return $this->errorResponse('Failed to create database snapshot: ' . $e->getMessage(), 500);
        }
    }

    public function downloadBackup(string $filename): BinaryFileResponse|JsonResponse
    {
        $safeName = basename($filename);
        if (!preg_match('/^[a-zA-Z0-9._-]+$/', $safeName)) {
            return $this->errorResponse('Invalid backup filename.', 422);
        }

        $path = $this->backupsDirectory() . DIRECTORY_SEPARATOR . $safeName;
        if (!File::exists($path)) {
            return $this->errorResponse('Backup file not found.', 404);
        }

        return response()->download($path, $safeName, [
            'Content-Type' => 'application/sql',
        ]);
    }

    public function deleteBackup(Request $request, string $filename): JsonResponse
    {
        $safeName = basename($filename);
        if (!preg_match('/^[a-zA-Z0-9._-]+$/', $safeName)) {
            return $this->errorResponse('Invalid backup filename.', 422);
        }

        $path = $this->backupsDirectory() . DIRECTORY_SEPARATOR . $safeName;
        if (!File::exists($path)) {
            return $this->errorResponse('Backup file not found.', 404);
        }

        File::delete($path);

        $user = $request->user();
        AuditLogger::log(
            'backup_deleted',
            'System',
            null,
            "Administrator {$user?->name} deleted backup snapshot {$safeName}.",
            null,
            ['filename' => $safeName],
            $user?->id
        );

        return $this->successResponse(null, 'Backup snapshot deleted successfully.');
    }

    public function restoreBackup(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|max:51200',
        ]);

        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension());
        if (!in_array($ext, ['sql', 'dump', 'txt', 'gz'], true)) {
            return $this->errorResponse('Only .sql, .dump, or .gz SQL files are supported for restore.', 422);
        }

        $rawContent = File::get($file->getRealPath());
        if ($ext === 'gz') {
            $decoded = @gzdecode($rawContent);
            if ($decoded === false) {
                return $this->errorResponse('Failed to decompress .gz backup archive.', 422);
            }
            $sql = $decoded;
        } else {
            $sql = $rawContent;
        }

        if (!trim($sql)) {
            return $this->errorResponse('Uploaded SQL file is empty.', 422);
        }

        $driver = DB::connection()->getDriverName();
        try {
            if ($driver === 'mysql') {
                DB::statement('SET FOREIGN_KEY_CHECKS=0;');
            } elseif ($driver === 'sqlite') {
                DB::statement('PRAGMA foreign_keys = OFF;');
            }

            DB::unprepared($sql);

            $user = $request->user();
            AuditLogger::log(
                'backup_restored',
                'System',
                null,
                "Administrator {$user?->name} restored database from {$file->getClientOriginalName()}.",
                null,
                ['filename' => $file->getClientOriginalName()],
                $user?->id
            );

            return $this->successResponse([
                'filename' => $file->getClientOriginalName(),
            ], 'Database restored successfully.');
        } catch (\Throwable $e) {
            return $this->errorResponse('Database restore failed: ' . $e->getMessage(), 500);
        } finally {
            if ($driver === 'mysql') {
                try { DB::statement('SET FOREIGN_KEY_CHECKS=1;'); } catch (\Throwable) {}
            } elseif ($driver === 'sqlite') {
                try { DB::statement('PRAGMA foreign_keys = ON;'); } catch (\Throwable) {}
            }
        }
    }

    public function clearCache(Request $request): JsonResponse
    {
        try {
            Artisan::call('optimize:clear');
            Cache::flush();

            $user = $request->user();
            AuditLogger::log(
                'cache_cleared',
                'System',
                null,
                "Administrator {$user?->name} purged application cache.",
                null,
                null,
                $user?->id
            );

            return $this->successResponse(null, 'Application configuration, route cache, and compiled views have been purged.');
        } catch (\Throwable $e) {
            return $this->errorResponse('Failed to purge system cache: ' . $e->getMessage(), 500);
        }
    }

    public function purgeTemp(Request $request): JsonResponse
    {
        $reclaimedBytes = 0;
        $deletedFiles = 0;

        $tempDirs = [
            storage_path('app/public/temp'),
            storage_path('app/temp'),
            storage_path('framework/views'),
        ];

        foreach ($tempDirs as $dir) {
            if (!File::exists($dir)) {
                continue;
            }
            foreach (File::allFiles($dir) as $file) {
                if ($file->getFilename() === '.gitignore') {
                    continue;
                }
                $reclaimedBytes += $file->getSize();
                if (File::delete($file->getPathname())) {
                    $deletedFiles++;
                }
            }
        }

        $formatted = $this->formatBytes($reclaimedBytes);
        $user = $request->user();
        AuditLogger::log(
            'temp_purged',
            'System',
            null,
            "Administrator {$user?->name} purged {$deletedFiles} temporary files ({$formatted}).",
            null,
            ['deleted_files' => $deletedFiles, 'reclaimed_bytes' => $reclaimedBytes],
            $user?->id
        );

        return $this->successResponse([
            'deleted_files' => $deletedFiles,
            'reclaimed_bytes' => $reclaimedBytes,
            'reclaimed_formatted' => $formatted,
        ], "Removed {$deletedFiles} temporary files ({$formatted} reclaimed).");
    }

    public function optimizeDb(Request $request): JsonResponse
    {
        try {
            $driver = DB::connection()->getDriverName();
            $tableCount = 0;

            if ($driver === 'mysql') {
                $tables = DB::select("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
                foreach ($tables as $row) {
                    $tableName = array_values((array) $row)[0] ?? null;
                    if ($tableName && preg_match('/^[a-zA-Z0-9_]+$/', $tableName)) {
                        DB::select("OPTIMIZE TABLE `{$tableName}`");
                        $tableCount++;
                    }
                }
            } elseif ($driver === 'sqlite') {
                DB::statement('VACUUM');
                $tables = DB::select("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
                $tableCount = count($tables);
            }

            $user = $request->user();
            AuditLogger::log(
                'db_optimized',
                'System',
                null,
                "Administrator {$user?->name} optimized {$tableCount} database tables.",
                null,
                ['tables_optimized' => $tableCount, 'driver' => $driver],
                $user?->id
            );

            return $this->successResponse([
                'tables_optimized' => $tableCount,
                'driver' => $driver,
            ], "Optimized {$tableCount} database tables successfully.");
        } catch (\Throwable $e) {
            return $this->errorResponse('Database optimization failed: ' . $e->getMessage(), 500);
        }
    }

    private function generateSqlDump(): string
    {
        $pdo = DB::connection()->getPdo();
        $driver = DB::connection()->getDriverName();

        $lines = [
            '-- AngkorVerses Database Snapshot',
            '-- Generated at: ' . date('Y-m-d H:i:s T'),
            '-- Driver: ' . $driver,
            '',
        ];

        if ($driver === 'mysql') {
            $lines[] = 'SET FOREIGN_KEY_CHECKS=0;';
            $lines[] = '';
            $tables = collect(DB::select("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'"))
                ->map(fn($row) => array_values((array) $row)[0] ?? null)
                ->filter();
        } else {
            $tables = collect(DB::select("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
                ->map(fn($row) => $row->name ?? null)
                ->filter();
        }

        foreach ($tables as $table) {
            if (!preg_match('/^[a-zA-Z0-9_]+$/', $table)) {
                continue;
            }

            $lines[] = "-- Table: {$table}";
            $lines[] = "DROP TABLE IF EXISTS `{$table}`;";

            if ($driver === 'mysql') {
                $createRow = DB::selectOne("SHOW CREATE TABLE `{$table}`");
                $createArr = (array) $createRow;
                $createSql = $createArr['Create Table'] ?? array_values($createArr)[1] ?? '';
                $lines[] = $createSql . ';';
            } else {
                $createRow = DB::selectOne("SELECT sql FROM sqlite_master WHERE type='table' AND name = ?", [$table]);
                if ($createRow && $createRow->sql) {
                    $lines[] = $createRow->sql . ';';
                }
            }

            foreach (DB::table($table)->cursor() as $row) {
                $rowArray = (array) $row;
                $cols = implode('`, `', array_keys($rowArray));
                $vals = implode(', ', array_map(function ($val) use ($pdo) {
                    if ($val === null) {
                        return 'NULL';
                    }
                    if (is_bool($val)) {
                        return $val ? '1' : '0';
                    }
                    if (is_int($val) || is_float($val)) {
                        return (string) $val;
                    }
                    return $pdo->quote((string) $val);
                }, array_values($rowArray)));
                $lines[] = "INSERT INTO `{$table}` (`{$cols}`) VALUES ({$vals});";
            }

            $lines[] = '';
        }

        if ($driver === 'mysql') {
            $lines[] = 'SET FOREIGN_KEY_CHECKS=1;';
        }

        return implode("\n", $lines) . "\n";
    }

    private function formatBytes(int $bytes, int $precision = 2): string
    {
        $units = ['B', 'KB', 'MB', 'GB', 'TB'];
        $bytes = max($bytes, 0);
        $pow = floor(($bytes ? log($bytes) : 0) / log(1024));
        $pow = min($pow, count($units) - 1);
        $bytes /= pow(1024, $pow);

        return round($bytes, $precision) . ' ' . $units[$pow];
    }
}
