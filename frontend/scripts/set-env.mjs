import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const target = resolve(__dirname, '../src/app/core/config/environment.ts');

const rawApiUrl = (process.env.API_URL || 'http://localhost:3000/api').trim().replace(/\/+$/, '');
const rawSupabaseUrl = (process.env.SUPABASE_URL || 'http://127.0.0.1:54321')
  .trim()
  .replace(/\/+$/, '');

const content = `export const environment = {
  apiUrl: '${rawApiUrl}',
  supabaseUrl: '${rawSupabaseUrl}',
};
`;

writeFileSync(target, content, 'utf8');
console.log(`[set-env] environment.ts generated (apiUrl=${rawApiUrl})`);
