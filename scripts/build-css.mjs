import fs from 'node:fs';
import path from 'node:path';
import { compile, optimize } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

async function buildCss() {
  const rootDir = process.cwd();
  const inputCssPath = path.resolve(rootDir, 'src/index.css');
  const outDir = path.resolve(rootDir, 'css');
  const outCssPath = path.resolve(outDir, 'styles.css');

  if (!fs.existsSync(inputCssPath)) {
    throw new Error(`Missing source CSS file: ${inputCssPath}`);
  }

  const inputCss = fs.readFileSync(inputCssPath, 'utf8');
  const scanner = new Scanner({
    sources: [
      { base: rootDir, pattern: '*.html', negated: false },
      { base: rootDir, pattern: 'js/*.js', negated: false },
    ],
  });

  const candidates = scanner.scan();
  const compiler = await compile(inputCss, {
    base: rootDir,
    from: inputCssPath,
    onDependency: () => {},
  });

  const builtCss = compiler.build(candidates);
  const optimized = optimize(builtCss, {
    file: outCssPath,
    minify: true,
  });

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outCssPath, optimized.code, 'utf8');
  console.log(
    `[build-css] Scanned ${candidates.length} candidates -> ${path.relative(rootDir, outCssPath)} (${optimized.code.length} bytes)`,
  );
}

buildCss().catch((err) => {
  console.error('[build-css] Failed:', err);
  process.exit(1);
});
