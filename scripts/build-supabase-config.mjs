import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

const cwd = process.cwd();
for (const envFile of ['.env', '.env.local']) {
  const fullPath = path.join(cwd, envFile);
  if (fs.existsSync(fullPath)) {
    dotenv.config({ path: fullPath, override: false, quiet: true });
  }
}

const url = String(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
const anonKey = String(
  process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '',
).trim();

const targetPath = path.join(cwd, 'js', 'supabase-config.js');
const content = `// Generated from environment variables at build time (empty when unset).
export const SUPABASE_URL = ${JSON.stringify(url)};
export const SUPABASE_ANON_KEY = ${JSON.stringify(anonKey)};
`;

fs.writeFileSync(targetPath, content, 'utf8');
console.log(
  `Generated js/supabase-config.js (${url && anonKey ? 'Supabase configured' : 'Supabase unset'})`,
);
