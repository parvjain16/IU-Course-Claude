/**
 * Bundle the built UI into a single self-contained HTML fragment.
 *
 * The planner engine and the IU dataset both ship inside the client bundle, so
 * the page is fully functional with no server: planning, What If?, drag-to-pin,
 * exports and every appearance control work offline. Only AI narration needs
 * the API, and that path already falls back to the deterministic narrator.
 *
 * The output has no <!doctype>, <html>, <head> or <body> wrapper — it is the
 * page content, ready for an embedding host to wrap.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const dist = resolve('dist/web');
const assets = resolve(dist, 'assets');
const files = readdirSync(assets);

const js = files.find((f) => f.endsWith('.js'));
const css = files.find((f) => f.endsWith('.css'));
if (!js || !css) throw new Error('Run `npx vite build` first — no bundle found in dist/web/assets.');

// A literal </script> anywhere in the bundle would close the tag early. It can
// only ever occur inside a string or regex, where the escaped form is equivalent.
const script = readFileSync(resolve(assets, js), 'utf8').replaceAll('</script', '<\\/script');
const styles = readFileSync(resolve(assets, css), 'utf8');

const out = resolve(process.argv[2] ?? 'dist/standalone/coursefinder.html');
mkdirSync(dirname(out), { recursive: true });

writeFileSync(
  out,
  `<title>CourseFinder</title>
<meta name="description" content="Course and graduation planner for Indiana University Bloomington." />
<style>
${styles}
</style>
<div id="root"></div>
<script type="module">
${script}
</script>
`,
);

const kb = (n) => `${Math.round(n / 1024)} KB`;
console.log(`Wrote ${out}`);
console.log(`  styles ${kb(styles.length)} · script ${kb(script.length)}`);
