// src/lib/nutrition/starterRecipes.js
// Eight original starter recipes, seeded once on first run.
//
// House rules for everything in here:
// - Kosher-style: no pork, no shellfish, never meat and dairy in one recipe.
// - High protein, ordinary supermarket ingredients, sauce-forward.
// - No raw garlic or raw onion: garlic-infused oil and scallion greens only.
//
// Every ingredient carries its own food snapshot (per 100 g, raw / as bought
// unless the name says otherwise), so recipes work offline and do not depend
// on the staples list. Salt, pepper and dry spices are not tracked.
//
// A food that also exists in staples.js uses the SAME slug as its staples
// row. Prices, favorites and the shopping list are keyed by food id, so a
// price entered once (say, for rice) then applies everywhere.

function food(slug, name, servingSize, servingLabel, kcal, protein, carbs, fat, fiber, sugar, sodium, servingUnit = 'g') {
  return {
    id: `staple:${slug}`,
    name,
    brand: '',
    source: 'staple',
    barcode: '',
    servingSize,
    servingUnit,
    servingLabel,
    per100: { kcal, protein, carbs, fat, fiber, sugar, sodium },
  }
}

//                                   slug, name, serving g, label, kcal, P, C, F, fiber, sugar, sodium(mg)
const F = {
  // Protein
  salmon: food('salmon-raw', 'Salmon fillet, raw', 170, '1 fillet (170 g)', 208, 20.4, 0, 13.4, 0, 0, 59),
  cod: food('cod-raw', 'Cod fillet, raw', 170, '1 fillet (170 g)', 82, 17.8, 0, 0.7, 0, 0, 54),
  thighSkin: food('chicken-thigh-skin-on-raw', 'Chicken thigh, skin-on, raw (weight without bone)', 130, '1 thigh (130 g)', 221, 16.5, 0.2, 16.6, 0, 0, 81),
  thigh: food('chicken-thigh-raw', 'Chicken thigh, boneless skinless, raw', 115, '1 thigh (115 g)', 121, 19.7, 0, 4.1, 0, 0, 95),
  sirloin: food('beef-sirloin-steak-raw', 'Beef sirloin steak, raw', 200, '1 steak (200 g)', 201, 20.3, 0, 12.7, 0, 0, 52),
  tofu: food('tofu-extra-firm', 'Tofu, extra firm', 100, '1/4 block (100 g)', 94, 10.6, 2.3, 5.3, 1, 0.5, 10),
  egg: food('egg-whole-raw', 'Egg, whole', 50, '1 large egg (50 g)', 143, 12.6, 0.7, 9.5, 0, 0.4, 142),
  edamame: food('edamame-shelled-frozen', 'Edamame, shelled, frozen', 80, '1/2 cup (80 g)', 121, 11.9, 8.9, 5.2, 5.2, 2.2, 6),
  chickpeas: food('chickpeas-canned-drained', 'Chickpeas, canned, drained', 240, '1 can, drained (240 g)', 139, 7.1, 22.5, 2.6, 6.4, 4, 212),
  greekYogurt: food('greek-yogurt-2', 'Greek yogurt, 2%, plain', 170, '3/4 cup (170 g)', 73, 9.9, 3.9, 1.9, 0, 3.6, 34),
  milk: food('milk-whole', 'Milk, whole', 240, '1 cup (240 ml)', 61, 3.2, 4.8, 3.3, 0, 5.1, 43, 'ml'),
  whey: food('whey-protein', 'Whey protein powder', 30, '1 scoop (30 g)', 400, 80, 7.5, 5, 0, 4, 200),

  // Carbs
  rice: food('white-rice-dry', 'White rice, long grain, dry', 45, '1/4 cup dry (45 g)', 365, 7.1, 80, 0.7, 1.3, 0.1, 5),
  potato: food('potato-raw', 'Potatoes, yellow, raw', 150, '1 medium (150 g)', 77, 2, 17.5, 0.1, 2.1, 0.8, 6),
  sweetPotato: food('sweet-potato-raw', 'Sweet potato, raw', 130, '1 medium (130 g)', 86, 1.6, 20.1, 0.1, 3, 4.2, 55),
  oats: food('oats-rolled-dry', 'Rolled oats, dry', 40, '1/2 cup (40 g)', 379, 13.2, 67.7, 6.5, 10.1, 1, 6),
  banana: food('banana', 'Banana', 120, '1 medium (120 g)', 89, 1.1, 22.8, 0.3, 2.6, 12.2, 1),
  cornstarch: food('cornstarch', 'Cornstarch', 8, '1 tbsp (8 g)', 381, 0.3, 91.3, 0.1, 0.9, 0, 9),
  honey: food('honey', 'Honey', 21, '1 tbsp (21 g)', 304, 0.3, 82.4, 0, 0.2, 82.1, 4),

  // Vegetables and herbs
  scallion: food('scallion-greens', 'Scallion greens (green tops only)', 15, '2 scallions, greens (15 g)', 32, 1.8, 7.3, 0.2, 2.6, 2.3, 16),
  ginger: food('ginger-fresh', 'Ginger, fresh', 6, '1 tbsp grated (6 g)', 80, 1.8, 17.8, 0.8, 2, 1.7, 13),
  parsley: food('parsley-fresh', 'Parsley, fresh', 15, '1/4 cup chopped (15 g)', 36, 3, 6.3, 0.8, 3.3, 0.9, 56),
  cilantro: food('cilantro-fresh', 'Cilantro, fresh', 8, '1/2 cup leaves (8 g)', 23, 2.1, 3.7, 0.5, 2.8, 0.9, 46),
  dill: food('dill-fresh', 'Dill, fresh', 5, '2 tbsp chopped (5 g)', 43, 3.5, 7, 1.1, 2.1, 0, 61),
  broccoli: food('broccoli-raw', 'Broccoli, raw', 90, '1 cup florets (90 g)', 34, 2.8, 6.6, 0.4, 2.6, 1.7, 33),
  bellPepper: food('bell-pepper-raw', 'Bell pepper, red, raw', 150, '1 pepper (150 g)', 31, 1, 6, 0.3, 2.1, 4.2, 4),
  zucchini: food('zucchini-raw', 'Zucchini, raw', 200, '1 medium (200 g)', 17, 1.2, 3.1, 0.3, 1, 2.5, 8),
  cucumber: food('cucumber-raw', 'Cucumber, raw', 100, '1/3 cucumber (100 g)', 15, 0.7, 3.6, 0.1, 0.5, 1.7, 2),
  carrot: food('carrot-raw', 'Carrot, raw', 60, '1 medium (60 g)', 41, 0.9, 9.6, 0.2, 2.8, 4.7, 69),

  // Fats, sauces, pantry
  garlicOil: food('garlic-infused-olive-oil', 'Garlic-infused olive oil', 14, '1 tbsp (14 g)', 884, 0, 0, 100, 0, 0, 2),
  oliveOil: food('olive-oil', 'Olive oil', 14, '1 tbsp (14 g)', 884, 0, 0, 100, 0, 0, 2),
  sesameOil: food('toasted-sesame-oil', 'Toasted sesame oil', 5, '1 tsp (5 g)', 884, 0, 0, 100, 0, 0, 0),
  tahini: food('tahini', 'Tahini', 15, '1 tbsp (15 g)', 595, 17, 21.2, 53.8, 9.3, 0.5, 115),
  peanutButter: food('peanut-butter', 'Peanut butter, smooth', 32, '2 tbsp (32 g)', 598, 22.2, 22.3, 51.4, 5, 10.5, 426),
  chia: food('chia-seeds', 'Chia seeds', 12, '1 tbsp (12 g)', 486, 16.5, 42.1, 30.7, 34.4, 0, 16),
  miso: food('miso', 'White miso paste', 17, '1 tbsp (17 g)', 198, 12.8, 25.4, 6, 5.4, 6.2, 3728),
  soy: food('soy-sauce', 'Soy sauce', 16, '1 tbsp (16 g)', 53, 8.1, 4.9, 0.6, 0.8, 0.4, 5493),
  riceVinegar: food('rice-vinegar', 'Rice vinegar', 15, '1 tbsp (15 g)', 18, 0, 0, 0, 0, 0, 2),
  redWineVinegar: food('red-wine-vinegar', 'Red wine vinegar', 15, '1 tbsp (15 g)', 19, 0, 0.3, 0, 0, 0, 8),
  lemonJuice: food('lemon-juice', 'Lemon juice', 15, '1 tbsp (15 g)', 22, 0.4, 6.9, 0.2, 0.3, 2.5, 1),
  limeJuice: food('lime-juice', 'Lime juice', 15, '1 tbsp (15 g)', 25, 0.4, 8.4, 0.1, 0.4, 1.7, 2),
}

