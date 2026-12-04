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

let url = String(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
let anonKey = String(
  process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '',
).trim();

const targetPath = path.join(cwd, 'js', 'supabase-config.js');
if ((!url || !anonKey) && fs.existsSync(targetPath)) {
  const existing = fs.readFileSync(targetPath, 'utf8');
  const urlMatch = existing.match(/export\s+const\s+SUPABASE_URL\s*=\s*["']([^"']*)["']/);
  const keyMatch = existing.match(/export\s+const\s+SUPABASE_ANON_KEY\s*=\s*["']([^"']*)["']/);
  if (!url && urlMatch?.[1]) url = urlMatch[1].trim();
  if (!anonKey && keyMatch?.[1]) anonKey = keyMatch[1].trim();
}

const content = `// Supabase public client configuration (overridable via env vars at build time).
export const SUPABASE_URL = ${JSON.stringify(url)};
export const SUPABASE_ANON_KEY = ${JSON.stringify(anonKey)};
`;

fs.writeFileSync(targetPath, content, 'utf8');
console.log(
  `Generated js/supabase-config.js (${url && anonKey ? 'Supabase configured' : 'Supabase unset'})`,
);
