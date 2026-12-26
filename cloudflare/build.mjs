import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { publicConfig } from './worker.mjs';

mkdirSync('dist/property', { recursive: true });
for (const file of ['index.html','privacy.html','terms.html','styles.css','legal.css','script.js','favicon.svg']) {
  copyFileSync(file, 'dist/' + file);
}
for (const photo of readdirSync('property').filter(name => /^\d+\.jpg$/.test(name))) {
  copyFileSync('property/' + photo, 'dist/property/' + photo);
}
// Build variables are separate from Workers runtime bindings.
const script = publicConfig(process.env);
if (script) {
  writeFileSync('dist/supabase-config.js', script);
} else {
  rmSync('dist/supabase-config.js', { force: true });
  console.log('Using Worker runtime bindings for Supabase configuration.');
}
