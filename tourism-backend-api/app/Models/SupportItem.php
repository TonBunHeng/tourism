<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class SupportItem extends Model
{
    use HasFactory;

    public const TYPE_ABOUT = 'about';
    public const TYPE_FAQ = 'faq';
    public const TYPE_HOTLINE = 'hotline';

    public const TYPES = [
        self::TYPE_ABOUT,
        self::TYPE_FAQ,
        self::TYPE_HOTLINE,
    ];

    protected $table = 'support_items';

    protected $fillable = [
        'type',
        'title',
        'subtitle',
        'category',
        'content',
        'tag',
        'dial_number',
        'full_number',
        'hours',
        'location',
        'image_url',
        'sort_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'is_active' => 'boolean',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    /**
     * Default Help Center & Support items matching the public Support portal defaults.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function defaultItems(): array
    {
        return [
            // About Help Center & Support Sections
            [
                'type' => self::TYPE_ABOUT,
                'title' => 'About AngkorVerse Help Center',
                'subtitle' => 'Ministry of Tourism Digital Desk',
                'category' => 'About Support',
                'content' => 'AngkorVerse Help Center connects international and domestic travelers with verified Cambodian heritage information, licensed tour guides, official ticketing rules, and 24/7 rapid-response emergency contacts.',
                'tag' => 'Official Platform',
                'hours' => '24/7 Online Support',
                'location' => 'Phnom Penh & Siem Reap',
                'sort_order' => 1,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_ABOUT,
                'title' => 'Ministry Verified Safety Standards',
                'subtitle' => 'Safe & Sustainable Travel',
                'category' => 'About Support',
                'content' => 'All featured guides, accommodations, and local tour operators adhere to official hospitality standards. For dispute mediation, lost passport reporting, or medical dispatch, contact the Tourist Police or inquiry desk.',
                'tag' => 'Safety Guarantee',
                'hours' => 'Mon - Sun: 07:00 - 20:00',
                'location' => 'All 25 Provinces',
                'sort_order' => 2,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_ABOUT,
                'title' => 'Siem Reap Visitor Information Center',
                'subtitle' => 'On-Ground Traveler Assistance',
                'category' => 'Visitor Centers',
                'content' => 'Need in-person itinerary advice, Angkor Archaeological Park map guidance, or accredited guide matching? Visit our Siem Reap reception office near the Old Market and Royal Residence precinct.',
                'tag' => 'Visitor Center',
                'hours' => 'Daily: 07:00 - 18:00',
                'location' => 'Mondul 3, Sangkat Slor Kram, Siem Reap',
                'sort_order' => 3,
                'is_active' => true,
            ],

            // 24/7 Emergency Hotlines
            [
                'type' => self::TYPE_HOTLINE,
                'title' => 'Tourist Police Department',
                'subtitle' => 'Ministry of Interior & Tourism',
                'category' => 'Emergency',
                'content' => 'Dedicated law enforcement division handling tourist safety, incident reports, theft assistance, and rapid dispute mediation.',
                'tag' => '24/7 Rapid Response',
                'dial_number' => '117',
                'full_number' => '+855 31 322 2117',
                'hours' => '24/7 Nationwide',
                'location' => 'Siem Reap & Phnom Penh',
                'image_url' => 'https://images.unsplash.com/photo-1544644181-1484b3fdfc62?q=80&w=800',
                'sort_order' => 1,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_HOTLINE,
                'title' => 'SAMU Emergency Ambulance',
                'subtitle' => 'Ministry of Health Dispatch',
                'category' => 'Emergency',
                'content' => 'Nationwide emergency ambulance fleet providing rapid medical trauma dispatch, doctor consultation, and referral hospital transport.',
                'tag' => 'Medical Rapid Response',
                'dial_number' => '119',
                'full_number' => '119',
                'hours' => '24/7 Dispatch',
                'location' => 'All 25 Provinces',
                'image_url' => 'https://images.unsplash.com/photo-1587745416684-47953f16f02f?q=80&w=800',
                'sort_order' => 2,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_HOTLINE,
                'title' => 'Fire & Civil Defense',
                'subtitle' => 'Department of Public Safety',
                'category' => 'Emergency',
                'content' => 'National firefighting and civil protection unit handling structural fires, road rescue operations, and flood evacuation services.',
                'tag' => 'Civil Rescue & Fire',
                'dial_number' => '118',
                'full_number' => '118',
                'hours' => '24/7 Standby',
                'location' => 'Nationwide Network',
                'image_url' => 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?q=80&w=800',
                'sort_order' => 3,
                'is_active' => true,
            ],

            // Frequently Asked Questions
            [
                'type' => self::TYPE_FAQ,
                'title' => 'Do I need an Angkor Pass to visit the Angkor Archaeological Park?',
                'category' => 'Passes & Tickets',
                'content' => 'Yes, all international visitors must purchase an official Angkor Pass (1-Day at $37, 3-Day at $62, or 7-Day at $72). Children under 12 years and Cambodian citizens enter free with valid identification.',
                'tag' => 'Angkor Pass',
                'sort_order' => 1,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_FAQ,
                'title' => 'What is the required dress code for visiting ancient Khmer temples and pagodas?',
                'category' => 'Culture & Customs',
                'content' => 'Visitors must dress modestly with shoulders and knees fully covered. Sleeveless tops, tank tops, and short skirts or shorts are strictly prohibited inside temple sanctuaries. Hats and sunglasses must be removed when entering active sacred shrines.',
                'tag' => 'Temple Etiquette',
                'sort_order' => 2,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_FAQ,
                'title' => 'Are US Dollars accepted in Cambodia, or do I need Cambodian Riel (KHR)?',
                'category' => 'Currency & Payments',
                'content' => 'Both US Dollars ($) and Cambodian Riel (៛) are standard currencies across Cambodia. Small change is frequently returned in Riel at an approximate rate of 4,000 KHR = $1 USD. Clean, undamaged USD banknotes without tears or marks are required.',
                'tag' => 'Currency',
                'sort_order' => 3,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_FAQ,
                'title' => 'How do I identify and book an accredited tour guide in Cambodia?',
                'category' => 'Safety & Guides',
                'content' => 'Accredited guides carry an official photo ID license issued by the Ministry of Tourism, typically wearing standard brown uniforms with license cards. You can browse and hire certified guides directly via the AngkorVerses Tour Guides registry.',
                'tag' => 'Licensed Guides',
                'sort_order' => 4,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_FAQ,
                'title' => 'Can I purchase tickets online or do I have to go to the ticket counter?',
                'category' => 'Passes & Tickets',
                'content' => 'Angkor Passes can be purchased at the Angkor Enterprise Official Ticket Center in Siem Reap (open 04:30 - 17:30 daily) or online via the official Angkor Enterprise e-ticketing portal. Avoid purchasing from unauthorized third-party resellers.',
                'tag' => 'Ticketing Portal',
                'sort_order' => 5,
                'is_active' => true,
            ],
            [
                'type' => self::TYPE_FAQ,
                'title' => 'What should I do if I lose my passport or belongings while traveling?',
                'category' => 'Emergency',
                'content' => 'Immediately contact the Tourist Police Hotline at 117 or visit the nearest Tourist Police booth in Siem Reap or Phnom Penh. They will file an official Police Report (required by your embassy for replacement emergency travel documents).',
                'tag' => 'Emergency',
                'sort_order' => 6,
                'is_active' => true,
            ],
        ];
    }

    /**
     * Ensure Help Center tables exist even if migrations have not been run on the local DB yet.
     */
    public static function ensureTablesExist(): void
    {
        if (!Schema::hasTable('support_items')) {
            Schema::create('support_items', function (Blueprint $table) {
                $table->id();
                $table->string('type', 32)->default('faq')->index();
                $table->string('title', 255);
                $table->string('subtitle', 255)->nullable();
                $table->string('category', 100)->default('General')->index();
                $table->text('content');
                $table->string('tag', 100)->nullable();
                $table->string('dial_number', 50)->nullable();
                $table->string('full_number', 100)->nullable();
                $table->string('hours', 100)->nullable();
                $table->string('location', 150)->nullable();
                $table->string('image_url', 500)->nullable();
                $table->integer('sort_order')->default(0);
                $table->boolean('is_active')->default(true)->index();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('support_inquiries')) {
            Schema::create('support_inquiries', function (Blueprint $table) {
                $table->id();
                $table->string('ticket_code', 32)->unique();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('name', 100);
                $table->string('email', 150);
                $table->string('phone', 30)->nullable();
                $table->string('subject', 150)->nullable();
                $table->text('message');
                $table->string('status', 32)->default('open')->index();
                $table->text('admin_notes')->nullable();
                $table->timestamp('resolved_at')->nullable();
                $table->timestamps();
            });
        }
    }

    /**
     * Populate baseline Help Center items once when the table has never been seeded.
     */
    public static function seedDefaultsIfEmpty(): void
    {
        static::ensureTablesExist();

        $alreadySeeded = Schema::hasTable('system_settings')
            && SystemSetting::where('setting_key', 'support_defaults_seeded')->exists();

        if ($alreadySeeded || static::query()->count() > 0) {
            return;
        }

        foreach (static::defaultItems() as $item) {
            static::create($item);
        }

        if (Schema::hasTable('system_settings')) {
            SystemSetting::updateOrCreate(
                ['setting_key' => 'support_defaults_seeded'],
                [
                    'setting_value' => '1',
                    'setting_group' => 'support',
                    'description' => 'Tracks whether initial Help Center & Support items were seeded',
                ]
            );
        }
    }
}
