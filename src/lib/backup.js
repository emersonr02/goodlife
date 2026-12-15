import { saveTextFile } from "../native/files.js";
const DOCS = ["config/main", "config/routine"];
export const COLLECTIONS = ["transactions", "weights", "sleep", "workouts", "media", "wishlist", "reviews", "tasks", "debts", "foodLog", "foods", "goals", "water", "events", "closures", "steps", "subjects", "studyItems", "cards", "langSessions", "recipes", "savedMeals", "leftovers", "deadlines", "funds", "habits", "habitLogs", "people", "projects", "journal", "screen", "games"];

export async function exportAll(db) {
  const out = { app: "goodlife", version: 2, exportedAt: new Date().toISOString(), docs: {} };
  for (const p of DOCS) { const s = await db.doc(p).get(); if (s.exists) out.docs[p] = s.data() }
  for (const c of COLLECTIONS) {
    const s = await db.collection(c).get();
    // Calendar copies are left out (they come back on the next sync and hold other people's meetings).
    s.docs.forEach(d => { const v = d.data(); if (c !== "events" || v.sourceId === "goodlife") out.docs[c + "/" + d.id] = v });
  }
  return out;
}

export function downloadJson(name, data) {
  return saveTextFile(name, JSON.stringify(data, null, 1), "application/json");
}

/** Writes every document of a backup file. Returns the number written. */
export async function importAll(db, file, onProgress) {
  const data = JSON.parse(await file.text());
  return importDocs(db, data && data.docs, onProgress);
}

/** Writes a set of documents (path -> data), as a backup or the test-mode database holds them. */
export async function importDocs(db, docs, onProgress) {
  if (!docs || typeof docs !== "object") throw new Error("invalid");
  const paths = Object.keys(docs).filter(p => p.split("/").length === 2);
  let n = 0;
  for (const p of paths) {
    await db.doc(p).set(docs[p]);
    n++;
    if (onProgress && n % 10 === 0) onProgress(n, paths.length);
  }
  return n;
}

export const DEFAULT_CONFIG = {
  monthlyIncome: 0, savingsTarget: 0, householdSplit: 1, gymDays: [1, 2, 3, 4, 5], workoutPlan: [],
  budget: [
    { cat: "Casa e contas", amount: 0, fixed: true }, { cat: "Alimentação", amount: 0 }, { cat: "Transporte", amount: 0 },
    { cat: "Saúde e ginásio", amount: 0 }, { cat: "Subscrições", amount: 0, fixed: true }, { cat: "Lazer", amount: 0 }, { cat: "Imprevistos", amount: 0 }
  ],
  incomeCategories: ["Salário", "Extra", "Outro"], investAssets: ["Fundo de emergência", "ETF", "Outro"],
  projects: ["Pessoal", "Casa", "Finanças", "Saúde", "Trabalho"]
};
export const DEFAULT_ROUTINE = { periods: [{ id: "main", name: "Rotina", validFrom: "", validUntil: "", note: "", blocks: { weekday: [], saturday: [], sunday: [] } }] };
