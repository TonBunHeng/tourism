<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    /**
     * Seed the 5 default role accounts:
     * - travel-admin: 1 super_admin, 1 admin, 1 guide_editor (content creator)
     * - travel-user:  1 business_owner, 1 user (traveler)
     */
    public function run(): void
    {
        $password = Hash::make('password123');
        $createdAt = '2026-01-10 08:30:00';

        $users = [
            // travel-admin: Super Admin (1)
            [
                'email' => 'admin@tourism.gov.kh',
                'name' => 'Ton Bunheng',
                'phone' => '+855 12 345 678',
                'password_hash' => $password,
                'avatar' => null,
                'role' => User::ROLE_SUPER_ADMIN,
                'status' => 'Active',
                'location' => 'Phnom Penh',
                'verified' => true,
                'two_factor_auth' => true,
                'subscription' => 'Premium',
                'activity_level' => 'High',
                'bio' => 'Lead Administrator & Technical Architect for the AngkorVerses Tourism Information System.',
                'last_active_at' => now(),
            ],

            // travel-admin: Admin (1)
            [
                'email' => 'staff.admin@tourism.gov.kh',
                'name' => 'Kosal Visal',
                'phone' => '+855 23 888 123',
                'password_hash' => $password,
                'avatar' => null,
                'role' => User::ROLE_ADMIN,
                'status' => 'Active',
                'location' => 'Phnom Penh',
                'verified' => true,
                'two_factor_auth' => true,
                'subscription' => 'Premium',
                'activity_level' => 'High',
                'bio' => 'National tourism business verification and regional operator compliance supervisor.',
                'last_active_at' => now()->subMinutes(5),
            ],

            // travel-admin: Content Creator / Tour Guide (1)
            [
                'email' => 'sopheaktra@tourism.gov.kh',
                'name' => 'Sophal Sopheaktra',
                'phone' => '+855 92 888 999',
                'password_hash' => $password,
                'avatar' => null,
                'role' => User::ROLE_GUIDE_EDITOR,
                'status' => 'Active',
                'location' => 'Siem Reap',
                'license_no' => 'MOT-SR-2018-042',
                'languages' => ['Khmer', 'English', 'French'],
                'daily_rate' => 45.00,
                'experience_years' => 14,
                'specialties' => 'Senior Khmer Culture & UNESCO World Heritage Certified Tour Guide with 14 years experience at Angkor Archaeological Park.',
                'rating' => 4.98,
                'reviews_count' => 284,
                'verified' => true,
                'subscription' => 'Premium',
                'activity_level' => 'High',
                'bio' => 'Senior Khmer Culture & UNESCO World Heritage Certified Tour Guide with 14 years experience at Angkor Archaeological Park.',
                'last_active_at' => now()->subMinutes(10),
            ],

            // travel-user: Owner User (1)
            [
                'email' => 'owner@angkor-restaurant.com',
                'name' => 'Sokha Chanthou',
                'phone' => '+855 63 963 888',
                'password_hash' => $password,
                'avatar' => null,
                'role' => User::ROLE_BUSINESS_OWNER,
                'status' => 'Active',
                'location' => 'Siem Reap',
                'verified' => true,
                'two_factor_auth' => true,
                'subscription' => 'Premium',
                'activity_level' => 'High',
                'bio' => 'Proprietor of Angkor Heritage Dining, Burger Bistro, and Tonle Sap Luxury Cruises.',
                'last_active_at' => now()->subMinutes(20),
            ],

            // travel-user: Travel User (1)
            [
                'email' => 'vit.vong@example.com',
                'name' => 'VIT Vong',
                'phone' => '+1 555 123 4567',
                'password_hash' => $password,
                'avatar' => null,
                'role' => User::ROLE_USER,
                'status' => 'Active',
                'location' => 'Phnom Penh',
                'verified' => true,
                'two_factor_auth' => false,
                'subscription' => 'Premium',
                'activity_level' => 'High',
                'reviews_count' => 0,
                'bio' => 'Traveler exploring Cambodia cultural heritage and destinations.',
                'last_active_at' => now()->subMinutes(1),
            ],
        ];

        foreach ($users as $data) {
            $data['created_at'] = $createdAt;
            $data['updated_at'] = $createdAt;
            $data['email_verified_at'] = $createdAt;

            User::updateOrCreate(
                ['email' => $data['email']],
                $data
            );
        }
    }
}
