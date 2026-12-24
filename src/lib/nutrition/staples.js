// src/lib/nutrition/staples.js
// Offline list of generic whole foods and pantry items, so search works with
// no network. Values are per 100 g, in line with USDA FoodData Central
// (SR Legacy / Foundation), rounded. Sodium is in mg, everything else in g.
// Protein powders are typical label values (brands vary a lot).
//
// Row format (kept compact on purpose):
//   [slug, name, servingSize g, servingLabel,
//    kcal, protein, carbs, fat, fiber, sugar, sodium mg, 'search aliases'?]
//
// No pork and no shellfish in this list by design.

const ROWS = [
  // ── Eggs ──────────────────────────────────────────────────────────
  ['egg-whole-raw', 'Egg, whole, raw', 50, '1 large egg (50 g)', 143, 12.6, 0.7, 9.5, 0, 0.4, 142],
  ['egg-hard-boiled', 'Egg, whole, hard-boiled', 50, '1 large egg (50 g)', 155, 12.6, 1.1, 10.6, 0, 1.1, 124],
  ['egg-fried', 'Egg, whole, fried', 46, '1 large egg (46 g)', 196, 13.6, 0.8, 14.8, 0, 0.4, 207],
  ['egg-scrambled', 'Egg, scrambled, cooked', 61, '1 large egg (61 g)', 149, 10.0, 1.6, 11.0, 0, 1.4, 145],
  ['egg-white-raw', 'Egg white, raw', 33, '1 large white (33 g)', 52, 10.9, 0.7, 0.2, 0, 0.7, 166],
  ['egg-yolk-raw', 'Egg yolk, raw', 17, '1 large yolk (17 g)', 322, 15.9, 3.6, 26.5, 0, 0.6, 48],

  // ── Poultry ───────────────────────────────────────────────────────
  ['chicken-breast-raw', 'Chicken breast, skinless, raw', 113, '4 oz (113 g)', 120, 22.5, 0, 2.6, 0, 0, 45],
  ['chicken-breast-cooked', 'Chicken breast, skinless, cooked', 85, '3 oz (85 g)', 165, 31.0, 0, 3.6, 0, 0, 74, 'grilled roasted'],
  ['chicken-thigh-raw', 'Chicken thigh, skinless, raw', 113, '4 oz (113 g)', 121, 19.7, 0, 4.1, 0, 0, 95],
  ['chicken-thigh-cooked', 'Chicken thigh, skinless, cooked', 85, '3 oz (85 g)', 179, 24.8, 0, 8.2, 0, 0, 106, 'roasted'],
  ['chicken-thigh-skin-on-cooked', 'Chicken thigh, skin-on, cooked', 85, '3 oz (85 g)', 247, 25.1, 0, 15.5, 0, 0, 84, 'roasted'],
  ['chicken-drumstick-cooked', 'Chicken drumstick, skinless, cooked', 85, '3 oz (85 g)', 155, 24.2, 0, 5.7, 0, 0, 128, 'leg'],
  ['chicken-wing-cooked', 'Chicken wing, skin-on, cooked', 85, '3 oz (85 g)', 290, 26.9, 0, 19.5, 0, 0, 82],
  ['ground-chicken-cooked', 'Ground chicken, cooked', 85, '3 oz (85 g)', 189, 23.3, 0, 10.9, 0, 0, 75, 'minced'],
  ['ground-turkey-93-raw', 'Ground turkey, 93% lean, raw', 113, '4 oz (113 g)', 150, 18.7, 0, 8.3, 0, 0, 69, 'minced'],
  ['ground-turkey-93-cooked', 'Ground turkey, 93% lean, cooked', 85, '3 oz (85 g)', 213, 27.1, 0, 11.6, 0, 0, 90, 'minced'],
  ['turkey-breast-cooked', 'Turkey breast, skinless, cooked', 85, '3 oz (85 g)', 147, 30.1, 0, 2.1, 0, 0, 99, 'roasted'],
  ['turkey-breast-deli', 'Turkey breast, deli sliced', 56, '2 oz (56 g)', 106, 14.8, 2.2, 3.8, 0, 2.2, 898, 'lunch meat cold cut'],

  // ── Beef ──────────────────────────────────────────────────────────
  ['ground-beef-90-raw', 'Ground beef, 90% lean, raw', 113, '4 oz (113 g)', 176, 20.0, 0, 10.0, 0, 0, 66, 'minced mince'],
  ['ground-beef-90-cooked', 'Ground beef, 90% lean, cooked', 85, '3 oz (85 g)', 217, 26.1, 0, 11.7, 0, 0, 76, 'minced mince'],
  ['ground-beef-80-raw', 'Ground beef, 80% lean, raw', 113, '4 oz (113 g)', 254, 17.2, 0, 20.0, 0, 0, 66, 'minced mince'],
  ['ground-beef-80-cooked', 'Ground beef, 80% lean, cooked', 85, '3 oz (85 g)', 272, 27.0, 0, 17.4, 0, 0, 91, 'minced mince burger patty'],
  ['beef-sirloin-cooked', 'Beef sirloin steak, lean, cooked', 85, '3 oz (85 g)', 183, 30.5, 0, 5.8, 0, 0, 62, 'grilled'],
  ['beef-ribeye-cooked', 'Beef ribeye steak, cooked', 85, '3 oz (85 g)', 291, 23.7, 0, 21.8, 0, 0, 54, 'rib eye grilled'],
  ['beef-flank-cooked', 'Beef flank steak, cooked', 85, '3 oz (85 g)', 192, 27.7, 0, 8.2, 0, 0, 56, 'grilled'],

  // ── Lamb ──────────────────────────────────────────────────────────
  ['ground-lamb-raw', 'Ground lamb, raw', 113, '4 oz (113 g)', 282, 16.6, 0, 23.4, 0, 0, 59, 'minced mince'],
  ['ground-lamb-cooked', 'Ground lamb, cooked', 85, '3 oz (85 g)', 283, 24.8, 0, 19.7, 0, 0, 81, 'minced mince kofta'],
  ['lamb-chop-cooked', 'Lamb loin chop, cooked', 85, '3 oz (85 g)', 316, 25.2, 0, 23.1, 0, 0, 77, 'grilled'],
  ['lamb-leg-cooked', 'Lamb leg, roasted', 85, '3 oz (85 g)', 258, 25.6, 0, 16.5, 0, 0, 66, 'cooked'],

  // ── Fish ──────────────────────────────────────────────────────────
  ['salmon-raw', 'Salmon, Atlantic, raw', 113, '4 oz (113 g)', 208, 20.4, 0, 13.4, 0, 0, 59, 'fillet farmed'],
  ['salmon-cooked', 'Salmon, Atlantic, cooked', 113, '1 fillet (113 g)', 206, 22.1, 0, 12.4, 0, 0, 61, 'fillet farmed baked'],
  ['salmon-wild-cooked', 'Salmon, wild, cooked', 113, '1 fillet (113 g)', 182, 25.4, 0, 8.1, 0, 0, 56, 'fillet sockeye baked'],
  ['salmon-smoked', 'Salmon, smoked', 56, '2 oz (56 g)', 117, 18.3, 0, 4.3, 0, 0, 672, 'lox nova'],
  ['salmon-canned', 'Salmon, canned, drained', 85, '3 oz (85 g)', 138, 23.1, 0, 5.0, 0, 0, 381, 'pink tinned'],
  ['tuna-canned-water', 'Tuna, canned in water, drained', 113, '1 can, drained (113 g)', 86, 19.4, 0, 1.0, 0, 0, 247, 'light tinned'],
  ['tuna-canned-oil', 'Tuna, canned in oil, drained', 113, '1 can, drained (113 g)', 198, 29.1, 0, 8.2, 0, 0, 416, 'tinned'],
  ['tuna-raw', 'Tuna, yellowfin, raw', 113, '4 oz (113 g)', 109, 24.4, 0, 0.5, 0, 0, 45, 'ahi sashimi steak'],
  ['tuna-cooked', 'Tuna, yellowfin, cooked', 85, '3 oz (85 g)', 130, 29.2, 0, 0.6, 0, 0, 54, 'ahi steak seared'],
  ['sardines-canned-oil', 'Sardines, canned in oil, drained', 92, '1 can, drained (92 g)', 208, 24.6, 0, 11.5, 0, 0, 307, 'tinned'],
  ['cod-raw', 'Cod, raw', 113, '4 oz (113 g)', 82, 17.8, 0, 0.7, 0, 0, 54, 'fillet white fish'],
  ['cod-cooked', 'Cod, cooked', 113, '1 fillet (113 g)', 105, 22.8, 0, 0.9, 0, 0, 78, 'fillet white fish baked'],
  ['tilapia-cooked', 'Tilapia, cooked', 87, '1 fillet (87 g)', 128, 26.2, 0, 2.7, 0, 0, 56, 'fillet white fish'],
  ['trout-cooked', 'Trout, rainbow, cooked', 85, '3 oz (85 g)', 168, 23.8, 0, 7.4, 0, 0, 61, 'fillet'],

  // ── Tofu and soy ──────────────────────────────────────────────────
  ['tofu-firm', 'Tofu, firm (calcium-set), raw', 126, '1/2 cup (126 g)', 144, 17.3, 2.8, 8.7, 2.3, 0, 14, 'bean curd'],
  ['tofu-extra-firm', 'Tofu, extra firm (water-packed), raw', 85, '3 oz (85 g)', 94, 10.6, 2.4, 5.3, 1.2, 0.6, 5, 'bean curd'],
  ['tofu-silken', 'Tofu, silken, raw', 85, '3 oz (85 g)', 55, 4.8, 2.9, 2.7, 0.1, 1.3, 5, 'soft bean curd'],
  ['tempeh', 'Tempeh', 85, '3 oz (85 g)', 192, 20.3, 7.6, 10.8, 0, 0, 9],
  ['edamame-cooked', 'Edamame, shelled, cooked', 155, '1 cup (155 g)', 121, 11.9, 8.9, 5.2, 5.2, 2.2, 6, 'soybeans soy beans'],

  // ── Legumes ───────────────────────────────────────────────────────
  ['chickpeas-cooked', 'Chickpeas, cooked', 164, '1 cup (164 g)', 164, 8.9, 27.4, 2.6, 7.6, 4.8, 7, 'garbanzo beans'],
  ['chickpeas-canned', 'Chickpeas, canned, drained', 130, '1/2 cup (130 g)', 139, 7.1, 22.5, 2.8, 6.4, 3.9, 246, 'garbanzo beans tinned'],
  ['lentils-cooked', 'Lentils, cooked', 198, '1 cup (198 g)', 116, 9.0, 20.1, 0.4, 7.9, 1.8, 2, 'brown green'],
  ['lentils-dry', 'Lentils, dry', 48, '1/4 cup dry (48 g)', 352, 24.6, 63.4, 1.1, 10.7, 2.0, 6, 'brown green raw uncooked'],
  ['red-lentils-dry', 'Red lentils, dry', 48, '1/4 cup dry (48 g)', 358, 23.9, 63.1, 2.2, 10.8, 0, 7, 'raw uncooked dal'],
  ['black-beans-cooked', 'Black beans, cooked', 172, '1 cup (172 g)', 132, 8.9, 23.7, 0.5, 8.7, 0.3, 1],
  ['kidney-beans-cooked', 'Kidney beans, cooked', 177, '1 cup (177 g)', 127, 8.7, 22.8, 0.5, 6.4, 0.3, 1, 'red beans'],
  ['white-beans-cooked', 'White beans, cooked', 179, '1 cup (179 g)', 139, 9.7, 25.1, 0.35, 6.3, 0.3, 6, 'cannellini navy'],
  ['pinto-beans-cooked', 'Pinto beans, cooked', 171, '1 cup (171 g)', 143, 9.0, 26.2, 0.65, 9.0, 0.3, 1],
  ['green-peas-cooked', 'Green peas, cooked', 160, '1 cup (160 g)', 78, 5.2, 14.3, 0.3, 4.5, 4.4, 72, 'frozen'],
  ['hummus', 'Hummus', 30, '2 tbsp (30 g)', 229, 7.4, 14.9, 17.1, 5.4, 0.6, 438, 'houmous chickpea dip'],

  // ── Dairy and alternatives ────────────────────────────────────────
  ['milk-whole', 'Milk, whole', 244, '1 cup (244 g)', 61, 3.2, 4.8, 3.3, 0, 4.8, 43],
  ['milk-2', 'Milk, 2% reduced fat', 244, '1 cup (244 g)', 50, 3.3, 4.8, 2.0, 0, 4.8, 47, 'semi skimmed'],
  ['milk-skim', 'Milk, skim (nonfat)', 245, '1 cup (245 g)', 34, 3.4, 5.0, 0.1, 0, 5.0, 42, 'fat free skimmed'],
  ['greek-yogurt-nonfat', 'Greek yogurt, plain, nonfat', 170, '1 container (170 g)', 59, 10.2, 3.6, 0.4, 0, 3.2, 36, 'yoghurt 0% fat free'],
  ['greek-yogurt-2', 'Greek yogurt, plain, 2%', 170, '1 container (170 g)', 73, 9.9, 3.9, 1.9, 0, 3.6, 34, 'yoghurt lowfat'],
  ['greek-yogurt-whole', 'Greek yogurt, plain, whole milk', 170, '1 container (170 g)', 97, 9.0, 4.0, 5.0, 0, 4.0, 35, 'yoghurt full fat 5%'],
  ['yogurt-plain-whole', 'Yogurt, plain, whole milk', 245, '1 cup (245 g)', 61, 3.5, 4.7, 3.3, 0, 4.7, 46, 'yoghurt'],
  ['kefir-plain', 'Kefir, plain, lowfat', 240, '1 cup (240 g)', 43, 3.8, 4.8, 1.0, 0, 4.6, 40],
  ['cottage-cheese-2', 'Cottage cheese, 2%', 113, '1/2 cup (113 g)', 81, 10.4, 4.8, 2.3, 0, 4.0, 308, 'lowfat'],
  ['cottage-cheese-4', 'Cottage cheese, 4%', 113, '1/2 cup (113 g)', 98, 11.1, 3.4, 4.3, 0, 2.7, 364, 'full fat'],
  ['cheddar', 'Cheddar cheese', 28, '1 oz (28 g)', 403, 22.9, 3.1, 33.3, 0, 0.5, 653],
  ['mozzarella', 'Mozzarella cheese, whole milk', 28, '1 oz (28 g)', 300, 22.2, 2.2, 22.4, 0, 1.0, 627],
  ['feta', 'Feta cheese', 28, '1 oz (28 g)', 264, 14.2, 4.1, 21.3, 0, 4.1, 917],
  ['parmesan', 'Parmesan cheese', 5, '1 tbsp grated (5 g)', 392, 35.8, 3.2, 25.8, 0, 0.8, 1175, 'parmigiano'],
  ['goat-cheese', 'Goat cheese, soft', 28, '1 oz (28 g)', 264, 18.5, 0, 21.1, 0, 0, 459, 'chevre'],
  ['ricotta', 'Ricotta cheese, whole milk', 62, '1/4 cup (62 g)', 174, 11.3, 3.0, 13.0, 0, 0.3, 84],
  ['cream-cheese', 'Cream cheese', 29, '2 tbsp (29 g)', 350, 6.2, 5.5, 34.4, 0, 3.8, 314],
  ['butter', 'Butter, salted', 14, '1 tbsp (14 g)', 717, 0.9, 0.1, 81.1, 0, 0.1, 643],
  ['ghee', 'Ghee (clarified butter)', 13, '1 tbsp (13 g)', 876, 0.3, 0, 99.5, 0, 0, 2],
  ['heavy-cream', 'Heavy cream', 15, '1 tbsp (15 g)', 340, 2.8, 2.8, 36.1, 0, 2.8, 27, 'whipping double'],
  ['half-and-half', 'Half and half', 30, '2 tbsp (30 g)', 131, 3.1, 4.3, 11.5, 0, 4.1, 61, 'cream coffee'],
  ['sour-cream', 'Sour cream', 30, '2 tbsp (30 g)', 198, 2.4, 4.6, 19.4, 0, 3.4, 31],
  ['soy-milk-unsweetened', 'Soy milk, unsweetened', 243, '1 cup (243 g)', 33, 2.9, 1.7, 1.6, 0.5, 0.6, 37, 'soymilk'],
  ['oat-milk-unsweetened', 'Oat milk, unsweetened', 240, '1 cup (240 g)', 48, 0.8, 5.1, 2.8, 0.5, 2.3, 42, 'oatmilk'],
  ['almond-milk-unsweetened', 'Almond milk, unsweetened', 240, '1 cup (240 g)', 15, 0.5, 0.6, 1.2, 0.2, 0, 72, 'almondmilk'],

  // ── Rice and grains ───────────────────────────────────────────────
  ['white-rice-cooked', 'White rice, cooked', 158, '1 cup cooked (158 g)', 130, 2.7, 28.2, 0.3, 0.4, 0.1, 1, 'basmati jasmine long grain'],
  ['white-rice-dry', 'White rice, dry', 45, '1/4 cup dry (45 g)', 365, 7.1, 80.0, 0.7, 1.3, 0.1, 5, 'basmati jasmine long grain raw uncooked'],
  ['brown-rice-cooked', 'Brown rice, cooked', 195, '1 cup cooked (195 g)', 123, 2.7, 25.6, 1.0, 1.6, 0.2, 4],
  ['brown-rice-dry', 'Brown rice, dry', 45, '1/4 cup dry (45 g)', 367, 7.5, 76.2, 3.2, 3.6, 0.7, 4, 'raw uncooked'],
  ['quinoa-cooked', 'Quinoa, cooked', 185, '1 cup cooked (185 g)', 120, 4.4, 21.3, 1.9, 2.8, 0.9, 7],
  ['quinoa-dry', 'Quinoa, dry', 43, '1/4 cup dry (43 g)', 368, 14.1, 64.2, 6.1, 7.0, 0, 5, 'raw uncooked'],
  ['couscous-cooked', 'Couscous, cooked', 157, '1 cup cooked (157 g)', 112, 3.8, 23.2, 0.2, 1.4, 0.1, 5],
  ['bulgur-cooked', 'Bulgur, cooked', 182, '1 cup cooked (182 g)', 83, 3.1, 18.6, 0.2, 4.5, 0.1, 5, 'bulghur burghul cracked wheat'],
  ['oats-rolled-dry', 'Oats, rolled, dry', 40, '1/2 cup dry (40 g)', 379, 13.2, 67.7, 6.5, 10.1, 1.0, 6, 'oatmeal porridge old fashioned raw'],
  ['oatmeal-cooked', 'Oatmeal, cooked with water', 234, '1 cup cooked (234 g)', 71, 2.5, 12.0, 1.5, 1.7, 0.3, 4, 'oats porridge'],
  ['flour-all-purpose', 'Flour, all-purpose', 30, '1/4 cup (30 g)', 364, 10.3, 76.3, 1.0, 2.7, 0.3, 2, 'wheat white'],

  // ── Pasta and noodles ─────────────────────────────────────────────
  ['pasta-dry', 'Pasta, dry', 56, '2 oz dry (56 g)', 371, 13.0, 74.7, 1.5, 3.2, 2.7, 6, 'spaghetti penne macaroni raw uncooked'],
  ['pasta-cooked', 'Pasta, cooked', 140, '1 cup cooked (140 g)', 158, 5.8, 30.9, 0.9, 1.8, 0.6, 1, 'spaghetti penne macaroni'],
  ['pasta-whole-wheat-cooked', 'Whole wheat pasta, cooked', 140, '1 cup cooked (140 g)', 149, 6.0, 30.1, 1.7, 3.9, 0.8, 4, 'spaghetti penne wholemeal'],
  ['egg-noodles-cooked', 'Egg noodles, cooked', 160, '1 cup cooked (160 g)', 138, 4.5, 25.2, 2.1, 1.2, 0.4, 5],
  ['rice-noodles-cooked', 'Rice noodles, cooked', 176, '1 cup cooked (176 g)', 108, 1.8, 24.0, 0.2, 1.0, 0, 19, 'vermicelli pad thai'],

  // ── Bread ─────────────────────────────────────────────────────────
  ['bread-white', 'Bread, white', 28, '1 slice (28 g)', 266, 8.9, 49.4, 3.3, 2.7, 5.7, 477, 'toast sandwich'],
  ['bread-whole-wheat', 'Bread, whole wheat', 32, '1 slice (32 g)', 252, 12.5, 42.7, 3.5, 6.0, 4.3, 455, 'toast wholemeal sandwich'],
  ['bread-sourdough', 'Bread, sourdough', 50, '1 slice (50 g)', 272, 10.8, 51.9, 2.4, 2.2, 4.6, 602, 'toast french'],
  ['challah', 'Challah (egg bread)', 40, '1 slice (40 g)', 287, 9.5, 47.8, 6.0, 2.3, 1.8, 386, 'hallah'],
  ['pita-white', 'Pita bread, white', 60, '1 large pita (60 g)', 275, 9.1, 55.7, 1.2, 2.2, 1.3, 536, 'pitta'],
  ['pita-whole-wheat', 'Pita bread, whole wheat', 64, '1 large pita (64 g)', 266, 9.8, 55.0, 2.6, 7.4, 0.8, 532, 'pitta wholemeal'],
  ['bagel-plain', 'Bagel, plain', 105, '1 medium bagel (105 g)', 257, 10.0, 50.9, 1.6, 2.2, 5.1, 439],
  ['tortilla-corn', 'Tortilla, corn', 26, '1 tortilla (26 g)', 218, 5.7, 44.6, 2.9, 6.3, 0.9, 45, 'taco'],
  ['rice-cake', 'Rice cake, plain', 9, '1 cake (9 g)', 387, 8.2, 81.5, 2.8, 4.2, 0.9, 326],

  // ── Potatoes ──────────────────────────────────────────────────────
  ['potato-raw', 'Potato, raw', 213, '1 medium (213 g)', 77, 2.0, 17.5, 0.1, 2.1, 0.8, 6, 'white russet'],
  ['potato-baked', 'Potato, baked, with skin', 173, '1 medium (173 g)', 93, 2.5, 21.2, 0.1, 2.2, 1.2, 10, 'cooked russet roasted'],
  ['potato-boiled', 'Potato, boiled, no skin', 156, '1 cup (156 g)', 86, 1.7, 20.0, 0.1, 1.8, 0.9, 5, 'cooked'],
  ['sweet-potato-raw', 'Sweet potato, raw', 130, '1 medium (130 g)', 86, 1.6, 20.1, 0.1, 3.0, 4.2, 55, 'yam'],
  ['sweet-potato-baked', 'Sweet potato, baked', 114, '1 medium (114 g)', 90, 2.0, 20.7, 0.15, 3.3, 6.5, 36, 'cooked yam roasted'],

  // ── Vegetables ────────────────────────────────────────────────────
  ['broccoli-raw', 'Broccoli, raw', 91, '1 cup chopped (91 g)', 34, 2.8, 6.6, 0.4, 2.6, 1.7, 33],
  ['broccoli-cooked', 'Broccoli, cooked', 156, '1 cup (156 g)', 35, 2.4, 7.2, 0.4, 3.3, 1.4, 41, 'steamed'],
  ['spinach-raw', 'Spinach, raw', 30, '1 cup (30 g)', 23, 2.9, 3.6, 0.4, 2.2, 0.4, 79, 'baby'],
  ['spinach-cooked', 'Spinach, cooked', 180, '1 cup (180 g)', 23, 3.0, 3.8, 0.3, 2.4, 0.4, 70, 'sauteed wilted'],
  ['kale-raw', 'Kale, raw', 21, '1 cup chopped (21 g)', 35, 2.9, 4.4, 1.5, 4.1, 1.0, 53],
  ['romaine', 'Lettuce, romaine, raw', 47, '1 cup shredded (47 g)', 17, 1.2, 3.3, 0.3, 2.1, 1.2, 8, 'salad cos'],
  ['carrot-raw', 'Carrot, raw', 61, '1 medium (61 g)', 41, 0.9, 9.6, 0.2, 2.8, 4.7, 69],
  ['tomato-raw', 'Tomato, raw', 123, '1 medium (123 g)', 18, 0.9, 3.9, 0.2, 1.2, 2.6, 5, 'cherry'],
  ['cucumber-raw', 'Cucumber, raw', 52, '1/2 cup sliced (52 g)', 15, 0.65, 3.6, 0.1, 0.5, 1.7, 2],
  ['bell-pepper-raw', 'Bell pepper, red, raw', 119, '1 medium (119 g)', 31, 1.0, 6.0, 0.3, 2.1, 4.2, 4, 'capsicum sweet'],
  ['onion-raw', 'Onion, raw', 110, '1 medium (110 g)', 40, 1.1, 9.3, 0.1, 1.7, 4.2, 4, 'yellow red'],
  ['garlic-raw', 'Garlic, raw', 3, '1 clove (3 g)', 149, 6.4, 33.1, 0.5, 2.1, 1.0, 17],
  ['zucchini-raw', 'Zucchini, raw', 196, '1 medium (196 g)', 17, 1.2, 3.1, 0.3, 1.0, 2.5, 8, 'courgette squash'],
  ['eggplant-cooked', 'Eggplant, cooked', 99, '1 cup cubed (99 g)', 35, 0.8, 8.7, 0.2, 2.5, 3.2, 1, 'aubergine roasted'],
  ['mushrooms-raw', 'Mushrooms, white, raw', 70, '1 cup sliced (70 g)', 22, 3.1, 3.3, 0.3, 1.0, 2.0, 5, 'button'],
  ['cauliflower-raw', 'Cauliflower, raw', 107, '1 cup chopped (107 g)', 25, 1.9, 5.0, 0.3, 2.0, 1.9, 30],
  ['green-beans-cooked', 'Green beans, cooked', 125, '1 cup (125 g)', 35, 1.9, 7.9, 0.3, 3.2, 3.6, 1, 'string beans'],
  ['asparagus-cooked', 'Asparagus, cooked', 90, '6 spears (90 g)', 22, 2.4, 4.1, 0.2, 2.0, 1.3, 14],
  ['brussels-sprouts-cooked', 'Brussels sprouts, cooked', 78, '1/2 cup (78 g)', 36, 2.6, 7.1, 0.5, 2.6, 1.7, 21, 'roasted'],
  ['cabbage-raw', 'Cabbage, raw', 89, '1 cup chopped (89 g)', 25, 1.3, 5.8, 0.1, 2.5, 3.2, 18, 'slaw'],
  ['corn-cooked', 'Corn, sweet, cooked', 149, '1 cup kernels (149 g)', 96, 3.4, 21.0, 1.5, 2.4, 4.5, 1, 'sweetcorn'],
  ['beets-cooked', 'Beets, cooked', 85, '1/2 cup sliced (85 g)', 44, 1.7, 10.0, 0.2, 2.0, 8.0, 77, 'beetroot'],
  ['butternut-squash-cooked', 'Butternut squash, cooked', 205, '1 cup cubed (205 g)', 40, 0.9, 10.5, 0.1, 3.2, 2.0, 4, 'roasted pumpkin'],
  ['avocado', 'Avocado, raw', 150, '1 avocado (150 g)', 160, 2.0, 8.5, 14.7, 6.7, 0.7, 7],
  ['olives-green', 'Olives, green', 15, '5 olives (15 g)', 145, 1.0, 3.8, 15.3, 3.3, 0.5, 1556],
  ['tomato-paste', 'Tomato paste', 16, '1 tbsp (16 g)', 82, 4.3, 18.9, 0.5, 4.1, 12.2, 59, 'puree'],

  // ── Fruit ─────────────────────────────────────────────────────────
  ['banana', 'Banana, raw', 118, '1 medium (118 g)', 89, 1.1, 22.8, 0.3, 2.6, 12.2, 1],
  ['apple', 'Apple, raw, with skin', 182, '1 medium (182 g)', 52, 0.3, 13.8, 0.2, 2.4, 10.4, 1],
  ['orange', 'Orange, raw', 131, '1 medium (131 g)', 47, 0.9, 11.8, 0.1, 2.4, 9.4, 0, 'clementine mandarin'],
  ['strawberries', 'Strawberries, raw', 152, '1 cup halves (152 g)', 32, 0.7, 7.7, 0.3, 2.0, 4.9, 1, 'berries'],
  ['blueberries', 'Blueberries, raw', 148, '1 cup (148 g)', 57, 0.7, 14.5, 0.3, 2.4, 10.0, 1, 'berries'],
  ['raspberries', 'Raspberries, raw', 123, '1 cup (123 g)', 52, 1.2, 11.9, 0.65, 6.5, 4.4, 1, 'berries'],
  ['grapes', 'Grapes, raw', 151, '1 cup (151 g)', 69, 0.7, 18.1, 0.2, 0.9, 15.5, 2],
  ['cherries', 'Cherries, sweet, raw', 138, '1 cup (138 g)', 63, 1.1, 16.0, 0.2, 2.1, 12.8, 0],
  ['mango', 'Mango, raw', 165, '1 cup pieces (165 g)', 60, 0.8, 15.0, 0.4, 1.6, 13.7, 1],
  ['pineapple', 'Pineapple, raw', 165, '1 cup chunks (165 g)', 50, 0.5, 13.1, 0.1, 1.4, 9.9, 1],
  ['watermelon', 'Watermelon, raw', 152, '1 cup diced (152 g)', 30, 0.6, 7.6, 0.15, 0.4, 6.2, 1, 'melon'],
  ['peach', 'Peach, raw', 150, '1 medium (150 g)', 39, 0.9, 9.5, 0.25, 1.5, 8.4, 0, 'nectarine'],
  ['pear', 'Pear, raw', 178, '1 medium (178 g)', 57, 0.4, 15.2, 0.1, 3.1, 9.8, 1],
  ['kiwi', 'Kiwi, raw', 69, '1 kiwi (69 g)', 61, 1.1, 14.7, 0.5, 3.0, 9.0, 3, 'kiwifruit'],
  ['pomegranate', 'Pomegranate arils, raw', 87, '1/2 cup (87 g)', 83, 1.7, 18.7, 1.2, 4.0, 13.7, 3, 'seeds'],
  ['dates-medjool', 'Dates, Medjool', 24, '1 date (24 g)', 277, 1.8, 75.0, 0.15, 6.7, 66.5, 1],
  ['raisins', 'Raisins', 40, '1/4 cup (40 g)', 299, 3.1, 79.2, 0.5, 3.7, 59.2, 11],
  ['orange-juice', 'Orange juice', 248, '1 cup (248 g)', 45, 0.7, 10.4, 0.2, 0.2, 8.4, 1, 'oj'],
  ['lemon-juice', 'Lemon juice', 15, '1 tbsp (15 g)', 22, 0.35, 6.9, 0.2, 0.3, 2.5, 1],

  // ── Nuts, seeds, nut butters ──────────────────────────────────────
  ['almonds', 'Almonds, raw', 28, '1 oz (28 g)', 579, 21.2, 21.6, 49.9, 12.5, 4.4, 1, 'nuts'],
  ['walnuts', 'Walnuts, raw', 28, '1 oz (28 g)', 654, 15.2, 13.7, 65.2, 6.7, 2.6, 2, 'nuts'],
  ['cashews', 'Cashews, raw', 28, '1 oz (28 g)', 553, 18.2, 30.2, 43.9, 3.3, 5.9, 12, 'nuts'],
  ['pistachios', 'Pistachios, shelled, raw', 28, '1 oz (28 g)', 560, 20.2, 27.2, 45.3, 10.6, 7.7, 1, 'nuts'],
  ['pecans', 'Pecans, raw', 28, '1 oz (28 g)', 691, 9.2, 13.9, 72.0, 9.6, 4.0, 0, 'nuts'],
  ['peanuts', 'Peanuts, dry roasted, unsalted', 28, '1 oz (28 g)', 587, 24.4, 21.3, 49.7, 8.4, 4.9, 6, 'nuts'],
  ['peanut-butter', 'Peanut butter, smooth', 32, '2 tbsp (32 g)', 598, 22.2, 22.3, 51.4, 5.0, 10.5, 426, 'pb nut butter'],
  ['almond-butter', 'Almond butter', 32, '2 tbsp (32 g)', 614, 21.0, 18.8, 55.5, 10.3, 4.4, 7, 'nut butter'],
  ['tahini', 'Tahini (sesame paste)', 15, '1 tbsp (15 g)', 595, 17.0, 21.2, 53.8, 9.3, 0.5, 115, 'tehina sesame butter'],
  ['chia-seeds', 'Chia seeds', 12, '1 tbsp (12 g)', 486, 16.5, 42.1, 30.7, 34.4, 0, 16],
  ['flaxseed-ground', 'Flaxseed, ground', 7, '1 tbsp (7 g)', 534, 18.3, 28.9, 42.2, 27.3, 1.6, 30, 'flax linseed'],
  ['pumpkin-seeds', 'Pumpkin seeds, shelled', 28, '1 oz (28 g)', 559, 30.2, 10.7, 49.1, 6.0, 1.4, 7, 'pepitas'],
  ['sunflower-seeds', 'Sunflower seeds, shelled', 28, '1 oz (28 g)', 584, 20.8, 20.0, 51.5, 8.6, 2.6, 9],
  ['sesame-seeds', 'Sesame seeds', 9, '1 tbsp (9 g)', 573, 17.7, 23.5, 49.7, 11.8, 0.3, 11],
  ['hemp-hearts', 'Hemp hearts', 30, '3 tbsp (30 g)', 553, 31.6, 8.7, 48.8, 4.0, 1.5, 5, 'hemp seeds'],
  ['coconut-shredded', 'Coconut, shredded, unsweetened', 15, '2 tbsp (15 g)', 660, 6.9, 23.7, 64.5, 16.3, 7.4, 37, 'desiccated'],

  // ── Oils and fats ─────────────────────────────────────────────────
  ['olive-oil', 'Olive oil', 13.5, '1 tbsp (13.5 g)', 884, 0, 0, 100, 0, 0, 2, 'evoo extra virgin'],
  ['avocado-oil', 'Avocado oil', 14, '1 tbsp (14 g)', 884, 0, 0, 100, 0, 0, 0],
  ['canola-oil', 'Canola oil', 14, '1 tbsp (14 g)', 884, 0, 0, 100, 0, 0, 0, 'vegetable rapeseed'],
  ['coconut-oil', 'Coconut oil', 13.6, '1 tbsp (13.6 g)', 892, 0, 0, 99.1, 0, 0, 0],
  ['mayonnaise', 'Mayonnaise', 13.8, '1 tbsp (13.8 g)', 680, 1.0, 0.6, 74.9, 0, 0.6, 635, 'mayo'],

  // ── Pantry, sauces, condiments ────────────────────────────────────
  ['miso', 'Miso paste', 17, '1 tbsp (17 g)', 198, 12.8, 25.4, 6.0, 5.4, 6.2, 3728],
  ['soy-sauce', 'Soy sauce', 16, '1 tbsp (16 g)', 53, 8.1, 4.9, 0.6, 0.8, 0.4, 5493, 'shoyu tamari'],
  ['teriyaki-sauce', 'Teriyaki sauce', 18, '1 tbsp (18 g)', 89, 5.9, 15.6, 0, 0.1, 14.1, 3833],
  ['honey', 'Honey', 21, '1 tbsp (21 g)', 304, 0.3, 82.4, 0, 0.2, 82.1, 4],
  ['maple-syrup', 'Maple syrup', 20, '1 tbsp (20 g)', 260, 0, 67.0, 0.1, 0, 60.5, 12],
  ['sugar-white', 'Sugar, white', 4, '1 tsp (4 g)', 387, 0, 100, 0, 0, 99.8, 1, 'granulated'],
  ['jam', 'Jam or preserves', 20, '1 tbsp (20 g)', 278, 0.4, 68.9, 0.1, 1.1, 48.5, 32, 'jelly'],
  ['ketchup', 'Ketchup', 17, '1 tbsp (17 g)', 101, 1.0, 27.4, 0.1, 0.3, 21.3, 907, 'catsup'],
  ['mustard-yellow', 'Mustard, yellow', 5, '1 tsp (5 g)', 60, 3.7, 5.8, 3.3, 4.0, 0.9, 1104],
  ['sriracha', 'Sriracha hot sauce', 5, '1 tsp (5 g)', 93, 1.9, 19.2, 0.9, 2.2, 15.1, 2124, 'chili'],
  ['salsa', 'Salsa', 32, '2 tbsp (32 g)', 29, 1.5, 6.6, 0.2, 1.9, 4.0, 711],
  ['marinara-sauce', 'Marinara sauce', 125, '1/2 cup (125 g)', 51, 1.4, 8.1, 1.5, 1.8, 5.5, 437, 'tomato pasta sauce'],
  ['bbq-sauce', 'Barbecue sauce', 17, '1 tbsp (17 g)', 172, 0.8, 40.8, 0.6, 0.9, 33.2, 1027, 'bbq'],
  ['balsamic-vinegar', 'Balsamic vinegar', 16, '1 tbsp (16 g)', 88, 0.5, 17.0, 0, 0, 15.0, 23],
  ['dark-chocolate', 'Dark chocolate, 70-85% cacao', 28, '1 oz (28 g)', 598, 7.8, 45.9, 42.6, 10.9, 24.0, 20],

  // ── Protein powders (typical label values) ────────────────────────
  ['whey-protein', 'Whey protein powder', 30, '1 scoop (30 g)', 400, 80.0, 10.0, 5.0, 0, 5.0, 200, 'concentrate shake'],
  ['whey-isolate', 'Whey protein isolate powder', 30, '1 scoop (30 g)', 370, 90.0, 2.0, 1.0, 0, 1.0, 180, 'shake'],
  ['casein-protein', 'Casein protein powder', 33, '1 scoop (33 g)', 360, 80.0, 8.0, 2.0, 0, 3.0, 150, 'shake'],
  ['plant-protein', 'Plant protein powder (pea)', 33, '1 scoop (33 g)', 390, 78.0, 6.0, 7.0, 3.0, 0, 900, 'vegan shake'],
]

function toFood(row) {
  const [slug, name, servingSize, servingLabel, kcal, protein, carbs, fat, fiber, sugar, sodium, aliases = ''] = row
  return {
    id: `staple:${slug}`,
    name,
    brand: '',
    source: 'staple',
    barcode: '',
    servingSize,
    servingUnit: 'g',
    servingLabel,
    per100: { kcal, protein, carbs, fat, fiber, sugar, sodium },
    // Extra search words (not part of the Food contract; ignored elsewhere).
    aliases,
  }
}

/** Generic whole foods and pantry items, as Food objects (source 'staple'). */
export const STAPLES = ROWS.map(toFood)

export default STAPLES
