<?php

use App\Models\Announcement;
use App\Models\ReportExport;
use App\Services\AnnouncementDispatcher;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('announcements:dispatch-due', function (AnnouncementDispatcher $dispatcher) {
    $due = Announcement::due()->orderBy('scheduled_at')->get();

    foreach ($due as $announcement) {
        $result = $dispatcher->dispatch($announcement);
        $this->info("Announcement #{$result->id} \"{$result->title}\": {$result->status} ({$result->recipients_count} recipients)");
    }

    if ($due->isEmpty()) {
        $this->comment('No scheduled announcements are due.');
    }
})->purpose('Send scheduled announcements whose time has come');

Schedule::command('announcements:dispatch-due')->everyMinute()->withoutOverlapping();

Artisan::command('reports:prune-exports', function () {
    $expired = ReportExport::where('status', 'ready')->where('expires_at', '<=', now())->get();

    foreach ($expired as $export) {
        if ($export->file_path) {
            Storage::disk('local')->delete($export->file_path);
        }
        // The history row stays so the export can be run again; only the file goes.
        $export->update(['status' => 'expired', 'file_path' => null]);
    }

    // Exports stuck in "processing" (the request died) are marked failed.
    $stuck = ReportExport::where('status', 'processing')->where('created_at', '<=', now()->subHour())
        ->update(['status' => 'failed', 'error' => 'The export did not finish.', 'completed_at' => now()]);

    $this->info("Removed {$expired->count()} expired export file(s); marked {$stuck} stuck export(s) as failed.");
})->purpose('Delete report export files past their retention period');

Schedule::command('reports:prune-exports')->dailyAt('02:30')->withoutOverlapping();
