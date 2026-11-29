<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database with default Destinations, Tours & Bookings,
     * system settings, and one clean default account per role.
     */
    public function run(): void
    {
        // 1. Core Destinations Foundations (Provinces & Categories)
        $this->call(ProvinceSeeder::class);
        $this->call(CategorySeeder::class);

        // 2. Default Accounts Across the 5 Roles
        //    travel-admin: super_admin (1), admin (1), guide_editor/content-creator (1)
        //    travel-user:  business_owner (1), user/traveler (1)
        $this->call(UserSeeder::class);

        // 3. Destinations Content (Places, Businesses, Events, Galleries)
        $this->call(PlaceSeeder::class);
        $this->call(BusinessSeeder::class);
        $this->call(EventSeeder::class);
        $this->call(GallerySeeder::class);

        // 4. Tours & Bookings
        $this->call(TourSeeder::class);
        $this->call(BookingSeeder::class);

        // 5. Default System Settings & Help Center Content
        $this->call(SystemSettingSeeder::class);
        $this->call(SupportSeeder::class);
    }
}
