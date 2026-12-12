<?php

namespace App\Services\Reports;

use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;

/**
 * The audit-log filters of the Users Tracking page. The list, its PDF data and the
 * server exports all use this, so an export always holds exactly what the list shows.
 */
class AuditLogFilters
{
    /** Roles whose actions are tracked when no role filter is chosen. */
    public const TRACKED_ROLES = ['super_admin', 'admin', 'guide_editor', 'tourism_content_editor', 'business_owner'];

    public const ACTIONS = ['create', 'update', 'delete', 'approve', 'reject', 'auth'];

    public static function rules(): array
    {
        return [
            'role' => 'nullable|string|max:40',
            'action' => 'nullable|string|max:60',
            'entity_type' => 'nullable|string|max:80',
            'user_id' => 'nullable|integer|min:1',
            'search' => 'nullable|string|max:120',
            'period' => 'nullable|in:all,today,7d,30d',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date',
        ];
    }

    /**
     * Applies role / action / entity / user / search filters.
     *
     * @param array{role?:?string, action?:?string, entity_type?:?string, user_id?:?int, search?:?string} $f
     */
    public static function apply(Builder $query, array $f): Builder
    {
        $role = $f['role'] ?? null;
        if (filled($role) && $role !== 'all') {
            $role = User::normalizeRole($role);
            if ($role === 'admin' || $role === 'super_admin') {
                $query->where(fn ($q) => $q
                    ->whereIn('user_role', ['admin', 'super_admin', 'Administrator', 'Super Admin'])
                    ->orWhereHas('user', fn ($uq) => $uq->whereIn('role', ['admin', 'super_admin'])));
            } else {
                $query->where(fn ($q) => $q
                    ->where('user_role', $role)
                    ->orWhereHas('user', fn ($uq) => $uq->where('role', $role)));
            }
        } else {
            $query->where(fn ($q) => $q
                ->whereIn('user_role', self::TRACKED_ROLES)
                ->orWhereHas('user', fn ($uq) => $uq->whereIn('role', self::TRACKED_ROLES)));
        }

        $action = $f['action'] ?? null;
        if (filled($action) && $action !== 'all') {
            // Matches any of the words (OR), grouped so it ANDs with the other filters.
            $like = fn (array $words) => function ($q) use ($words) {
                foreach ($words as $w) {
                    $q->orWhere('action', 'like', "%{$w}%");
                }
            };
            match ($action) {
                'create' => $query->where($like(['create', 'store'])),
                'update' => $query->where($like(['update', 'edit', 'status'])),
                'delete' => $query->where($like(['delete', 'destroy', 'purge'])),
                'approve' => $query->where($like(['approve', 'verify', 'activate', 'unblock'])),
                'reject' => $query->where(fn ($q) => $q
                    ->where('action', 'like', '%reject%')
                    ->orWhere('action', 'like', '%suspend%')
                    ->orWhere(fn ($b) => $b->where('action', 'like', '%block%')->where('action', 'not like', '%unblock%'))),
                'auth' => $query->where($like(['login', 'logout', 'auth'])),
                default => $query->where('action', 'like', '%' . self::escapeLike($action) . '%'),
            };
        }

        $entity = $f['entity_type'] ?? null;
        if (filled($entity) && $entity !== 'all') {
            $query->where('entity_type', $entity);
        }

        if (filled($f['user_id'] ?? null)) {
            $query->where('user_id', (int) $f['user_id']);
        }

        $search = $f['search'] ?? null;
        if (filled($search)) {
            $s = '%' . self::escapeLike($search) . '%';
            $query->where(fn ($q) => $q
                ->where('user_name', 'like', $s)
                ->orWhere('action', 'like', $s)
                ->orWhere('description', 'like', $s)
                ->orWhere('entity_type', 'like', $s)
                ->orWhere('ip_address', 'like', $s));
        }

        return $query;
    }

    /** The page's quick period (today / 7d / 30d) and its custom from / to dates. */
    public static function applyDates(Builder $query, array $f): Builder
    {
        match ($f['period'] ?? null) {
            'today' => $query->whereDate('created_at', Carbon::today()),
            '7d' => $query->where('created_at', '>=', Carbon::now()->subDays(7)),
            '30d' => $query->where('created_at', '>=', Carbon::now()->subDays(30)),
            default => null,
        };
        if (filled($f['date_from'] ?? null)) {
            $query->where('created_at', '>=', Carbon::parse($f['date_from'])->startOfDay());
        }
        if (filled($f['date_to'] ?? null)) {
            $query->where('created_at', '<=', Carbon::parse($f['date_to'])->endOfDay());
        }
        return $query;
    }

    private static function escapeLike(string $value): string
    {
        return addcslashes($value, '%_\\');
    }
}
