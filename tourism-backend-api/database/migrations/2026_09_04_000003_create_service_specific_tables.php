<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Hotel Rooms
        Schema::create('hotel_rooms', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name', 150);
            $table->string('room_type', 50)->default('standard'); // standard, deluxe, suite, family, villa
            $table->text('description')->nullable();
            $table->unsignedInteger('capacity_guests')->default(2);
            $table->decimal('price_per_night', 10, 2)->default(0.00);
            $table->string('currency', 10)->default('USD');
            $table->unsignedInteger('total_units')->default(1);
            $table->unsignedInteger('available_units')->default(1);
            $table->json('amenities')->nullable();
            $table->json('images')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');
            $table->index('business_id');
            $table->index('room_type');
        });

        // 2. Restaurant Tables
        Schema::create('restaurant_tables', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('table_number', 50);
            $table->unsignedInteger('seating_capacity')->default(2);
            $table->string('location_zone', 50)->default('indoor'); // indoor, outdoor, terrace, rooftop, private_room
            $table->boolean('requires_deposit')->default(false);
            $table->decimal('deposit_amount', 10, 2)->default(0.00);
            $table->boolean('is_available')->default(true);
            $table->timestamps();

            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');
            $table->index('business_id');
            $table->index('location_zone');
        });

        // 3. Transport Vehicles
        Schema::create('transport_vehicles', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('vehicle_type', 50)->default('tuk_tuk'); // tuk_tuk, sedan, suv, van, minibus, limousine
            $table->string('model_name', 100);
            $table->string('license_plate', 50)->nullable();
            $table->unsignedInteger('max_passengers')->default(4);
            $table->decimal('base_rate', 10, 2)->default(0.00);
            $table->decimal('per_km_rate', 10, 2)->default(0.00);
            $table->string('currency', 10)->default('USD');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');
            $table->index('business_id');
            $table->index('vehicle_type');
        });

        // 4. Attraction Tickets
        Schema::create('attraction_tickets', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name', 150);
            $table->string('ticket_type', 50)->default('adult'); // adult, child, local, foreigner, vip, 1_day_pass, 3_day_pass
            $table->text('description')->nullable();
            $table->decimal('price', 10, 2)->default(0.00);
            $table->string('currency', 10)->default('USD');
            $table->unsignedInteger('validity_days')->default(1);
            $table->unsignedInteger('daily_limit')->default(100);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');
            $table->index('business_id');
            $table->index('ticket_type');
        });

        // 5. Booking Line Items
        Schema::create('booking_items', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('booking_id');
            $table->string('item_type', 50); // room, table, ticket, vehicle, service, tour
            $table->unsignedInteger('item_id')->nullable();
            $table->string('item_name', 150);
            $table->unsignedInteger('quantity')->default(1);
            $table->decimal('unit_price', 10, 2)->default(0.00);
            $table->decimal('subtotal', 10, 2)->default(0.00);
            $table->json('details')->nullable();
            $table->timestamps();

            $table->foreign('booking_id')->references('id')->on('bookings')->onDelete('cascade');
            $table->index(['booking_id', 'item_type']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('booking_items');
        Schema::dropIfExists('attraction_tickets');
        Schema::dropIfExists('transport_vehicles');
        Schema::dropIfExists('restaurant_tables');
        Schema::dropIfExists('hotel_rooms');
    }
};
