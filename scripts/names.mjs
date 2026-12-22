/* Lists the class names and coach names in data/sessions.csv with how often each appears.
   Use it to suggest "classes", "notTraining" and "coachNames" for settings.json. Run: node scripts/names.mjs */
import { namesSummary, printNames } from './lib.mjs';
printNames(namesSummary());
