import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = new URL('.', import.meta.url);
process.chdir(fileURLToPath(directory));
await mkdir('dist/server', { recursive: true });
await mkdir('dist/.openai', { recursive: true });
const assets = {};
for (const name of await readdir('public', { recursive: true, withFileTypes: true })) {
  if (name.isFile()) {
    const path = join(name.parentPath, name.name);
    assets[`/${path.slice(7).replaceAll('\\', '/')}`] = (await readFile(path)).toString('base64');
  }
}
const modules = await Promise.all(['demo', 'static', 'api', 'worker'].map(async (name) => {
  const source = await readFile(`app/${name}.mjs`, 'utf8');
  return source.replace(/^import .*\n|^export \{.*\};\n/gm, '').replace(/^export (?=(?:async )?(?:const|function) )/gm, '');
}));
await writeFile('dist/server/index.js', `const packedAssets = ${JSON.stringify(assets)};\n${modules.join('\n')}`);
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
await cp('drizzle', 'dist/.openai/drizzle', { recursive: true });
