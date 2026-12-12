<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\ReportExport;
use App\Models\User;
use App\Services\Reports\Export\CsvWriter;
use App\Services\Reports\Export\DatasetExports;
use App\Services\Reports\Export\SheetWriter;
use App\Services\Reports\Export\XlsxWriter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;
use ZipArchive;

class ReportExportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->travelTo(now()->setDate(2026, 12, 12)->setTime(12, 0));
        Sanctum::actingAs($this->staff());
    }

    protected function tearDown(): void
    {
        Storage::disk('local')->delete(Storage::disk('local')->allFiles());
        parent::tearDown();
    }

    private function staff(array $permissions = ['reports', 'tracking']): User
    {
        return User::create([
            'name' => 'Report Tester',
            'email' => uniqid('report-', true).'@example.test',
            'password_hash' => 'unused-test-password',
            'role' => User::ROLE_ADMIN,
            'status' => 'Active',
            'permissions' => $permissions,
        ]);
    }

    private function payload(array $params = [], string $format = 'xlsx'): array
    {
        return ['kind' => 'datasets', 'format' => $format, 'params' => $params + ['datasets' => ['categories'], 'range' => 'all']];
    }

    private function createExport(array $payload): ReportExport
    {
        $response = $this->postJson('/api/reports/exports', $payload)
            ->assertCreated()->assertJsonPath('data.status', 'ready');

        return ReportExport::findOrFail($response->json('data.id'));
    }

    public function test_csv_exports_every_matching_row_past_the_old_5000_row_limit(): void
    {
        foreach (array_chunk(range(1, 5005), 500) as $ids) {
            DB::table('categories')->insert(array_map(fn ($id) => [
                'name' => "Category {$id}", 'status' => 'Active', 'created_at' => now(), 'updated_at' => now(),
            ], $ids));
        }
        $export = $this->createExport($this->payload([], 'csv'));
        $this->assertSame(5005, $export->row_count);
        $contents = Storage::disk('local')->get($export->file_path);
        $this->assertStringStartsWith("\xEF\xBB\xBF", $contents);
        $this->assertCount(5006, explode("\n", trim($contents)));
        $this->assertStringContainsString('Category 5005', $contents);
        $this->getJson("/api/reports/exports/{$export->id}/download")->assertOk()->assertDownload();
        $this->assertDatabaseHas('audit_logs', ['action' => 'report.exported', 'entity_id' => $export->id]);
    }

    public function test_date_status_and_category_filters_apply_to_downloaded_records(): void
    {
        $id = DB::table('categories')->insertGetId(['name' => 'Included', 'status' => 'Active', 'created_at' => '2026-12-10 08:00:00']);
        DB::table('categories')->insert([
            ['name' => 'Old', 'status' => 'Active', 'created_at' => '2026-11-10 08:00:00'],
            ['name' => 'Inactive', 'status' => 'Inactive', 'created_at' => '2026-12-10 08:00:00'],
        ]);
        $export = $this->createExport($this->payload([
            'range' => 'custom', 'from' => '2026-12-01', 'to' => '2026-12-12', 'status' => 'active', 'category_id' => $id,
        ], 'csv'));
        $this->assertSame(1, $export->row_count);
        $contents = Storage::disk('local')->get($export->file_path);
        $this->assertStringContainsString('Included', $contents);
        $this->assertStringNotContainsString('Inactive', $contents);
        $this->assertStringNotContainsString('Old', $contents);
    }

    public function test_all_datasets_and_detailed_reports_produce_readable_workbooks(): void
    {
        $export = $this->createExport($this->payload(['datasets' => DatasetExports::keys()]));
        $this->assertCount(9, $export->sheets);
        $zip = new ZipArchive;
        $this->assertTrue($zip->open(Storage::disk('local')->path($export->file_path)));
        $workbook = simplexml_load_string($zip->getFromName('xl/workbook.xml'));
        $this->assertSame('Report info', (string) $workbook->sheets->sheet[0]['name']);
        $this->assertCount(10, $workbook->sheets->sheet);
        for ($i = 1; $i <= 10; $i++) {
            $this->assertNotFalse(simplexml_load_string($zip->getFromName("xl/worksheets/sheet{$i}.xml")));
        }
        $zip->close();

        $insights = $this->createExport([
            'kind' => 'insights', 'format' => 'xlsx',
            'params' => ['sections' => ['payments', 'bookings', 'finance', 'rankings', 'users', 'reviews'], 'range' => 'this_month'],
        ]);
        $this->assertGreaterThan(6, count($insights->sheets));
    }

    public function test_audit_export_matches_tracking_filters_and_rolling_window(): void
    {
        foreach ([['admin', 'place_created', now()], ['admin', 'place_created', now()->subDays(8)], ['admin', 'place_updated', now()], ['business_owner', 'place_created', now()]] as [$role, $action, $at]) {
            AuditLog::forceCreate(['user_name' => 'Audit Test', 'user_role' => $role, 'action' => $action, 'created_at' => $at]);
        }
        $params = ['role' => 'admin', 'action' => 'create', 'period' => '7d', 'search' => 'Audit Test'];
        $list = $this->getJson('/api/user-tracking?'.http_build_query($params))->assertOk();
        $export = $this->createExport(['kind' => 'audit', 'format' => 'csv', 'params' => $params + ['range' => 'all']]);
        $this->assertSame(count($list->json('data')), $export->row_count);
        $this->assertSame(1, $export->row_count);
    }

    public function test_export_visibility_and_kind_permissions_are_enforced_on_every_action(): void
    {
        $owner = $this->staff(['reports']);
        Sanctum::actingAs($owner);
        $export = $this->createExport($this->payload());
        $this->postJson('/api/reports/exports', ['kind' => 'audit', 'params' => ['range' => 'all']])->assertForbidden();

        Sanctum::actingAs($this->staff(['reports']));
        $this->getJson('/api/reports/exports')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/reports/exports/{$export->id}")->assertNotFound();
        $this->getJson("/api/reports/exports/{$export->id}/download")->assertNotFound();
        $this->postJson("/api/reports/exports/{$export->id}/rerun")->assertNotFound();
        $this->deleteJson("/api/reports/exports/{$export->id}")->assertNotFound();

        $owner->update(['permissions' => ['tracking']]);
        Sanctum::actingAs($owner->fresh());
        $this->getJson('/api/reports/exports')->assertJsonPath('meta.kinds', ['audit']);
        $this->getJson("/api/reports/exports/{$export->id}/download")->assertNotFound();
        $this->postJson('/api/reports/exports', $this->payload())->assertForbidden();
    }

    public function test_shared_templates_can_be_run_but_only_managed_by_the_owner(): void
    {
        $owner = $this->staff();
        Sanctum::actingAs($owner);
        $payload = $this->payload(['range' => 'this_month']) + ['name' => 'Monthly categories', 'is_shared' => true];
        $id = $this->postJson('/api/reports/templates', $payload)->assertCreated()->json('data.id');
        $privateId = $this->postJson('/api/reports/templates', array_replace($payload, ['is_shared' => false]))->assertCreated()->json('data.id');

        Sanctum::actingAs($this->staff());
        $this->getJson('/api/reports/templates')->assertJsonCount(1, 'data')->assertJsonPath('data.0.can_manage', false);
        $this->postJson('/api/reports/exports', ['template_id' => $privateId])->assertNotFound();
        $this->putJson("/api/reports/templates/{$id}", $payload)->assertForbidden();
        $this->deleteJson("/api/reports/templates/{$id}")->assertForbidden();
        $export = $this->createExport(['template_id' => $id]);
        $this->assertSame($id, $export->template_id);

        Sanctum::actingAs($owner);
        $this->putJson("/api/reports/templates/{$id}", array_replace($payload, ['name' => 'Updated']))->assertOk();
        $this->deleteJson("/api/reports/templates/{$id}")->assertOk();
        $this->assertNull($export->fresh()->template_id);
        Storage::disk('local')->assertExists($export->file_path);
    }

    public function test_relative_template_ranges_are_resolved_at_run_time(): void
    {
        DB::table('categories')->insert([
            ['name' => 'December', 'created_at' => '2026-12-10 08:00:00'],
            ['name' => 'January', 'created_at' => '2027-01-10 08:00:00'],
        ]);
        $template = $this->postJson('/api/reports/templates', $this->payload(['range' => 'this_month'], 'csv') + ['name' => 'Monthly'])->assertCreated();
        $this->travelTo(now()->setDate(2027, 1, 12));
        $export = $this->createExport(['template_id' => $template->json('data.id')]);
        $contents = Storage::disk('local')->get($export->file_path);
        $this->assertSame(1, $export->row_count);
        $this->assertStringContainsString('January', $contents);
        $this->assertStringNotContainsString('December', $contents);
    }

    public function test_expiry_pruning_rerunning_and_deleting_keep_history_consistent(): void
    {
        $export = $this->createExport($this->payload());
        $path = $export->file_path;
        $this->travel(31)->days();
        $this->getJson("/api/reports/exports/{$export->id}")->assertJsonPath('data.status', 'expired');
        $this->getJson("/api/reports/exports/{$export->id}/download")->assertStatus(410);
        $this->artisan('reports:prune-exports')->assertExitCode(0);
        Storage::disk('local')->assertMissing($path);
        $this->assertSame('expired', $export->fresh()->status);
        $rerun = $this->postJson("/api/reports/exports/{$export->id}/rerun")->assertCreated()->assertJsonPath('data.status', 'ready');
        $newExport = ReportExport::findOrFail($rerun->json('data.id'));
        $this->assertNotSame($export->id, $newExport->id);
        $this->deleteJson("/api/reports/exports/{$newExport->id}")->assertOk();
        Storage::disk('local')->assertMissing($newExport->file_path);
        $this->assertDatabaseMissing('report_exports', ['id' => $newExport->id]);
    }

    public function test_invalid_formats_and_ranges_are_rejected_before_history_is_created(): void
    {
        $this->postJson('/api/reports/exports', $this->payload(['datasets' => ['users', 'categories']], 'csv'))->assertUnprocessable();
        $this->postJson('/api/reports/exports', $this->payload(['range' => 'custom', 'from' => '2026-12-12']))->assertUnprocessable();
        $this->postJson('/api/reports/exports', $this->payload(['range' => 'unknown']))->assertUnprocessable();
        $this->assertDatabaseCount('report_exports', 0);
    }

    public function test_writers_preserve_khmer_text_and_do_not_execute_text_as_formulas(): void
    {
        $columns = [['key' => 'name', 'label' => 'Name'], ['key' => 'amount', 'label' => 'Amount', 'type' => 'money']];
        $rows = [['name' => '=1+1', 'amount' => -12.5], ['name' => 'សៀមរាប', 'amount' => 2]];
        $path = Storage::disk('local')->path('safe.csv');
        $csv = new CsvWriter($path);
        $csv->addSheet('Data', $columns, $rows);
        $csv->close();
        $contents = file_get_contents($path);
        $this->assertStringContainsString("'=1+1", $contents);
        $this->assertStringContainsString('-12.50', $contents);
        $this->assertStringContainsString('សៀមរាប', $contents);

        $path = Storage::disk('local')->path('safe.xlsx');
        $xlsx = new XlsxWriter($path);
        $xlsx->addSheet('Data', $columns, $rows);
        $xlsx->close();
        $zip = new ZipArchive;
        $zip->open($path);
        $xml = $zip->getFromName('xl/worksheets/sheet1.xml');
        $this->assertStringContainsString('=1+1', $xml);
        $this->assertStringContainsString('សៀមរាប', $xml);
        $this->assertStringNotContainsString('<f>', $xml);
        $this->assertStringContainsString('<v>-12.5</v>', $xml);
        $zip->close();
    }

    public function test_large_exports_continue_past_the_old_writer_limit_without_losing_rows(): void
    {
        $rows = function () {
            for ($i = 1; $i <= SheetWriter::MAX_ROWS + 1; $i++) {
                yield ['id' => $i];
            }
        };
        $columns = [['key' => 'id', 'label' => 'ID', 'type' => 'int']];
        $csv = new CsvWriter(Storage::disk('local')->path('large.csv'));
        $this->assertSame(SheetWriter::MAX_ROWS + 1, $csv->addSheet('Data', $columns, $rows())['rows']);
        $csv->close();

        $path = Storage::disk('local')->path('large.xlsx');
        $xlsx = new XlsxWriter($path);
        $meta = $xlsx->addSheet('Data', $columns, $rows());
        $xlsx->close();
        $this->assertSame(SheetWriter::MAX_ROWS + 1, $meta['rows']);
        $this->assertSame([SheetWriter::MAX_ROWS, 1], array_column($meta['parts'], 'rows'));
        $this->assertFalse($meta['truncated']);
        $zip = new ZipArchive;
        $zip->open($path);
        $this->assertStringContainsString('<v>200001</v>', $zip->getFromName('xl/worksheets/sheet2.xml'));
        $this->assertStringContainsString('name="Data (2)"', $zip->getFromName('xl/workbook.xml'));
        $zip->close();
    }
}
