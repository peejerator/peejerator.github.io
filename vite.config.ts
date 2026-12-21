import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// Kure Insights analytics (trackd). index.html and tools/index.html carry this tag in their source.
const TRACKER_SRC = 'https://peejerator-analytics.kure.io/js/tk-sjLDUkP57h7RCT3a.js';
const TRACKER_TAG = `<!-- Kure Insights analytics (trackd), added by vite.config.ts -->\n<script defer src="${TRACKER_SRC}"></script>\n`;

// The study tools (public/tools, the Study-Tools submodule) are copied into dist as-is, and that
// repository stays free of analytics so clones and self-hosted copies don't report here. This adds
// the tracker to the built copies only, so they are counted on this site.
function studyToolsAnalytics(): Plugin {
  let outDir = 'dist';
  return {
    name: 'study-tools-analytics',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      const walk = (dir: string): string[] =>
        readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
          e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : [],
        );
      let added = 0;
      for (const file of walk(join(outDir, 'tools'))) {
        const html = readFileSync(file, 'utf8');
        if (html.includes(TRACKER_SRC)) continue; // already loads it (tools/index.html): never load twice
        const at = html.search(/<\/body>|<\/html>/i);
        if (at === -1) this.error(`study-tools-analytics: no </body> or </html> in ${file}`);
        writeFileSync(file, html.slice(0, at) + TRACKER_TAG + html.slice(at));
        added++;
      }
      if (added === 0) this.error('study-tools-analytics: no study tool pages found to tag');
    },
  };
}

export default defineConfig({
  // User/org Pages site (peejerator.github.io) is served from the domain root,
  // so base stays '/'. For a *project* repo you'd set this to '/repo-name/'.
  base: '/',
  plugins: [studyToolsAnalytics()],
  build: {
    outDir: 'dist',
    target: 'es2020',
    sourcemap: false,
    // two pages: the portfolio, and /tools/ (the launcher for the study tools in public/tools)
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        tools: resolve(__dirname, 'tools/index.html'),
      },
    },
  },
});
