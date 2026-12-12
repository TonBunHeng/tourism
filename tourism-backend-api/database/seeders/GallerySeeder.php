<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\GalleryComment;
use App\Models\GalleryLike;
use App\Models\GalleryMedia;
use App\Models\GalleryMediaTag;
use App\Models\Place;
use App\Models\User;
use Illuminate\Database\Seeder;

class GallerySeeder extends Seeder
{
    /**
     * Run the database seeds for Media Gallery items, tags, comments, and likes.
     */
    public function run(): void
    {
        $superAdmin = User::where('email', 'admin@tourism.gov.kh')->first() ?? User::first();
        $guide1     = User::where('email', 'sopheaktra@tourism.gov.kh')->first() ?? $superAdmin;
        $guide2     = User::where('email', 'dara.guide@tourism.gov.kh')->first() ?? $superAdmin;
        $guide3     = User::where('email', 'rathana.eco@tourism.gov.kh')->first() ?? $superAdmin;
        $userVit    = User::where('email', 'vit.vong@example.com')->first() ?? $superAdmin;
        $userSreylin= User::where('email', 'ou.sreylin@example.com')->first() ?? $superAdmin;
        $userLiam   = User::where('email', 'liam.smith@example.com')->first() ?? $superAdmin;
        $userKenji  = User::where('email', 'kenji.takahashi@example.com')->first() ?? $superAdmin;
        $userPark   = User::where('email', 'minjun.park@example.com')->first() ?? $superAdmin;

        $categories = Category::pluck('id', 'name')->toArray();
        $cTemple    = $categories['Temple'] ?? 1;
        $cNature    = $categories['Nature'] ?? 2;
        $cPalace    = $categories['Palace'] ?? 3;
        $cCulture   = $categories['Cultural & Heritage'] ?? 4;
        $cIsland    = $categories['Island & Beach'] ?? 5;
        $cEco       = $categories['Eco-Tourism & Wildlife'] ?? 6;
        $cDining    = $categories['Dining'] ?? 7;
        $cArts      = $categories['Arts & Performance'] ?? $cCulture;
        $cAdventure = $categories['Adventure & Tour'] ?? $cNature;

        $pAngkorWat = Place::where('name', 'Angkor Wat')->first();
        $pBayon     = Place::where('name', 'Bayon Temple')->first();
        $pTaProhm   = Place::where('name', 'Ta Prohm (Tomb Raider Temple)')->first() ?? Place::where('name', 'Ta Prohm Temple')->first();
        $pBanteaySr = Place::where('name', 'Banteay Srei (Citadel of Women)')->first();
        $pRoyalPal  = Place::where('name', 'Royal Palace & Silver Pagoda')->first();
        $pBokor     = Place::where('name', 'Bokor National Park')->first();
        $pSaracen   = Place::where('name', 'Saracen Bay (Koh Rong Sanloem)')->first();
        $pBousra    = Place::where('name', 'Bou Sra Double-Tier Waterfall')->first() ?? Place::where('name', 'like', '%Bou Sra%')->first();
        $pYeakLaom  = Place::where('name', 'Yeak Laom Volcanic Lake')->first() ?? Place::where('name', 'Yeak Laom Volcanic Crater Lake')->first();
        $pElephant  = Place::where('name', 'Kulen Elephant Forest Sanctuary')->first();
        $pKepCrab   = Place::where('name', 'Kep Crab Market (Phsar Kdam)')->first();
        $pBambooTr  = Place::where('name', 'Bamboo Train (Norry)')->first();

        $mediaItems = [
            // 1. Angkor Wat Sunrise
            [
                'title' => 'Dawn Reflections over Angkor Wat Lotus Towers',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Angkor_Wat_Sunrise_%28209237385%29.jpeg/1280px-Angkor_Wat_Sunrise_%28209237385%29.jpeg',
                'category_id' => $cTemple,
                'place_id' => $pAngkorWat?->id,
                'file_size' => '4.2 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $guide1->id,
                'views_count' => 3840,
                'likes_count' => 520,
                'status' => 'Published',
                'tags' => ['AngkorWat', 'Sunrise', 'Reflections', 'WorldHeritage', 'Cambodia'],
            ],
            // 2. Bayon Temple Faces
            [
                'title' => 'Serene Stone Smiles of Avalokiteshvara at Bayon',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Stone_faces_in_Bayon%2C_Angkor.JPG/960px-Stone_faces_in_Bayon%2C_Angkor.JPG',
                'category_id' => $cTemple,
                'place_id' => $pBayon?->id,
                'file_size' => '3.9 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userKenji->id,
                'views_count' => 2910,
                'likes_count' => 415,
                'status' => 'Published',
                'tags' => ['Bayon', 'KhmerArt', 'AngkorThom', 'StoneCarving', 'Buddhism'],
            ],
            // 3. Ta Prohm Roots
            [
                'title' => 'Giant Strangler Fig Roots Hugging Ta Prohm Corridor',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/Tree_roots_and_temple%2C_Ta_Prohm%2C_Angkor%2C_Cambodia.jpg/960px-Tree_roots_and_temple%2C_Ta_Prohm%2C_Angkor%2C_Cambodia.jpg',
                'category_id' => $cTemple,
                'place_id' => $pTaProhm?->id,
                'file_size' => '5.1 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userVit->id,
                'views_count' => 4120,
                'likes_count' => 630,
                'status' => 'Published',
                'tags' => ['TaProhm', 'JungleTemple', 'NatureVsStone', 'TombRaider', 'AncientArchitecture'],
            ],
            // 4. Banteay Srei Carvings
            [
                'title' => 'Intricate Pink Sandstone Bas-Reliefs of Banteay Srei',
                'type' => 'image',
                'url' => 'https://upload.wikimedia.org/wikipedia/commons/c/c3/Banteay_Srei_Cambodia.jpg',
                'category_id' => $cTemple,
                'place_id' => $pBanteaySr?->id,
                'file_size' => '3.6 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $guide1->id,
                'views_count' => 2150,
                'likes_count' => 310,
                'status' => 'Published',
                'tags' => ['BanteaySrei', 'PinkSandstone', 'JewelOfAngkor', 'HinduMythology', 'Apsara'],
            ],
            // 5. Royal Palace Phnom Penh
            [
                'title' => 'Royal Palace at Sunset in Phnom Penh',
                'legacy_title' => 'Golden Spire Throne Hall of the Royal Palace at Sunset',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Royal_Palace_Sunset_-_Flickr_-_radkuch.13.jpg/960px-Royal_Palace_Sunset_-_Flickr_-_radkuch.13.jpg',
                'category_id' => $cPalace,
                'place_id' => $pRoyalPal?->id,
                'file_size' => '4.8 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $guide2->id,
                'views_count' => 3450,
                'likes_count' => 480,
                'status' => 'Published',
                'tags' => ['RoyalPalace', 'PhnomPenh', 'GoldenArchitecture', 'SilverPagoda', 'CambodianRoyalty'],
            ],
            // 6. Saracen Bay Koh Rong Sanloem
            [
                'title' => 'Saracen Bay on Koh Rong Sanloem',
                'legacy_title' => 'Crystal Turquoise Shallows of Saracen Bay Beach',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Estuary_on_Saracen_Bay%2C_Koh_Rong_Sanloem_-_2.jpg/960px-Estuary_on_Saracen_Bay%2C_Koh_Rong_Sanloem_-_2.jpg',
                'category_id' => $cIsland,
                'place_id' => $pSaracen?->id,
                'file_size' => '3.4 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userLiam->id,
                'views_count' => 3950,
                'likes_count' => 590,
                'status' => 'Published',
                'tags' => ['SaracenBay', 'KohRongSanloem', 'TropicalBeach', 'WhiteSand', 'IslandGetaway'],
            ],
            // 7. Bousra Waterfall
            [
                'title' => 'Bousra Waterfall in Mondulkiri',
                'legacy_title' => 'Thunderous Double Cascades of Bousra Waterfall in Rainy Season',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/Bousra_Waterfall.jpg/960px-Bousra_Waterfall.jpg',
                'category_id' => $cNature,
                'place_id' => $pBousra?->id,
                'file_size' => '5.6 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $guide3->id,
                'views_count' => 1980,
                'likes_count' => 280,
                'status' => 'Published',
                'tags' => ['BousraWaterfall', 'Mondulkiri', 'HighlandNature', 'Cascades', 'JungleTrek'],
            ],
            // 8. Yeak Laom Volcanic Lake
            [
                'title' => 'Yeak Laom Crater Lake in Ratanakiri',
                'legacy_title' => 'Emerald Circular Crater Lake of Yeak Laom from Above',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/Yeak_Laom_Lake_in_Paranoma_-Photo_2016-.jpg/960px-Yeak_Laom_Lake_in_Paranoma_-Photo_2016-.jpg',
                'category_id' => $cNature,
                'place_id' => $pYeakLaom?->id,
                'file_size' => '4.5 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userPark->id,
                'views_count' => 2240,
                'likes_count' => 360,
                'status' => 'Published',
                'tags' => ['YeakLaom', 'Ratanakiri', 'VolcanicLake', 'SacredWaters', 'DronePhotography'],
            ],
            // 9. Bokor Mountain Fog
            [
                'title' => 'View from Bokor Hill Station',
                'legacy_title' => 'Atmospheric Mist Rolling over Bokor Hill Station Plateau',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/Scenic_View_from_Bokor_Hill_Station_-_Near_Kampot_-_Cambodia_-_04_%2848528869996%29.jpg/960px-Scenic_View_from_Bokor_Hill_Station_-_Near_Kampot_-_Cambodia_-_04_%2848528869996%29.jpg',
                'category_id' => $cNature,
                'place_id' => $pBokor?->id,
                'file_size' => '4.1 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userVit->id,
                'views_count' => 1760,
                'likes_count' => 240,
                'status' => 'Published',
                'tags' => ['BokorNationalPark', 'MountainMist', 'Kampot', 'HighlandViews', 'Rainforest'],
            ],
            // 10. Kulen Elephant Sanctuary
            [
                'title' => 'Elephants Bathing at Kulen Elephant Forest',
                'legacy_title' => 'Gentle Giants Grazing in Kulen Forest River Shallows',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/KEF_Elephants_Bath.jpg/960px-KEF_Elephants_Bath.jpg',
                'category_id' => $cEco,
                'place_id' => $pElephant?->id,
                'file_size' => '4.9 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userSreylin->id,
                'views_count' => 2680,
                'likes_count' => 495,
                'status' => 'Published',
                'tags' => ['ElephantForest', 'PhnomKulen', 'WildlifeSanctuary', 'EthicalTourism', 'SiemReap'],
            ],
            // 11. Kep Crab Cooking
            [
                'title' => 'Kep Crab with Green Kampot Pepper',
                'legacy_title' => 'Fresh Ocean Blue Crabs Wok-Tossed with Green Kampot Pepper',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Fried_crab_with_green_pepper.jpg/960px-Fried_crab_with_green_pepper.jpg',
                'category_id' => $cDining,
                'place_id' => $pKepCrab?->id,
                'file_size' => '3.7 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userSreylin->id,
                'views_count' => 3120,
                'likes_count' => 450,
                'status' => 'Published',
                'tags' => ['KepCrab', 'KampotPepper', 'KhmerGastronomy', 'SeafoodMarket', 'LocalFood'],
            ],
            // 12. 4K Drone Video of Angkor Wat
            [
                'title' => 'Cinematic 4K Aerial Drone Flight across Angkor Park',
                'type' => 'video',
                'url' => 'https://www.youtube.com/watch?v=Mpz0CMjGICg',
                'category_id' => $cTemple,
                'place_id' => $pAngkorWat?->id,
                'file_size' => '48.5 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userPark->id,
                'views_count' => 6520,
                'likes_count' => 840,
                'status' => 'Published',
                'tags' => ['DroneFlight', '4KVideo', 'AerialAngkor', 'MoatView', 'CambodiaFromAbove'],
            ],
            // 13. Drone Video of Koh Rong Archipelago
            [
                'title' => 'Koh Rong Sanloem Island Aerial Drone Reel',
                'legacy_title' => 'Island Paradise Aerial Drone Reel: Koh Rong & Sanloem',
                'type' => 'video',
                'url' => 'https://www.youtube.com/watch?v=2w9P1yvAkBw',
                'category_id' => $cIsland,
                'place_id' => $pSaracen?->id,
                'file_size' => '38.2 MB',
                'dimensions' => '1920x1080',
                'uploaded_by_user_id' => $userPark->id,
                'views_count' => 4820,
                'likes_count' => 610,
                'status' => 'Published',
                'tags' => ['IslandDrone', 'GulfOfThailand', 'SanloemCoral', 'OceanVideo'],
            ],
            // 14. Apsara Celestial Dancer (Draft Media)
            [
                'title' => 'Khmer Apsara Dance in Siem Reap',
                'legacy_title' => 'Apsara Celestial Dancer Hand Gestures (Mudra) Study',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/61/Khmer_Apsara_dance.jpg/960px-Khmer_Apsara_dance.jpg',
                'category_id' => $cCulture,
                'place_id' => null,
                'file_size' => '2.8 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $guide1->id,
                'views_count' => 140,
                'likes_count' => 18,
                'status' => 'Draft',
                'tags' => ['ApsaraDance', 'ClassicalKhmer', 'Mudra', 'CulturalHeritage'],
            ],
            // 15. Mekong Floating Houses (Draft Media)
            [
                'title' => 'Floating Homes on the Mekong River',
                'legacy_title' => 'Mekong River Floating Fish Farming Community at Dusk',
                'type' => 'image',
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Mekong_floating_homes.jpg/960px-Mekong_floating_homes.jpg',
                'category_id' => $cCulture,
                'place_id' => null,
                'file_size' => '3.1 MB',
                'dimensions' => '1920x1080',
                'uploaded_by_user_id' => $guide2->id,
                'views_count' => 85,
                'likes_count' => 9,
                'status' => 'Draft',
                'tags' => ['MekongRiver', 'FloatingVillage', 'RiverLife', 'Sunset'],
            ],
            // 16. Royal Ballet of Cambodia (Video)
            [
                'title' => 'Classical Khmer Dance in Siem Reap',
                'legacy_title' => 'Royal Ballet of Cambodia - Sacred Apsara Dance in Angkor Courtyard',
                'type' => 'video',
                'url' => 'https://upload.wikimedia.org/wikipedia/commons/6/67/Siem-Reap_Dance_of_Cambodia_%28video%29.webm',
                'category_id' => $cArts,
                'place_id' => $pAngkorWat?->id,
                'file_size' => '32.4 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $guide1->id,
                'views_count' => 5120,
                'likes_count' => 720,
                'status' => 'Published',
                'tags' => ['RoyalBallet', 'ApsaraDance', 'KhmerCulture', 'UNESCOHeritage', 'AngkorWat', 'LivePerformance'],
            ],
            // 17. Bousra Waterfall Canopy Drone Sweep (Video)
            [
                'title' => 'Bousra Waterfall in Mondulkiri - Video',
                'legacy_title' => 'Misty Cascades of Bousra Waterfall - 4K Drone Canopy Sweep',
                'type' => 'video',
                'url' => 'https://www.youtube.com/watch?v=8_VbsaLxVhY',
                'category_id' => $cNature,
                'place_id' => $pBousra?->id,
                'file_size' => '44.1 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userPark->id,
                'views_count' => 3890,
                'likes_count' => 560,
                'status' => 'Published',
                'tags' => ['BousraWaterfall', 'Mondulkiri', 'DroneCanopy', 'Waterfalls', 'HighlandNature', 'CambodiaWild'],
            ],
            // 18. Golden Hour Sunset Cruise along Phnom Penh Riverfront (Video)
            [
                'title' => 'Golden Hour Sunset Cruise along Sisowath Quay & Tonle Sap Confluence',
                'type' => 'video',
                'url' => 'https://www.youtube.com/watch?v=REOaGLN7oRc',
                'category_id' => $cPalace,
                'place_id' => $pRoyalPal?->id,
                'file_size' => '28.6 MB',
                'dimensions' => '1920x1080',
                'uploaded_by_user_id' => $guide2->id,
                'views_count' => 4350,
                'likes_count' => 490,
                'status' => 'Published',
                'tags' => ['PhnomPenh', 'RiverfrontCruise', 'MekongSunset', 'RoyalPalace', 'SisowathQuay', 'CityLights'],
            ],
            // 19. Battambang Bamboo Train Countryside Ride (Video)
            [
                'title' => 'Riding the Bamboo Train in Battambang',
                'legacy_title' => 'Speeding on the Bamboo Train through Battambang Rice Paddies',
                'type' => 'video',
                'url' => 'https://www.youtube.com/watch?v=ERPjUg2S0ko',
                'category_id' => $cAdventure,
                'place_id' => $pBambooTr?->id,
                'file_size' => '26.8 MB',
                'dimensions' => '1920x1080',
                'uploaded_by_user_id' => $userLiam->id,
                'views_count' => 3420,
                'likes_count' => 430,
                'status' => 'Published',
                'tags' => ['BambooTrain', 'Battambang', 'Norry', 'RailwayAdventure', 'CountrysideCambodia', 'HeritageTrack'],
            ],
            // 20. Kulen Elephant Forest Bathing (Video)
            [
                'title' => 'Elephants at Kulen Elephant Forest Sanctuary',
                'legacy_title' => 'Elephant Bathing & River Splash in Kulen Mountain Rainforest',
                'type' => 'video',
                'url' => 'https://www.youtube.com/watch?v=KRKuObiHf_Y',
                'category_id' => $cEco,
                'place_id' => $pElephant?->id,
                'file_size' => '35.7 MB',
                'dimensions' => '3840x2160',
                'uploaded_by_user_id' => $userSreylin->id,
                'views_count' => 4780,
                'likes_count' => 680,
                'status' => 'Published',
                'tags' => ['ElephantForest', 'PhnomKulen', 'EthicalWildlife', 'ElephantRiver', 'EcoTourism', 'SiemReap'],
            ],
        ];

        // Additional destination photos use verified Wikimedia Commons files.
        // Keep their engagement empty until visitors interact with them.
        $additionalPhotos = [
            [
                'title' => 'Entrance of the National Museum of Cambodia',
                'place_name' => 'National Museum of Cambodia',
                'category_id' => $cCulture,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Entrance_of_the_National_Museum_of_Cambodia.jpg/960px-Entrance_of_the_National_Museum_of_Cambodia.jpg',
                'tags' => ['NationalMuseum', 'PhnomPenh', 'KhmerHeritage'],
            ],
            [
                'title' => 'Wat Phnom Pagoda in Phnom Penh',
                'place_name' => 'Wat Phnom Historical Hill',
                'category_id' => $cTemple,
                'url' => 'https://upload.wikimedia.org/wikipedia/commons/0/03/Wat_Phnom_Doun_Penh.jpg',
                'tags' => ['WatPhnom', 'PhnomPenh', 'Pagoda'],
            ],
            [
                'title' => 'South Gate of Angkor Thom',
                'place_name' => 'Angkor Thom South Gate',
                'category_id' => $cTemple,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/64/20171126_South_gate_of_Angkor_Thom_4733_DxO.jpg/960px-20171126_South_gate_of_Angkor_Thom_4733_DxO.jpg',
                'tags' => ['AngkorThom', 'SouthGate', 'SiemReap'],
            ],
            [
                'title' => 'Pre Rup Temple at Angkor',
                'place_name' => 'Pre Rup Temple',
                'category_id' => $cTemple,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Pre_Rup%2C_Angkor%2C_Camboya%2C_2013-08-16%2C_DD_13.JPG/960px-Pre_Rup%2C_Angkor%2C_Camboya%2C_2013-08-16%2C_DD_13.JPG',
                'tags' => ['PreRup', 'Angkor', 'KhmerArchitecture'],
            ],
            [
                'title' => 'Phnom Kulen Waterfall',
                'place_name' => 'Phnom Kulen National Park & Waterfall',
                'category_id' => $cNature,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Phnom_Kulen_waterfall.jpg/960px-Phnom_Kulen_waterfall.jpg',
                'tags' => ['PhnomKulen', 'Waterfall', 'SiemReap'],
            ],
            [
                'title' => 'Phare Circus in Siem Reap',
                'place_name' => 'Phare, The Cambodian Circus',
                'category_id' => $cArts,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Phare_Circus%2C_Siem_Reap%2C_Cambodia_-_49633491216.jpg/960px-Phare_Circus%2C_Siem_Reap%2C_Cambodia_-_49633491216.jpg',
                'tags' => ['PhareCircus', 'SiemReap', 'Performance'],
            ],
            [
                'title' => 'Ancient Temple at Sambor Prei Kuk',
                'place_name' => 'Sambor Prei Kuk',
                'category_id' => $cTemple,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/One_of_many_temples_in_Sambor_Prei_Kuk.jpg/960px-One_of_many_temples_in_Sambor_Prei_Kuk.jpg',
                'tags' => ['SamborPreiKuk', 'KampongThom', 'AncientTemple'],
            ],
            [
                'title' => 'Silk Weaver at Work on Koh Dach',
                'place_name' => 'Koh Dach Silk Weaving Island',
                'category_id' => $cCulture,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Khmer_silk_weaving_Koh_dach.jpg/960px-Khmer_silk_weaving_Koh_dach.jpg',
                'tags' => ['KohDach', 'SilkWeaving', 'KhmerCraft'],
            ],
            [
                'title' => 'Prasat Preah Vihear Temple',
                'place_name' => 'Prasat Preah Vihear',
                'category_id' => $cTemple,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/03_Prasat_Preah_Vihear-nX-06478.jpg/960px-03_Prasat_Preah_Vihear-nX-06478.jpg',
                'tags' => ['PreahVihear', 'KhmerTemple', 'Heritage'],
            ],
            [
                'title' => 'Prasat Thom Pyramid at Koh Ker',
                'place_name' => 'Koh Ker 7-Tiered Pyramid Temple',
                'category_id' => $cTemple,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/Koh_Ker_-_Prasat_Thom_-_Prang.jpg/960px-Koh_Ker_-_Prasat_Thom_-_Prang.jpg',
                'tags' => ['KohKer', 'PrasatThom', 'PyramidTemple'],
            ],
            [
                'title' => 'Phnom Penh Central Market from Above',
                'place_name' => 'Central Market (Phsar Thmey)',
                'category_id' => $cCulture,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/Aerial_view_of_Phnom_Penh%27s_Central_Market_%28September_2021%29.jpg/960px-Aerial_view_of_Phnom_Penh%27s_Central_Market_%28September_2021%29.jpg',
                'tags' => ['CentralMarket', 'PhnomPenh', 'CityView'],
            ],
            [
                'title' => 'Stilt Houses in Kampong Phluk',
                'place_name' => 'Kampong Phluk Stilt & Mangrove Village',
                'category_id' => $cCulture,
                'url' => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Houses_on_the_water_in_Kampong_Phlouk.jpg/960px-Houses_on_the_water_in_Kampong_Phlouk.jpg',
                'tags' => ['KampongPhluk', 'StiltHouses', 'VillageLife'],
            ],
        ];

        $placeIds = Place::whereIn('name', array_column($additionalPhotos, 'place_name'))
            ->pluck('id', 'name');

        foreach ($additionalPhotos as $photo) {
            $mediaItems[] = [
                'title' => $photo['title'],
                'type' => 'image',
                'url' => $photo['url'],
                'category_id' => $photo['category_id'],
                'place_id' => $placeIds[$photo['place_name']] ?? null,
                'file_size' => null,
                'dimensions' => null,
                'uploaded_by_user_id' => null,
                'views_count' => 0,
                'likes_count' => 0,
                'status' => 'Published',
                'tags' => $photo['tags'],
                'seed_engagement' => false,
            ];
        }

        foreach ($mediaItems as $mData) {
            $tags = $mData['tags'] ?? [];
            $legacyTitle = $mData['legacy_title'] ?? null;
            $seedEngagement = $mData['seed_engagement'] ?? true;
            unset($mData['tags'], $mData['legacy_title'], $mData['seed_engagement']);

            // Match a previous seed title as well, so reseeding updates the existing row.
            $media = GalleryMedia::where('title', $mData['title'])->first();
            if (!$media && $legacyTitle) {
                $media = GalleryMedia::where('title', $legacyTitle)->first();
            }
            $wasCreated = !$media;
            if ($media) {
                // Keep engagement and publication state when refreshing the seeded media.
                $media->update([
                    'title' => $mData['title'],
                    'url' => $mData['url'],
                    'place_id' => $mData['place_id'],
                ]);
            } else {
                $media = GalleryMedia::create($mData);
            }

            foreach ($wasCreated ? $tags : [] as $tag) {
                GalleryMediaTag::firstOrCreate([
                    'media_id' => $media->id,
                    'tag_name' => $tag,
                ]);
            }

            // Seed engaging user comments
            if ($wasCreated && $seedEngagement && $media->status === 'Published') {
                GalleryComment::firstOrCreate(
                    ['gallery_media_id' => $media->id, 'user_id' => $userVit->id],
                    [
                        'comment' => 'Spectacular light and composition! Captures the timeless spiritual majesty of Cambodia perfectly.',
                        'created_at' => now()->subDays(rand(2, 20)),
                    ]
                );

                GalleryComment::firstOrCreate(
                    ['gallery_media_id' => $media->id, 'user_id' => $userSreylin->id],
                    [
                        'comment' => 'Proud to see our Cambodian heritage showcased with such beauty and respect.',
                        'created_at' => now()->subDays(rand(1, 10)),
                    ]
                );

                // Seed likes
                GalleryLike::firstOrCreate(['gallery_media_id' => $media->id, 'user_id' => $userVit->id]);
                GalleryLike::firstOrCreate(['gallery_media_id' => $media->id, 'user_id' => $userSreylin->id]);
                GalleryLike::firstOrCreate(['gallery_media_id' => $media->id, 'user_id' => $userLiam->id]);
            }
        }
    }
}
