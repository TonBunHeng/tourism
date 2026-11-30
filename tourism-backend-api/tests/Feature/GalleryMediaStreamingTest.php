<?php

namespace Tests\Feature;

use App\Models\GalleryMedia;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GalleryMediaStreamingTest extends TestCase
{
    use RefreshDatabase;

    public function test_local_gallery_video_exposes_stream_url_and_supports_byte_range_streaming(): void
    {
        Storage::fake('public');

        $uploader = User::create([
            'name' => 'Guide Uploader',
            'email' => 'uploader@test.com',
            'password_hash' => Hash::make('password123'),
            'role' => User::ROLE_GUIDE_EDITOR,
            'status' => 'Active',
        ]);

        $fakeMp4Content = str_repeat('0123456789ABCDEF', 8); // 128 bytes
        Storage::disk('public')->put('gallery/test-video.mp4', $fakeMp4Content);

        $media = GalleryMedia::create([
            'title' => 'Test Angkor Video',
            'type' => 'video',
            'url' => '/storage/gallery/test-video.mp4',
            'uploaded_by_user_id' => $uploader->id,
            'status' => 'Published',
        ]);

        // List endpoint includes stream_url for local video
        $listRes = $this->getJson('/api/travel/galleries');
        $listRes->assertStatus(200);
        $this->assertStringEndsWith(
            "/api/travel/galleries/{$media->id}/media",
            $listRes->json('data.0.stream_url')
        );

        // Full 200 stream includes Accept-Ranges and Content-Type
        $fullRes = $this->get("/api/travel/galleries/{$media->id}/media");
        $fullRes->assertStatus(200);
        $fullRes->assertHeader('Accept-Ranges', 'bytes');
        $fullRes->assertHeader('Content-Type', 'video/mp4');
        $fullRes->assertHeader('Content-Length', '128');

        // Range 206 Partial Content stream
        $rangeRes = $this->get("/api/travel/galleries/{$media->id}/media", [
            'Range' => 'bytes=0-15',
        ]);
        $rangeRes->assertStatus(206);
        $rangeRes->assertHeader('Accept-Ranges', 'bytes');
        $rangeRes->assertHeader('Content-Range', 'bytes 0-15/128');
        $rangeRes->assertHeader('Content-Length', '16');
        $this->assertEquals(substr($fakeMp4Content, 0, 16), $rangeRes->streamedContent());
    }
}
