import { defineConfig } from 'vite';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const output = new URL('../Back-End/Negosyo.API/wwwroot/', import.meta.url);
async function publicFiles(path, prefix = '') {
  const files = await readdir(path, { withFileTypes: true });
  const result = [];
  for (const file of files) {
    if (file.isDirectory())
      result.push(...(await publicFiles(new URL(file.name + '/', path), prefix + file.name + '/')));
    else if (file.name !== 'service-worker.js') result.push('/' + prefix + file.name);
  }
  return result;
}
export default defineConfig({
  plugins: [
    {
      name: 'offline-shell',
      async closeBundle() {
        const files = (await publicFiles(output)).sort();
        const template = await readFile(
          new URL('public/service-worker.js', import.meta.url),
          'utf8',
        );
        const hash = createHash('sha256').update(template);
        for (const file of files)
          hash.update(file).update(await readFile(new URL(file.slice(1), output)));
        const version = hash.digest('hex').slice(0, 16);
        await writeFile(
          new URL('service-worker.js', output),
          template
            .replace('__SHELL_VERSION__', 'negosyo-shell-' + version)
            .replace('__PRECACHE__', JSON.stringify(files)),
          'utf8',
        );
      },
    },
  ],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:5087' } },
  build: { outDir: '../Back-End/Negosyo.API/wwwroot', emptyOutDir: true },
});
