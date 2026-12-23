// Keep a normal Vite dev loop and ship a single file that works on file://.
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const folder = 'dist'
let html = await readFile(path.join(folder, 'index.html'), 'utf8')
const credits = ['three', '@fontsource-variable/manrope', '@fontsource-variable/roboto-condensed']
const notices = await Promise.all(
  credits.map(
    async (library) =>
      library + '\n' + (await readFile(path.join('node_modules', library, 'LICENSE'), 'utf8'))
  )
)
notices.push(
  'Mesh, rig, weights, morph targets: MakeHuman community (MPFB), CC0 1.0.\nhttps://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md'
)
html = html.replace(
  '</body>',
  () => '<script type="text/plain" id="third-party-notices">' + notices.join('\n\n') + '</script>\n</body>'
)
await writeFile(path.join(folder, 'index.html'), html)
for (const match of html.matchAll(
  /<(?:script|link) [^>]*(?:src|href)="\.\/(assets\/[^"]+)"[^>]*>(?:<\/script>)?/g
)) {
  const data = await readFile(path.join(folder, match[1]), 'utf8')
  const tag = match[1].endsWith('.css')
    ? '<style>' + data + '</style>'
    : '<script type="module">' + data.replaceAll('</script>', '<\\/script>') + '</script>'
  html = html.replace(match[0], () => tag)
}
if (html.includes('"./assets/')) throw Error('Unbundled asset')
await writeFile(path.join(folder, 'Surf Rush.html'), html)
console.log('Offline HTML', (Buffer.byteLength(html) / (1024 * 1024)).toFixed(2), 'MiB')
