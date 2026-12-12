<?php

namespace App\Services;

use App\Models\Announcement;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class AnnouncementDispatcher
{
    private const CHUNK_SIZE = 500;

    /**
     * Role spellings per audience. Roles are normalized to snake_case by a
     * migration, but legacy spellings are kept so older rows still match.
     */
    private const AUDIENCE_ROLES = [
        'tourists' => ['user', 'User', 'tourist', 'traveler', 'member'],
        'business_owners' => ['business_owner', 'Business Owner', 'business', 'owner'],
        'guides' => ['guide_editor', 'Guide / Editor', 'tourism_content_editor', 'content_editor', 'guide', 'editor'],
        'staff' => ['admin', 'Admin', 'administrator', 'super_admin', 'Super Admin', 'superadmin'],
    ];

    /**
     * Which per-user notification setting lets a user opt out of a category.
     * Safety announcements ignore opt-outs.
     */
    private const CATEGORY_SETTING = [
        'Offers' => 'promotions_enabled',
        'Events' => 'events_enabled',
        'General' => 'system_enabled',
        'System' => 'system_enabled',
    ];

    /**
     * Active users the announcement targets, before notification opt-outs.
     */
    public function audienceQuery(string $audience, array $filter = []): Builder
    {
        $query = User::query()->where('status', 'Active');

        switch ($audience) {
            case 'all':
                break;

            case 'tourists':
            case 'business_owners':
            case 'guides':
            case 'staff':
                $query->whereIn('role', self::AUDIENCE_ROLES[$audience]);
                break;

            case 'business_customers':
                $businessId = (int) ($filter['business_id'] ?? 0);
                $query->whereIn('id', function ($sub) use ($businessId) {
                    $sub->select('user_id')
                        ->from('bookings')
                        ->where('business_id', $businessId)
                        ->whereNotNull('user_id');
                });
                break;

            case 'specific_users':
                $ids = array_values(array_filter(array_map('intval', (array) ($filter['user_ids'] ?? []))));
                $query->whereIn('id', $ids ?: [0]);
                break;

            default:
                $query->whereRaw('1 = 0');
        }

        return $query;
    }

    /**
     * Narrow an audience query to users who have not opted out of the category.
     */
    public function applyOptOuts(Builder $query, string $category): Builder
    {
        $setting = self::CATEGORY_SETTING[$category] ?? null;
        if ($setting === null) {
            return $query;
        }

        return $query->whereNotIn('id', function ($sub) use ($setting) {
            $sub->select('user_id')
                ->from('user_notification_settings')
                ->where($setting, false);
        });
    }

    /**
     * Counts shown in the compose form before sending.
     *
     * @return array{targeted:int, deliverable:int, opted_out:int, with_email:int}
     */
    public function preview(string $audience, array $filter, string $category): array
    {
        $targeted = $this->audienceQuery($audience, $filter)->count();
        $deliverableQuery = $this->applyOptOuts($this->audienceQuery($audience, $filter), $category);
        $deliverable = (clone $deliverableQuery)->count();
        $withEmail = (clone $deliverableQuery)->whereNotNull('email')->where('email', '!=', '')->count();

        return [
            'targeted' => $targeted,
            'deliverable' => $deliverable,
            'opted_out' => max(0, $targeted - $deliverable),
            'with_email' => $withEmail,
        ];
    }

    /**
     * Deliver an announcement now. Safe to call twice: only the caller that
     * moves the row out of "scheduled" does the work.
     */
    public function dispatch(Announcement $announcement): Announcement
    {
        $claimed = Announcement::where('id', $announcement->id)
            ->where('status', Announcement::STATUS_SCHEDULED)
            ->update(['status' => Announcement::STATUS_SENDING, 'updated_at' => now()]);

        if ($claimed === 0) {
            return $announcement->refresh();
        }

        $announcement->refresh();
        $filter = $announcement->audience_filter ?? [];

        try {
            $targeted = $this->audienceQuery($announcement->audience, $filter)->count();
            $recipients = $this->applyOptOuts(
                $this->audienceQuery($announcement->audience, $filter),
                $announcement->category
            );

            $delivered = 0;
            $emailed = 0;

            $recipients->select(['id', 'name', 'email'])
                ->chunkById(self::CHUNK_SIZE, function ($users) use ($announcement, &$delivered, &$emailed) {
                    $this->insertNotifications($announcement, $users);
                    $delivered += $users->count();

                    if ($announcement->send_email) {
                        $emailed += $this->sendEmails($announcement, $users);
                    }
                });

            $announcement->forceFill([
                'status' => Announcement::STATUS_SENT,
                'sent_at' => now(),
                'recipients_count' => $delivered,
                'skipped_count' => max(0, $targeted - $delivered),
                'emailed_count' => $emailed,
                'failure_reason' => null,
            ])->save();
        } catch (\Throwable $e) {
            Log::error('Announcement dispatch failed', [
                'announcement_id' => $announcement->id,
                'error' => $e->getMessage(),
            ]);

            $announcement->forceFill([
                'status' => Announcement::STATUS_FAILED,
                'failure_reason' => mb_substr($e->getMessage(), 0, 1000),
            ])->save();
        }

        return $announcement;
    }

    /**
     * Remove the in-app notifications an announcement created. Emails already
     * sent cannot be recalled.
     */
    public function recall(Announcement $announcement): int
    {
        return Notification::where('type', 'announcement')
            ->where('data->announcement_id', $announcement->id)
            ->delete();
    }

    private function insertNotifications(Announcement $announcement, $users): void
    {
        $now = now();
        $data = json_encode(['announcement_id' => $announcement->id]);

        $rows = $users->map(fn (User $user) => [
            'user_id' => $user->id,
            'type' => 'announcement',
            'category' => $announcement->category,
            'title' => $announcement->title,
            'description' => $announcement->message,
            'link' => $announcement->link,
            'read' => false,
            'read_at' => null,
            'data' => $data,
            'created_at' => $now,
            'updated_at' => $now,
        ])->all();

        DB::table('notifications')->insert($rows);
    }

    private function sendEmails(Announcement $announcement, $users): int
    {
        $sent = 0;
        $appName = config('app.name', 'AngkorVerses');
        $body = $announcement->message;
        if ($announcement->link) {
            $body .= "\n\n" . $announcement->link;
        }

        foreach ($users as $user) {
            if (empty($user->email) || !filter_var($user->email, FILTER_VALIDATE_EMAIL)) {
                continue;
            }

            try {
                Mail::raw($body, function ($message) use ($user, $announcement, $appName) {
                    $message->to($user->email, $user->name)
                        ->subject("[{$appName}] {$announcement->title}");
                });
                $sent++;
            } catch (\Throwable $e) {
                Log::warning('Announcement email failed', [
                    'announcement_id' => $announcement->id,
                    'user_id' => $user->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        return $sent;
    }
}
