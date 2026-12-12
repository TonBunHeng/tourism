<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\GalleryMediaResource;
use App\Models\Category;
use App\Models\GalleryMedia;
use App\Models\GalleryMediaTag;
use App\Models\Place;
use App\Services\AuditLogger;
use App\Traits\ApiResponse;
use App\Traits\HandlesGalleryComments;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class GalleryController extends Controller
{
    use ApiResponse, HandlesGalleryComments;

    public function index(Request $request): JsonResponse
    {
        $query = GalleryMedia::with(['category', 'place', 'uploader', 'tags', 'allComments', 'likes']);

        if ($search = $request->query('search')) {
            $query->where('title', 'like', "%{$search}%");
        }

        if ($type = $request->query('type')) {
            if ($type !== 'All') {
                $query->where('type', strtolower($type));
            }
        }

        if ($categoryId = $request->query('category_id')) {
            $query->where('category_id', $categoryId);
        } elseif ($category = $request->query('category')) {
            if ($category !== 'All') {
                $catModel = Category::where('name', $category)->first();
                if ($catModel) {
                    $query->where('category_id', $catModel->id);
                } else {
                    $query->where('id', 0); // No match
                }
            }
        }

        if ($placeId = $request->query('place_id')) {
            $query->where('place_id', $placeId);
        }

        if ($status = $request->query('status')) {
            if ($status !== 'All') {
                $query->where('status', $status);
            }
        }

        $perPage = (int) $request->query('per_page', 12);
        $media = $query->orderBy('id', 'desc')->paginate($perPage);

        return $this->successResponse(GalleryMediaResource::collection($media), 'Gallery media retrieved successfully.', 200, [
            'total' => $media->total(),
            'per_page' => $media->perPage(),
            'current_page' => $media->currentPage(),
            'last_page' => $media->lastPage(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        // Auto-resolve category_id from category string
        if (!$request->has('category_id') && $request->has('category')) {
            $cat = Category::where('name', $request->input('category'))->first();
            if ($cat) {
                $request->merge(['category_id' => $cat->id]);
            }
        }

        if (!$request->has('type')) {
            $request->merge(['type' => 'image']);
        } else {
            $request->merge(['type' => strtolower($request->input('type'))]);
        }

        if (!$request->has('status')) {
            $request->merge(['status' => 'Published']);
        }

        if (!$request->has('file_size') && $request->has('size')) {
            $request->merge(['file_size' => $request->input('size')]);
        }

        $validated = $request->validate([
            'title' => 'required|string|max:150',
            'type' => ['required', Rule::in(['image', 'video'])],
            'url' => 'required|string',
            'category_id' => 'nullable|exists:categories,id',
            'place_id' => 'nullable|exists:places,id',
            'file_size' => 'nullable|string|max:30',
            'dimensions' => 'nullable|string|max:30',
            'status' => ['required', Rule::in(['Published', 'Draft'])],
            'tags' => 'nullable|array',
            'tags.*' => 'string|max:50',
        ]);

        $tags = $validated['tags'] ?? ['Cambodia', 'Tourism'];
        unset($validated['tags']);

        $validated['uploaded_by_user_id'] = $request->user()?->id ?? 1;

        $media = GalleryMedia::create($validated);

        foreach ($tags as $tagName) {
            GalleryMediaTag::create([
                'media_id' => $media->id,
                'tag_name' => $tagName,
            ]);
        }

        $media->load(['category', 'place', 'uploader', 'tags']);

        AuditLogger::log(
            'gallery_media_created',
            'GalleryMedia',
            $media->id,
            "Uploaded {$media->type} '{$media->title}'",
            null,
            $validated + ['tags' => $tags]
        );

        return $this->successResponse(new GalleryMediaResource($media), 'Media uploaded successfully.', 201);
    }

    public function show(string $id): JsonResponse
    {
        $media = GalleryMedia::with(['category', 'place', 'uploader', 'tags', 'allComments', 'likes'])->find($id);

        if (!$media) {
            return $this->errorResponse('Gallery item not found.', 404);
        }

        $media->increment('views_count');

        return $this->successResponse(new GalleryMediaResource($media), 'Gallery item retrieved successfully.');
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $media = GalleryMedia::find($id);

        if (!$media) {
            return $this->errorResponse('Gallery item not found.', 404);
        }

        if (!$request->has('category_id') && $request->has('category')) {
            $cat = Category::where('name', $request->input('category'))->first();
            if ($cat) {
                $request->merge(['category_id' => $cat->id]);
            }
        }

        if ($request->has('type')) {
            $request->merge(['type' => strtolower($request->input('type'))]);
        }

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:150',
            'type' => ['sometimes', Rule::in(['image', 'video'])],
            'url' => 'sometimes|required|string',
            'category_id' => 'nullable|exists:categories,id',
            'place_id' => 'nullable|exists:places,id',
            'file_size' => 'nullable|string|max:30',
            'dimensions' => 'nullable|string|max:30',
            'status' => ['sometimes', Rule::in(['Published', 'Draft'])],
            'tags' => 'nullable|array',
            'tags.*' => 'string|max:50',
        ]);

        $oldValues = $media->only(array_diff(array_keys($validated), ['tags']));
        $newValues = $validated;

        if (isset($validated['tags'])) {
            $oldValues['tags'] = GalleryMediaTag::where('media_id', $media->id)->pluck('tag_name')->all();
            GalleryMediaTag::where('media_id', $media->id)->delete();
            foreach ($validated['tags'] as $tagName) {
                GalleryMediaTag::create([
                    'media_id' => $media->id,
                    'tag_name' => $tagName,
                ]);
            }
            unset($validated['tags']);
        }

        $media->update($validated);
        $media->load(['category', 'place', 'uploader', 'tags']);

        AuditLogger::log(
            'gallery_media_updated',
            'GalleryMedia',
            $media->id,
            "Updated gallery item '{$media->title}'",
            $oldValues,
            $newValues
        );

        return $this->successResponse(new GalleryMediaResource($media), 'Gallery item updated successfully.');
    }

    public function destroy(string $id): JsonResponse
    {
        $media = GalleryMedia::find($id);

        if (!$media) {
            return $this->errorResponse('Gallery item not found.', 404);
        }

        $snapshot = $media->only(['title', 'type', 'url', 'category_id', 'place_id', 'status', 'uploaded_by_user_id']);
        GalleryMediaTag::where('media_id', $media->id)->delete();
        $media->delete();

        AuditLogger::log(
            'gallery_media_deleted',
            'GalleryMedia',
            (int) $id,
            "Deleted gallery item '{$snapshot['title']}'",
            $snapshot,
            null
        );

        return $this->successResponse(null, 'Gallery item deleted successfully.');
    }
}