/** Build an ingredient list from [food, grams] pairs with stable ids. */
function ings(prefix, pairs) {
  return pairs.map(([f, grams], i) => ({ id: `${prefix}-${i + 1}`, food: { ...f, per100: { ...f.per100 } }, grams }))
}

function steps(lines) {
  return lines.join('\n')
}

export const STARTER_RECIPES = [
  {
    name: 'Miso-glazed salmon with ginger rice',
    servings: 2,
    tags: ['fish', 'date night', 'quick'],
    ingredients: ings('miso-salmon', [
      [F.salmon, 340],
      [F.rice, 150],
      [F.miso, 40],
      [F.honey, 15],
      [F.soy, 15],
      [F.riceVinegar, 15],
      [F.ginger, 20],
      [F.scallion, 30],
      [F.garlicOil, 10],
      [F.sesameOil, 5],
      [F.edamame, 100],
    ]),
    steps: steps([
      'Rinse the rice until the water runs mostly clear. Put it in a pot with 300 ml water, half the grated ginger, the garlic-infused oil and a pinch of salt. Bring to a boil, cover, turn the heat to low and cook 12 minutes. Take off the heat and leave covered 10 minutes.',
      'Heat the broiler to high with a rack about 15 cm from the element. Line a small tray with foil.',
      'Whisk the miso, honey, soy sauce, rice vinegar and the rest of the ginger into a smooth glaze. Set aside 2 tablespoons for serving.',
      'Pat the salmon dry, set it skin side down on the tray and spread the glaze thickly over the top.',
      'Broil 7 to 9 minutes, until the glaze is dark and blistered at the edges and the fish flakes but is still a little glossy in the middle.',
      'While the fish cooks, cover the edamame with boiling water for 3 minutes, then drain.',
      'Fluff the rice and fold in the edamame, sesame oil and most of the scallion greens.',
      'Serve the salmon on the rice. Loosen the reserved glaze with a teaspoon of hot water, spoon it over, and finish with the remaining scallion greens.',
    ]),
    sourceUrl: '',
    notes: 'The glaze burns fast in the last minute, so stay close. Leftover salmon is good cold over rice the next day.',
  },
  {
    name: 'Crispy chicken thighs with tahini-lemon sauce and roasted sweet potato',
    servings: 2,
    tags: ['chicken', 'sauce', 'date night'],
    ingredients: ings('tahini-chicken', [
      [F.thighSkin, 450],
      [F.sweetPotato, 500],
      [F.oliveOil, 10],
      [F.tahini, 45],
      [F.lemonJuice, 30],
      [F.garlicOil, 10],
      [F.parsley, 15],
    ]),
    steps: steps([
      'Heat the oven to 220°C / 425°F. The 450 g is the weight of the meat and skin: buy about 600 g of bone-in thighs (4 medium).',
      'Cut the sweet potato into 2 cm wedges. Toss on a tray with the olive oil, 1 teaspoon smoked paprika, 1/2 teaspoon cumin and salt. Roast on the upper rack for 35 minutes, turning once.',
      'Pat the chicken very dry and season both sides well with salt and pepper.',
      'Lay the thighs skin side down in a cold oven-safe skillet. Set over medium heat and leave them alone for 12 to 14 minutes, until the fat has rendered and the skin is deep golden and releases on its own.',
      'Flip the thighs, move the skillet to the oven and roast 12 to 15 minutes, until the thickest part reaches 79°C / 175°F.',
      'Make the sauce: whisk the tahini, lemon juice, garlic-infused oil and a pinch of salt. It will seize up. Whisk in 3 to 4 tablespoons of cold water, a little at a time, until it is pale and pourable.',
      'Rest the chicken 5 minutes. Spoon the sauce onto plates, set the sweet potato and chicken on top, and finish with parsley and a spoonful of the pan juices.',
    ]),
    sourceUrl: '',
    notes: 'Starting in a cold pan is what makes the skin crisp. Double the sauce: it keeps a week in the fridge and goes on everything.',
  },
  {
    name: 'Steak with scallion chimichurri and crispy potatoes',
    servings: 2,
    tags: ['beef', 'sauce', 'date night'],
    ingredients: ings('steak-chimi', [
      [F.sirloin, 400],
      [F.potato, 600],
      [F.oliveOil, 15],
      [F.scallion, 40],
      [F.parsley, 30],
      [F.garlicOil, 30],
      [F.redWineVinegar, 20],
    ]),
    steps: steps([
      'Take the steak out of the fridge and salt it generously on both sides. Heat the oven to 230°C / 450°F with a tray inside.',
      'Cut the potatoes into 3 cm chunks. Boil in well-salted water for 8 minutes, until the edges are just soft. Drain, then shake the pot hard to rough up the surfaces.',
      'Toss the potatoes with the olive oil and salt, tip onto the hot tray in one layer and roast 30 to 35 minutes, turning once, until deeply golden and crisp.',
      'Make the chimichurri: finely chop the scallion greens and parsley. Stir together with the garlic-infused oil, red wine vinegar, 1/2 teaspoon dried oregano, a pinch of chili flakes and 1/2 teaspoon salt. Let it sit while the steak cooks.',
      'Pat the steak dry. Heat a heavy skillet over high heat until it just starts to smoke. Sear the steak 3 to 4 minutes per side for medium-rare (54°C / 130°F in the middle).',
      'Rest the steak 8 minutes on a board, then slice against the grain.',
      'Pile the potatoes next to the steak and spoon the chimichurri over both, along with any juices from the board.',
    ]),
    sourceUrl: '',
    notes: 'Resting matters more than the exact sear time. The chimichurri is even better made an hour ahead.',
  },
  {
    name: 'Peanut-lime chicken rice bowls',
    servings: 4,
    tags: ['chicken', 'sauce', 'batch'],
    ingredients: ings('peanut-chicken', [
      [F.thigh, 700],
      [F.rice, 300],
      [F.peanutButter, 90],
      [F.limeJuice, 45],
      [F.soy, 30],
      [F.honey, 20],
      [F.ginger, 15],
      [F.sesameOil, 10],
      [F.garlicOil, 15],
      [F.cucumber, 200],
      [F.carrot, 150],
      [F.scallion, 30],
      [F.cilantro, 15],
    ]),
    steps: steps([
      'Rinse the rice and cook it with 600 ml water and a pinch of salt: bring to a boil, cover, cook on low 12 minutes, then rest covered 10 minutes.',
      'Whisk the peanut butter, lime juice, soy sauce, honey, grated ginger and sesame oil. Thin with 3 to 5 tablespoons of warm water until it pours like cream. Taste: it should be salty, sharp and a little sweet.',
      'Cut the chicken into bite-size pieces and season with salt and pepper.',
      'Heat the garlic-infused oil in a large skillet over medium-high heat. Add the chicken in one layer and cook 4 minutes without moving it, then stir and cook 4 to 5 minutes more, until browned and cooked through.',
      'Take the pan off the heat and toss the chicken with a third of the sauce so it glazes.',
      'Slice the cucumber and shred or ribbon the carrot.',
      'Build the bowls: rice, chicken, cucumber and carrot. Drizzle with the rest of the sauce and top with scallion greens and cilantro.',
    ]),
    sourceUrl: '',
    notes: 'Keeps 4 days. Store the sauce and the raw vegetables separately and add them after reheating the chicken and rice.',
  },
  {
    name: 'Crispy sesame-ginger tofu with jammy eggs and rice',
    servings: 2,
    tags: ['vegetarian', 'sauce', 'quick'],
    ingredients: ings('sesame-tofu', [
      [F.tofu, 400],
      [F.egg, 200],
      [F.rice, 150],
      [F.broccoli, 200],
      [F.cornstarch, 20],
      [F.garlicOil, 15],
      [F.soy, 30],
      [F.honey, 15],
      [F.riceVinegar, 15],
      [F.ginger, 15],
      [F.sesameOil, 10],
      [F.scallion, 30],
    ]),
    steps: steps([
      'Rinse the rice and cook it with 300 ml water and a pinch of salt: boil, cover, 12 minutes on low, then rest covered 10 minutes.',
      'Press the tofu between paper towels under something heavy for 10 minutes. Tear it into rough bite-size pieces (torn edges crisp better than cut ones) and toss with the cornstarch and a pinch of salt.',
      'Lower the 4 eggs into boiling water and cook exactly 7 minutes. Move to cold water, then peel.',
      'Stir together the soy sauce, honey, rice vinegar, grated ginger, sesame oil and 2 tablespoons of water.',
      'Heat the garlic-infused oil in a non-stick skillet over medium-high heat. Add the tofu in one layer and cook 8 to 10 minutes, turning every couple of minutes, until crisp and golden all over.',
      'Push the tofu to one side, add the broccoli with 2 tablespoons of water, cover and steam 3 minutes.',
      'Pour in the sauce and toss for about a minute, until it turns sticky and coats everything.',
      'Serve over the rice with the eggs halved on top and plenty of scallion greens.',
    ]),
    sourceUrl: '',
    notes: 'Seven minutes gives a set white and a jammy yolk for large eggs straight from the fridge.',
  },
  {
    name: 'Roasted cod with yogurt-dill sauce and lemony potatoes',
    servings: 2,
    tags: ['fish', 'sauce', 'dairy'],
    ingredients: ings('yogurt-cod', [
      [F.cod, 400],
      [F.potato, 500],
      [F.oliveOil, 15],
      [F.garlicOil, 15],
      [F.greekYogurt, 200],
      [F.dill, 10],
      [F.scallion, 20],
      [F.lemonJuice, 30],
      [F.cucumber, 100],
    ]),
    steps: steps([
      'Heat the oven to 220°C / 425°F.',
      'Halve the potatoes, or quarter them if large. Toss on a tray with the olive oil, salt and pepper and roast 20 minutes.',
      'Make the sauce: stir the yogurt with the chopped dill, finely sliced scallion greens, half the lemon juice, half the garlic-infused oil and a good pinch of salt. Grate or finely dice the cucumber, squeeze out the water and fold it in.',
      'Pat the cod dry. Rub with the remaining garlic-infused oil, 1/2 teaspoon paprika, salt and pepper.',
      'Turn the potatoes, push them to the edges and set the cod in the middle of the tray. Roast 10 to 12 minutes, until the fish is opaque and flakes easily.',
      'Squeeze the rest of the lemon juice over the potatoes while they are hot.',
      'Spread the sauce on plates and set the potatoes and cod on top. Finish with extra dill and black pepper.',
    ]),
    sourceUrl: '',
    notes: 'Works with any firm white fish: haddock, pollock or halibut. Fish and dairy only, so keep it off the table with meat.',
  },
  {
    name: 'Big-batch smoky roast vegetables and chickpeas',
    servings: 6,
    tags: ['vegetarian', 'batch', 'base'],
    ingredients: ings('roast-veg', [
      [F.sweetPotato, 600],
      [F.broccoli, 400],
      [F.bellPepper, 300],
      [F.zucchini, 300],
      [F.chickpeas, 480],
      [F.oliveOil, 30],
      [F.garlicOil, 15],
      [F.lemonJuice, 30],
    ]),
    steps: steps([
      'Heat the oven to 220°C / 425°F with two large trays inside.',
      'Cut the sweet potato into 2 cm cubes, the broccoli into florets, and the peppers and zucchini into 3 cm chunks. Drain, rinse and pat dry the chickpeas (2 cans).',
      'Toss the sweet potato and chickpeas with half the olive oil, 2 teaspoons smoked paprika, 1 teaspoon cumin and 1 teaspoon salt. Spread on the first hot tray.',
      'Toss the broccoli, peppers and zucchini with the remaining olive oil and 1/2 teaspoon salt. Spread on the second tray. Do not crowd them, or they steam instead of browning.',
      'Roast both trays 25 to 30 minutes, swapping shelves and turning halfway, until the edges are charred and the chickpeas are crisp.',
      'Combine everything in a big bowl and toss with the garlic-infused oil and lemon juice while hot. Taste for salt.',
      'Cool completely before boxing up. Keeps 5 days in the fridge.',
    ]),
    sourceUrl: '',
    notes: 'A base, not a full meal: add it to salmon, chicken, eggs or tofu, or eat with the tahini-lemon sauce.',
  },
  {
    name: 'Peanut butter banana protein overnight oats',
    servings: 1,
    tags: ['breakfast', 'vegetarian', 'dairy', 'high calorie', 'quick'],
    ingredients: ings('pb-oats', [
      [F.oats, 80],
      [F.milk, 250],
      [F.greekYogurt, 100],
      [F.whey, 30],
      [F.peanutButter, 30],
      [F.banana, 120],
      [F.chia, 10],
      [F.honey, 10],
    ]),
    steps: steps([
      'In a large jar or container, whisk the milk and protein powder until there are no lumps.',
      'Stir in the oats, yogurt, chia seeds, honey and a pinch of salt.',
      'Mash half the banana and stir it through. Slice the other half and keep it for the top.',
      'Cover and refrigerate at least 4 hours, ideally overnight.',
      'In the morning, loosen with a splash of milk if it is too thick. Top with the peanut butter and sliced banana.',
    ]),
    sourceUrl: '',
    notes: 'About 1,000 kcal in one jar. Make three at once: they keep 3 days. Add the sliced banana on the day.',
  },
]

export default STARTER_RECIPES
