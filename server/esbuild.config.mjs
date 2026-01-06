import * as esbuild from 'esbuild';

await esbuild.build({
  entryPoints: ['app.mjs'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'app.cjs',
  target: 'node18',
  sourcemap: true,
  external: ['dotenv', 'express', 'openai', '@browserstack/ai-sdk'],
});

console.log('Server build complete!');
