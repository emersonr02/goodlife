// Common foods in Portugal with average values per 100 g (or 100 ml for drinks).
// Carbohydrates follow the EU label convention (fibre not included).
// Portions are the usual household measures, so food can be logged without a scale.
// Values are averages from food composition tables; brands differ, so packaged food
// is better logged by barcode.

const f = (id, name, group, kcal, protein, carbs, fat, portions = [], extra = {}) => ({
  id: "pt-" + id, name, group, per100: { kcal, protein, carbs, fat }, portions, source: "pt", pop: POPULAR[id] || 0, ...extra
});
// How common a food is in everyday Portuguese meals (search and suggestions rank these first).
const POPULAR = {
  "chicken-breast-grilled": 3, egg: 3, "rice-cooked": 3, "greek-yogurt-light": 3, banana: 3, "bread-white": 3, oats: 3,
  "tuna-water": 3, "milk-semi": 3, "olive-oil": 3, "potato-boiled": 2, "pasta-cooked": 2, "turkey-breast": 2, "beef-steak": 2,
  "salmon": 2, "cod": 2, "veg-soup": 3, apple: 2, "fresh-cheese": 2, "ham-turkey": 2, "bread-sliced": 2, whey: 2, skyr: 2,
  "sweet-potato": 2, "salad-mix": 2, "beef-mince-5": 2, "cottage": 1, "hake": 1, coffee: 2, "galao": 1, orange: 1
};
const P = (label, grams) => ({ label, grams });

export const FOOD_GROUPS = [
  ["protein", "Carne, peixe e ovos"],
  ["dairy", "Lacticínios"],
  ["carbs", "Pão, cereais e massas"],
  ["legumes", "Leguminosas"],
  ["fruit", "Fruta"],
  ["veg", "Legumes e sopas"],
  ["fat", "Gorduras, frutos secos e molhos"],
  ["sweet", "Doces e snacks"],
  ["drink", "Bebidas"],
  ["dish", "Pratos"]
];

