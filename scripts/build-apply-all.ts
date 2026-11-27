/**
 * Régénère supabase/apply_all.sql : toutes les migrations triées par nom,
 * puis le seed, en un seul fichier à coller dans le SQL Editor Supabase.
 *
 *   npx tsx scripts/build-apply-all.ts
 *
 * Vérifié par tests/db/apply-all.test.ts (s'applique d'un bloc sur une base vierge).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const migrationsDir = path.join(root, "supabase", "migrations");
const migrations = readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();
const total = migrations.length + 1;
const rule = "-- ============================================================================";
const today = new Date().toISOString().slice(0, 10);

const parts = [
  rule,
  `-- Oren - apply_all.sql (genere le ${today}, ne pas editer a la main)`,
  "-- Contenu, dans l'ordre : migrations triees par nom, puis le seed.",
  "-- Usage : Supabase Dashboard > SQL Editor > coller tout ce fichier > Run.",
  "-- Projet vide : tout executer. Projet deja initialise : n'executer que les",
  "-- migrations plus recentes que la derniere deja appliquee.",
  "-- Apres execution, verifier avec : npm run check:remote",
  "-- Regenerer : npx tsx scripts/build-apply-all.ts",
  rule,
  "",
];

migrations.forEach((name, i) => {
  parts.push(rule, `-- ${i + 1}/${total} - Migration (supabase/migrations/${name})`, rule);
  parts.push(readFileSync(path.join(migrationsDir, name), "utf8").replace(/\r\n/g, "\n").trimEnd(), "");
});
parts.push(rule, `-- ${total}/${total} - Seed de demonstration (supabase/seed.sql)`, rule);
parts.push(readFileSync(path.join(root, "supabase", "seed.sql"), "utf8").replace(/\r\n/g, "\n").trimEnd(), "");

writeFileSync(path.join(root, "supabase", "apply_all.sql"), parts.join("\n"));
console.log(`apply_all.sql : ${migrations.length} migrations + seed`);
