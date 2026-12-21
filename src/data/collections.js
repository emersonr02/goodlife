// Every collection the app keeps, in one place: DataContext listens to them and the backup
// copies them. [state key, Firestore collection]. A new collection goes here and nowhere else.
export const COLLECTION_KEYS = [
  ["tx", "transactions"], ["weights", "weights"], ["sleep", "sleep"], ["workouts", "workouts"], ["media", "media"],
  ["wishlist", "wishlist"], ["reviews", "reviews"], ["tasks", "tasks"], ["debts", "debts"], ["foodLog", "foodLog"],
  ["foods", "foods"], ["goals", "goals"], ["water", "water"], ["events", "events"], ["closures", "closures"],
  ["steps", "steps"], ["subjects", "subjects"], ["studyItems", "studyItems"], ["cards", "cards"], ["langSessions", "langSessions"],
  ["recipes", "recipes"], ["savedMeals", "savedMeals"], ["leftovers", "leftovers"], ["deadlines", "deadlines"], ["funds", "funds"],
  ["habits", "habits"], ["habitLogs", "habitLogs"], ["people", "people"], ["projects", "projects"], ["journal", "journal"],
  ["screen", "screen"], ["games", "games"]
];
export const COLLECTIONS = COLLECTION_KEYS.map(([, c]) => c);