export const FOODS = [
  // ---------- carne, peixe, ovos ----------
  f("chicken-breast-grilled", "Peito de frango grelhado", "protein", 165, 31, 0, 3.6, [P("1 bife", 120), P("1 peito", 170)]),
  f("chicken-breast-raw", "Peito de frango cru", "protein", 120, 22.5, 0, 2.6, [P("1 peito", 200)]),
  f("chicken-thigh-roast", "Coxa de frango assada sem pele", "protein", 178, 24, 0, 8.5, [P("1 coxa", 110)]),
  f("chicken-roast-skin", "Frango assado com pele", "protein", 215, 23, 0, 13.4, [P("1/4 de frango", 250)]),
  f("turkey-breast", "Peito de peru grelhado", "protein", 135, 30, 0, 1.5, [P("1 bife", 120)]),
  f("beef-steak", "Bife de vaca grelhado", "protein", 180, 28, 0, 7, [P("1 bife", 150)]),
  f("beef-mince-5", "Carne picada de vaca (5% gordura)", "protein", 137, 21, 0, 5, [P("1 doseada", 125)]),
  f("pork-loin", "Lombo de porco grelhado", "protein", 172, 27, 0, 7, [P("1 bife", 120)]),
  f("burger-beef", "Hambúrguer de vaca grelhado", "protein", 250, 26, 0, 16, [P("1 hambúrguer", 110)]),
  f("ham-turkey", "Presunto de peru", "protein", 104, 18, 1.5, 3, [P("1 fatia", 20)]),
  f("ham-pork", "Presunto de porco", "protein", 115, 17, 1.5, 4.5, [P("1 fatia", 20)]),
  f("presunto", "Presunto", "protein", 241, 30, 0, 13.5, [P("1 fatia", 15)]),
  f("chourico", "Chouriço", "protein", 455, 24, 2, 39, [P("3 rodelas", 20)]),
  f("sausage", "Salsichas tipo Frankfurt", "protein", 270, 12, 2, 24, [P("1 salsicha", 40)]),
  f("egg", "Ovo", "protein", 155, 13, 1.1, 11, [P("1 ovo", 55), P("2 ovos", 110)], { tags: ["breakfast"] }),
  f("egg-white", "Clara de ovo", "protein", 52, 11, 0.7, 0.2, [P("1 clara", 33)]),
  f("omelette", "Omelete simples", "protein", 154, 10.6, 0.6, 11.7, [P("omelete de 2 ovos", 120)]),
  f("tuna-water", "Atum ao natural (escorrido)", "protein", 116, 26, 0, 1, [P("1 lata", 56), P("lata grande", 80)]),
  f("tuna-oil", "Atum em óleo (escorrido)", "protein", 198, 29, 0, 8.2, [P("1 lata", 56)]),
  f("salmon", "Salmão grelhado", "protein", 206, 22, 0, 13, [P("1 posta", 150)]),
  f("cod", "Bacalhau cozido", "protein", 103, 22.8, 0, 0.9, [P("1 posta", 180)]),
  f("hake", "Pescada cozida", "protein", 90, 19, 0, 1.5, [P("1 posta", 150)]),
  f("seabream", "Dourada ou robalo grelhado", "protein", 135, 24, 0, 4.2, [P("1 peixe", 200)]),
  f("sardines", "Sardinha grelhada", "protein", 208, 25, 0, 11.5, [P("1 sardinha", 50)]),
  f("sardines-can", "Sardinha em lata (escorrida)", "protein", 208, 24.6, 0, 11.5, [P("1 lata", 84)]),
  f("shrimp", "Camarão cozido", "protein", 99, 24, 0.2, 0.3, [P("1 dose", 100)]),
  f("squid", "Lulas grelhadas", "protein", 110, 20, 2, 2, [P("1 dose", 180)]),
  f("octopus", "Polvo cozido", "protein", 164, 30, 4.4, 2.1, [P("1 dose", 180)]),
  f("tofu", "Tofu firme", "protein", 144, 17, 3, 8.7, [P("1/2 bloco", 100)]),

  // ---------- lacticínios ----------
  f("greek-yogurt-light", "Iogurte grego natural magro", "dairy", 59, 10, 3.6, 0.4, [P("1 iogurte", 150)], { tags: ["breakfast", "snack"] }),
  f("greek-yogurt", "Iogurte grego natural (gordo)", "dairy", 125, 3.8, 4.5, 10, [P("1 iogurte", 125)], { tags: ["breakfast", "snack"] }),
  f("skyr", "Skyr natural", "dairy", 63, 11, 4, 0.2, [P("1 iogurte", 150)], { tags: ["breakfast", "snack"] }),
  f("protein-yogurt", "Iogurte proteico (natural)", "dairy", 61, 10, 4.5, 0.2, [P("1 iogurte", 160)], { tags: ["snack"] }),
  f("yogurt-plain-light", "Iogurte natural magro", "dairy", 46, 4.5, 6, 0.2, [P("1 iogurte", 125)]),
  f("milk-semi", "Leite meio-gordo", "dairy", 46, 3.3, 4.8, 1.6, [P("1 copo", 250), P("1 chávena", 200)], { tags: ["breakfast"] }),
  f("milk-skim", "Leite magro", "dairy", 35, 3.4, 4.9, 0.2, [P("1 copo", 250)]),
  f("milk-whole", "Leite gordo", "dairy", 64, 3.2, 4.7, 3.6, [P("1 copo", 250)]),
  f("oat-drink", "Bebida de aveia", "dairy", 45, 1, 6.6, 1.5, [P("1 copo", 250)]),
  f("soy-drink", "Bebida de soja sem açúcar", "dairy", 33, 3.3, 0.6, 1.8, [P("1 copo", 250)]),
  f("fresh-cheese", "Queijo fresco", "dairy", 105, 10, 3, 6, [P("1 unidade pequena", 65), P("1 fatia", 30)]),
  f("fresh-cheese-light", "Queijo fresco magro", "dairy", 70, 11, 3.4, 1.5, [P("1 unidade pequena", 65)]),
  f("requeijao", "Requeijão", "dairy", 150, 10, 3.5, 10, [P("1 colher de sopa", 30)]),
  f("cottage", "Queijo cottage", "dairy", 98, 11, 3.4, 4.3, [P("1 embalagem", 200), P("2 colheres de sopa", 60)]),
  f("edam", "Queijo flamengo", "dairy", 345, 25, 0.5, 27, [P("1 fatia", 20)]),
  f("edam-light", "Queijo flamengo magro", "dairy", 268, 30, 0.5, 16, [P("1 fatia", 20)]),
  f("mozzarella", "Mozzarella fresca", "dairy", 250, 18, 2, 19, [P("1 bola", 125)]),
  f("parmesan", "Queijo parmesão", "dairy", 431, 38, 4, 29, [P("1 colher de sopa ralado", 10)]),
  f("butter", "Manteiga", "fat", 740, 0.7, 0.6, 82, [P("1 colher de chá", 5), P("para 1 pão", 8)]),
  f("whey", "Proteína whey (pó)", "dairy", 390, 78, 7, 6, [P("1 dose", 30)], { tags: ["snack"] }),

  // ---------- pão, cereais, massas, tubérculos ----------
  f("rice-cooked", "Arroz branco cozido", "carbs", 130, 2.7, 28, 0.3, [P("1 prato", 180), P("1/2 prato", 100)]),
  f("rice-brown-cooked", "Arroz integral cozido", "carbs", 123, 2.7, 25.6, 1, [P("1 prato", 180)]),
  f("rice-raw", "Arroz cru", "carbs", 360, 7, 79, 0.6, [P("1 dose crua", 75)]),
  f("pasta-cooked", "Massa cozida", "carbs", 158, 5.8, 31, 0.9, [P("1 prato", 200)]),
  f("pasta-raw", "Massa crua", "carbs", 371, 13, 75, 1.5, [P("1 dose crua", 80)]),
  f("pasta-ww-cooked", "Massa integral cozida", "carbs", 124, 5.3, 26.5, 0.5, [P("1 prato", 200)]),
  f("potato-boiled", "Batata cozida", "carbs", 87, 1.9, 20, 0.1, [P("1 batata média", 150)]),
  f("sweet-potato", "Batata-doce assada", "carbs", 90, 2, 20.7, 0.2, [P("1 batata-doce", 200)]),
  f("fries", "Batatas fritas (caseiras)", "carbs", 312, 3.4, 41, 15, [P("1 dose", 150)]),
  f("mash", "Puré de batata", "carbs", 105, 2, 16, 4, [P("1 dose", 200)]),
  f("bread-white", "Pão (carcaça)", "carbs", 270, 8.8, 54, 1.5, [P("1 carcaça", 60)], { tags: ["breakfast"] }),
  f("bread-mixed", "Pão de mistura", "carbs", 260, 8.5, 50, 1.8, [P("1 pão", 70)], { tags: ["breakfast"] }),
  f("bread-sliced", "Pão de forma", "carbs", 260, 8, 48, 3.5, [P("1 fatia", 28), P("2 fatias", 56)], { tags: ["breakfast"] }),
  f("bread-ww-sliced", "Pão de forma integral", "carbs", 250, 10, 43, 3.5, [P("1 fatia", 30), P("2 fatias", 60)], { tags: ["breakfast"] }),
  f("bread-rye", "Pão de centeio", "carbs", 259, 8.5, 48, 3.3, [P("1 fatia", 35)]),
  f("broa", "Broa de milho", "carbs", 230, 5.5, 46, 2, [P("1 fatia", 50)]),
  f("toast-ww", "Tostas integrais", "carbs", 395, 13, 70, 5, [P("2 tostas", 16)]),
  f("oats", "Flocos de aveia", "carbs", 375, 13.5, 60, 7, [P("1/2 chávena", 40), P("3 colheres de sopa", 30)], { tags: ["breakfast"] }),
  f("granola", "Granola", "carbs", 450, 10, 64, 16, [P("1 taça", 50)], { tags: ["breakfast"] }),
  f("cornflakes", "Cereais tipo corn flakes", "carbs", 378, 7, 84, 0.9, [P("1 taça", 30)], { tags: ["breakfast"] }),
  f("wrap", "Tortilha de trigo (wrap)", "carbs", 310, 8.5, 52, 7, [P("1 tortilha", 62)]),
  f("couscous", "Cuscuz cozido", "carbs", 112, 3.8, 23, 0.2, [P("1 prato", 180)]),
  f("quinoa", "Quinoa cozida", "carbs", 120, 4.4, 21.3, 1.9, [P("1 prato", 180)]),
  f("rice-cake", "Bolacha de arroz", "sweet", 387, 8, 81, 2.8, [P("1 bolacha", 8)], { tags: ["snack"] }),

  // ---------- leguminosas ----------
  f("beans-red", "Feijão encarnado cozido", "legumes", 127, 8.7, 22.8, 0.5, [P("1 concha", 120)]),
  f("beans-black", "Feijão preto cozido", "legumes", 132, 8.9, 23.7, 0.5, [P("1 concha", 120)]),
  f("chickpeas", "Grão-de-bico cozido", "legumes", 164, 8.9, 27.4, 2.6, [P("1 concha", 120)]),
  f("lentils", "Lentilhas cozidas", "legumes", 116, 9, 20, 0.4, [P("1 concha", 120)]),
  f("peas", "Ervilhas cozidas", "legumes", 81, 5.4, 14.5, 0.4, [P("1 dose", 100)]),
  f("corn", "Milho doce (lata)", "carbs", 82, 2.7, 16, 1.2, [P("2 colheres de sopa", 40)]),

  // ---------- fruta ----------
  f("banana", "Banana", "fruit", 89, 1.1, 23, 0.3, [P("1 banana", 120)], { tags: ["breakfast", "snack"] }),
  f("apple", "Maçã", "fruit", 52, 0.3, 14, 0.2, [P("1 maçã", 160)], { tags: ["snack"] }),
  f("pear", "Pera", "fruit", 57, 0.4, 15, 0.1, [P("1 pera", 170)], { tags: ["snack"] }),
  f("orange", "Laranja", "fruit", 47, 0.9, 12, 0.1, [P("1 laranja", 180)], { tags: ["snack"] }),
  f("tangerine", "Tangerina", "fruit", 53, 0.8, 13, 0.3, [P("1 tangerina", 80)], { tags: ["snack"] }),
  f("strawberries", "Morangos", "fruit", 32, 0.7, 7.7, 0.3, [P("1 taça", 150)]),
  f("blueberries", "Mirtilos", "fruit", 57, 0.7, 14.5, 0.3, [P("1 mão cheia", 50)]),
  f("kiwi", "Kiwi", "fruit", 61, 1.1, 14.7, 0.5, [P("1 kiwi", 75)], { tags: ["snack"] }),
  f("grapes", "Uvas", "fruit", 69, 0.7, 18, 0.2, [P("1 cacho pequeno", 100)]),
  f("watermelon", "Melancia", "fruit", 30, 0.6, 7.6, 0.2, [P("1 fatia", 300)]),
  f("melon", "Melão", "fruit", 34, 0.8, 8.2, 0.2, [P("1 fatia", 200)]),
  f("pineapple", "Ananás", "fruit", 50, 0.5, 13, 0.1, [P("1 rodela", 80)]),
  f("mango", "Manga", "fruit", 60, 0.8, 15, 0.4, [P("1/2 manga", 150)]),
  f("peach", "Pêssego", "fruit", 39, 0.9, 9.5, 0.3, [P("1 pêssego", 150)]),
  f("avocado", "Abacate", "fruit", 160, 2, 8.5, 14.7, [P("1/2 abacate", 80)]),

  // ---------- legumes e sopas ----------
  f("veg-soup", "Sopa de legumes", "veg", 40, 1.3, 5.5, 1.3, [P("1 prato", 300), P("1 taça", 250)]),
  f("caldo-verde", "Caldo verde", "veg", 55, 1.8, 6, 2.5, [P("1 prato", 300)]),
  f("broccoli", "Brócolos cozidos", "veg", 35, 2.4, 4.4, 0.4, [P("1 dose", 150)]),
  f("spinach", "Espinafres", "veg", 23, 2.9, 1.4, 0.4, [P("1 dose", 100)]),
  f("lettuce", "Alface", "veg", 15, 1.4, 1.5, 0.2, [P("1 prato de salada", 50)]),
  f("tomato", "Tomate", "veg", 18, 0.9, 2.7, 0.2, [P("1 tomate", 120)]),
  f("cucumber", "Pepino", "veg", 15, 0.7, 3, 0.1, [P("1/2 pepino", 150)]),
  f("carrot", "Cenoura", "veg", 41, 0.9, 6.8, 0.2, [P("1 cenoura", 70)]),
  f("onion", "Cebola", "veg", 40, 1.1, 7.6, 0.1, [P("1/2 cebola", 60)]),
  f("pepper", "Pimento", "veg", 26, 1, 4.2, 0.3, [P("1/2 pimento", 80)]),
  f("courgette", "Curgete", "veg", 17, 1.2, 2.2, 0.3, [P("1/2 curgete", 150)]),
  f("cauliflower", "Couve-flor cozida", "veg", 25, 1.9, 3, 0.3, [P("1 dose", 150)]),
  f("green-beans", "Feijão-verde cozido", "veg", 35, 1.9, 4.6, 0.3, [P("1 dose", 150)]),
  f("mushrooms", "Cogumelos", "veg", 22, 3.1, 2.3, 0.3, [P("1 dose", 100)]),
  f("pumpkin", "Abóbora", "veg", 26, 1, 5.5, 0.1, [P("1 dose", 150)]),
  f("salad-mix", "Salada mista (alface, tomate, cebola)", "veg", 18, 1, 2.6, 0.2, [P("1 prato", 150)]),

  // ---------- gorduras, frutos secos, molhos ----------
  f("olive-oil", "Azeite", "fat", 884, 0, 0, 100, [P("1 colher de sopa", 13), P("1 colher de chá", 5)]),
  f("oil", "Óleo vegetal", "fat", 884, 0, 0, 100, [P("1 colher de sopa", 13)]),
  f("almonds", "Amêndoas", "fat", 579, 21, 22, 50, [P("1 mão cheia", 25)], { tags: ["snack"] }),
  f("walnuts", "Nozes", "fat", 654, 15, 14, 65, [P("1 mão cheia", 25)], { tags: ["snack"] }),
  f("peanuts", "Amendoins", "fat", 567, 26, 16, 49, [P("1 mão cheia", 25)], { tags: ["snack"] }),
  f("cashews", "Cajus", "fat", 553, 18, 30, 44, [P("1 mão cheia", 25)], { tags: ["snack"] }),
  f("peanut-butter", "Manteiga de amendoim", "fat", 588, 25, 20, 50, [P("1 colher de sopa", 16)], { tags: ["breakfast"] }),
  f("mayonnaise", "Maionese", "fat", 680, 1, 1, 75, [P("1 colher de sopa", 15)]),
  f("ketchup", "Ketchup", "fat", 112, 1.2, 26, 0.1, [P("1 colher de sopa", 15)]),
  f("mustard", "Mostarda", "fat", 66, 4, 5.3, 3.3, [P("1 colher de chá", 5)]),
  f("soy-sauce", "Molho de soja", "fat", 53, 8, 4.9, 0.6, [P("1 colher de sopa", 15)]),

  // ---------- doces e snacks ----------
  f("dark-choc", "Chocolate negro 70%", "sweet", 600, 7.8, 46, 43, [P("1 quadrado", 10)], { tags: ["snack"] }),
  f("milk-choc", "Chocolate de leite", "sweet", 535, 7.6, 59, 30, [P("1 quadrado", 10)]),
  f("maria", "Bolachas Maria", "sweet", 440, 7, 74, 12, [P("1 bolacha", 6), P("4 bolachas", 24)], { tags: ["snack"] }),
  f("croissant", "Croissant", "sweet", 406, 8, 46, 21, [P("1 croissant", 60)], { tags: ["breakfast"] }),
  f("pastel-nata", "Pastel de nata", "sweet", 320, 5, 40, 16, [P("1 pastel", 65)], { tags: ["snack"] }),
  f("bola-berlim", "Bola de Berlim", "sweet", 360, 6, 45, 17, [P("1 bola", 110)]),
  f("ice-cream", "Sorvete de creme", "sweet", 207, 3.5, 24, 11, [P("1 bola", 60)]),
  f("chips", "Batatas fritas de pacote", "sweet", 536, 7, 53, 35, [P("1 pacote pequeno", 45)]),
  f("popcorn", "Pipocas simples", "sweet", 387, 13, 78, 4.5, [P("1 taça", 25)]),
  f("sugar", "Açúcar", "sweet", 400, 0, 100, 0, [P("1 pacote", 6), P("1 colher de chá", 5)]),
  f("honey", "Mel", "sweet", 304, 0.3, 82, 0, [P("1 colher de chá", 7)]),
  f("jam", "Compota", "sweet", 250, 0.4, 61, 0.1, [P("1 colher de chá", 10)]),
  f("nutella", "Creme de cacau e avelã", "sweet", 539, 6.3, 57.5, 30.9, [P("1 colher de sopa", 15)]),
  f("dates", "Tâmaras", "fruit", 282, 2.5, 75, 0.4, [P("2 tâmaras", 16)]),
  f("raisins", "Passas", "fruit", 299, 3, 79, 0.5, [P("1 colher de sopa", 15)]),

  // ---------- bebidas (por 100 ml) ----------
  f("coffee", "Café expresso", "drink", 2, 0.1, 0, 0.2, [P("1 café", 30)]),
  f("galao", "Galão", "drink", 40, 2.8, 4.2, 1.4, [P("1 galão", 250)], { tags: ["breakfast"] }),
  f("orange-juice", "Suco de laranja natural", "drink", 45, 0.7, 10.4, 0.2, [P("1 copo", 250)]),
  f("cola", "Refrigerante de cola", "drink", 42, 0, 10.6, 0, [P("1 lata", 330)]),
  f("cola-zero", "Refrigerante zero", "drink", 0.3, 0, 0, 0, [P("1 lata", 330)]),
  f("beer", "Cerveja", "drink", 43, 0.5, 3.6, 0, [P("1 imperial", 200), P("1 garrafa", 330)], { alcohol: 3.9 }),
  f("wine", "Vinho", "drink", 85, 0.1, 2.6, 0, [P("1 copo", 150)], { alcohol: 10 }),

  // ---------- pratos (estimativas por 100 g) ----------
  f("bacalhau-bras", "Bacalhau à Brás", "dish", 170, 9, 10, 11, [P("1 prato", 350)]),
  f("francesinha", "Francesinha", "dish", 245, 13, 14, 15, [P("1 francesinha", 550)]),
  f("arroz-pato", "Arroz de pato", "dish", 190, 9, 20, 8, [P("1 prato", 350)]),
  f("feijoada", "Feijoada", "dish", 150, 8, 10, 8, [P("1 prato", 350)]),
  f("bitoque", "Bitoque", "dish", 190, 11, 15, 10, [P("1 prato", 450)]),
  f("pizza", "Pizza margherita", "dish", 266, 11, 33, 10, [P("1 fatia", 110), P("1 pizza média", 450)]),
  f("fastfood-burger", "Hambúrguer completo (fast food)", "dish", 250, 13, 25, 11, [P("1 hambúrguer", 220)]),
  f("sushi", "Sushi (média)", "dish", 145, 6, 27, 1.5, [P("8 peças", 200)]),
  f("bolognese", "Esparguete à bolonhesa", "dish", 140, 7, 17, 5, [P("1 prato", 350)]),
  f("lasagna", "Lasanha", "dish", 150, 8, 13, 7, [P("1 dose", 300)]),
  f("sandes-mista", "Sandes mista", "dish", 260, 13, 30, 10, [P("1 sandes", 120)]),
  f("tosta-mista", "Tosta mista", "dish", 290, 14, 30, 12, [P("1 tosta", 150)]),
  f("prego", "Prego no pão", "dish", 245, 14, 26, 9, [P("1 prego", 200)]),
  f("frango-churrasco", "Frango de churrasco com batatas", "dish", 210, 14, 12, 12, [P("1 prato", 450)]),
  f("salad-tuna", "Salada de atum com ovo", "dish", 95, 9, 3, 5, [P("1 prato", 350)])
];

