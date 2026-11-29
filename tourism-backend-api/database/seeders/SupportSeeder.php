<?php

namespace Database\Seeders;

use App\Models\SupportItem;
use Illuminate\Database\Seeder;

class SupportSeeder extends Seeder
{
    /**
     * Seed default Help Center & Support items (About, Hotlines, and FAQs).
     */
    public function run(): void
    {
        SupportItem::seedDefaultsIfEmpty();
    }
}