export const FOOD_BY_ID = Object.fromEntries(FOODS.map(x => [x.id, x]));

const strip = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Local search: every word must appear; earlier and shorter names rank first. */
export function searchLocalFoods(q, list = FOODS, limit = 12) {
  const words = strip(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  // "ovos" finds "Ovo", "pães" finds "pão": each word also matches without its plural ending
  const stems = words.map(w => (w.length > 3 ? w.replace(/(oes|aes)$/, "ao").replace(/ais$/, "al").replace(/eis$/, "el").replace(/res$/, "r").replace(/s$/, "") : w));
  return list
    .map(x => ({ x, n: strip(x.name + " " + (x.brand || "") + " " + (x.alias || "")) }))
    .filter(({ n }) => words.every((w, i) => n.includes(w) || n.includes(stems[i])))
    .map(({ x, n }) => ({ x, score: n.indexOf(words[0]) * 0.5 + n.length / 20 - (x.pop || 0) * 3 - (x.uses ? Math.min(10, x.uses) : 0) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(r => r.x);
}

/** Foods that close a protein gap: grams needed and the calories that come with them. */
export function proteinOptions(missingGrams, extra = [], limit = 5) {
  if (!(missingGrams > 5)) return [];
  const pool = [...extra, ...FOODS].filter(x => x.per100 && x.per100.protein >= 9);
  const seen = new Set();
  return pool
    .filter(x => { const k = strip(x.name); if (seen.has(k)) return false; seen.add(k); return true })
    .map(x => {
      const grams = Math.round((missingGrams / x.per100.protein) * 100);
      const portion = (x.portions || []).find(p => Math.abs(p.grams - grams) / grams < 0.35);
      const density = x.per100.protein / Math.max(1, x.per100.kcal);
      return { food: x, grams, kcal: Math.round((x.per100.kcal * grams) / 100), density, rank: density * (1 + (x.pop || 0) * 0.25 + (x.uses ? 0.5 : 0)), portion };
    })
    .filter(o => o.grams <= 300)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit);
}
