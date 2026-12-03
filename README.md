

# LiveStyleSync

Edit styles in the browser. Changes go straight to your source files.

Click any element → tweak in the panel → Vite HMR updates the browser instantly.
No copy-pasting between DevTools and your editor.

---

## Install 

**Vite / Vue / Nuxt / SvelteKit / Astro / Solid:**
```bash
npm install livestylesync-overlay livestylesync-vite-plugin
```

**Next.js:**
```bash
npm install livestylesync-overlay livestylesync-nextjs
```

---

## Setup

### React / Vite

```ts
// vite.config.ts
import { liveStyleSync } from "livestylesync-vite-plugin";

export default defineConfig({
  plugins: [liveStyleSync()],
});
```

```tsx
// src/main.tsx
import { mount } from "livestylesync-overlay";

if (import.meta.env.DEV) {
  mount();
}
```

---

### Next.js 14+

```ts
// next.config.ts
import { withLiveStyleSync } from "livestylesync-nextjs";

export default withLiveStyleSync({
  // ...your existing Next.js config
});
```

```tsx
// app/layout.tsx  (or pages/_app.tsx)
import { Overlay } from "livestylesync-overlay";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>
        {children}
        {process.env.NODE_ENV === "development" && <Overlay />}
      </body>
    </html>
  );
}
```

> Works with both App Router and Pages Router. Turbopack (`--turbo`) is not yet supported.

---

### Vue 3 / Vite

```ts
// vite.config.ts
import { liveStyleSync } from "livestylesync-vite-plugin";

export default defineConfig({
  plugins: [vue(), liveStyleSync()],
});
```

```ts
// src/main.ts
import { mount } from "livestylesync-overlay";

if (import.meta.env.DEV) {
  mount();
}
```

Works with both `<style scoped>` and plain CSS/SCSS imports.

---

### Nuxt 3

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  vite: {
    plugins: [liveStyleSync()],
  },
});
```

```ts
// plugins/livestylesync.client.ts
export default defineNuxtPlugin(() => {
  if (import.meta.dev) {
    import("livestylesync-overlay").then(({ mount }) => mount());
  }
});
```

---

### SvelteKit

```ts
// vite.config.ts
import { liveStyleSync } from "livestylesync-vite-plugin";
import { sveltekit } from "@sveltejs/kit/vite";

export default defineConfig({
  plugins: [sveltekit(), liveStyleSync()],
});
```

```html
<!-- src/app.html -->
<script type="module">
if (import.meta.env.DEV) {
  const { mount } = await import("livestylesync-overlay");
  mount();
}
</script>
```

---

### Astro

```ts
// astro.config.mjs
import { liveStyleSync } from "livestylesync-vite-plugin";

export default defineConfig({
  vite: {
    plugins: [liveStyleSync()],
  },
});
```

```ts
// src/layouts/Layout.astro (client:only)
<script>
if (import.meta.env.DEV) {
  const { mount } = await import("livestylesync-overlay");
  mount();
}
</script>
```

---

### Solid.js / Vite

```ts
// vite.config.ts
import { liveStyleSync } from "livestylesync-vite-plugin";
import solid from "vite-plugin-solid";

export default defineConfig({
  plugins: [solid(), liveStyleSync()],
});
```

```tsx
// src/index.tsx
import { mount } from "livestylesync-overlay";

if (import.meta.env.DEV) {
  mount();
}
```

---

## Options

```ts
liveStyleSync({ port: 3100 })      // Vite plugin — default port
withLiveStyleSync({}, { port: 3100 }) // Next.js plugin — default port
mount({ port: 3100 })              // Overlay — must match
```

> Both sides must use the same port. Change only if 3100 is taken.

---

## Features

| Feature | Description |
|---|---|
| **Element picker** | Click any element to inspect it |
| **Element search** | Find elements by `.class`, `#id`, or CSS selector with live highlight |
| **DOM breadcrumbs** | Navigate parent/child elements |
| **Pseudo-state tabs** | Edit `:hover`, `:focus`, `:active` styles |
| **Responsive tabs** | Edit `@media` breakpoint styles |
| **Container query tabs** | Edit `@container` rules |
| **CSS custom properties** | Browse and edit `:root` variables |
| **SCSS $variables** | Scan and edit `$var` declarations across all SCSS files |
| **Create new rules** | Add CSS to unstyled elements from scratch |
| **Session history** | Git-style diff of all changes, undo by batch |
| **Restore batches** | Click any past batch to restore it |
| **Export diff** | Copy the full session diff to clipboard |
| **Draggable & resizable** | Position the panel anywhere on screen |
| **Keyboard shortcuts** | `Alt+S` toggle panel, `↑↓` nudge numbers (±1 / Shift ±10 / Alt ±0.1) |
| **Color picker** | Native color picker for color/background/border properties |
| **Tailwind detection** | Warns when the element uses Tailwind utilities |
| **Instant preview** | Changes apply visually before saving |
| **Write to source** | Patches the exact rule in your file, HMR picks it up |

---

## CSS format support

| Format | Read | Patch |
|---|---|---|
| Plain `.css` | ✅ | ✅ |
| `.scss` | ✅ | ✅ |
| CSS Modules `.module.css` | ✅ | ✅ |
| Vue `<style scoped>` | ✅ | ✅ |
| Tailwind utilities | ⚠️ detected, warns | — |
| Inline styles | ❌ | — |

---

## How it works

```
Click element
  → overlay reads CSSOM (all matching rules, media queries, container queries)
  → you edit a value → instant visual preview
  → Apply → WebSocket → Vite plugin finds the rule in source → patches file
  → Vite HMR reloads the style → overlay re-reads CSSOM
```

---

## Try the demo

```bash
git clone https://github.com/Artyx71/livestylesync
cd livestylesync
pnpm install
pnpm -r build
pnpm --filter demo dev
```

Open `http://localhost:5173` for the manual style editor. Use **Alt+S** or the purple dot to open it.

### Compare with a PNG and capture a regression check

1. In Chromium, open `http://localhost:5173/compare`. Set the actual viewport width to **390 CSS px** in DevTools. In LiveStyleSync, choose **Сравнить с макетом** and load [compare-reference.png](apps/demo/public/compare-reference.png). The PNG stays in the browser and is drawn at 1×.
2. Use **Выбрать действие (клик)** to pick **Открыть панель**, then click the app button normally to open the panel. Pick the outside of the panel as the reference anchor, and the two cards as the first and second measurement elements. Adjust the opacity or offsets to see the mismatch.
3. Click **Измерить**, enter **16**, then click **Изменить**. Set the actual viewport to **1280 CSS px** without reloading. Measure again and click **Сохранить**, which freezes the measured **24 px** as the control. Checking layout in this mode clears temporary changes from the manual editor.
4. Read the generated task before copying it. Click **Скачать тест Playwright** to download `live-style-sync.spec.ts`. Put it in the existing Playwright project's `testDir`, point `use.baseURL` at the app, and run `npx playwright test live-style-sync.spec.ts` in Chromium. The spec uses only `@playwright/test`, and does not need the PNG, the overlay, or LiveStyleSync packages.

The demo serves the same `/compare` route for all variants. Start a fresh Vite process with `VITE_LSS_DEMO_VARIANT=bug` (the default), `fixed`, or `almost`. Set `VITE_LSS_DEMO_OVERLAY=0` to run the app without the overlay or its WebSocket server. The downloaded file is identical for all variants. With the demo's Playwright configuration, `LSS_BASE_URL` selects an already running app.

```bash
VITE_LSS_DEMO_VARIANT=fixed VITE_LSS_DEMO_OVERLAY=0 pnpm --filter demo dev --port 5182 --strictPort
```

To reproduce the CI check locally, install Chromium with `pnpm --filter demo exec playwright install chromium` and run these commands from the repository root after building the dependencies:

```bash
LSS_CAPTURE_DIR="$PWD/apps/demo/test-results/compare-capture" pnpm --filter demo test:e2e compare.spec.ts
pnpm --filter demo test:e2e:matrix
```

The second command runs the same browser download against all three variants with the overlay disabled. Only the expected assertion failures count: the mobile target must fail on `bug`, both checks must pass on `fixed`, and the desktop control must fail on `almost`. Screenshots, the exported spec and per-variant reports are saved under `apps/demo/test-results/` and uploaded by GitHub Actions.

---

## Roadmap

- [x] Element picker + highlight
- [x] CSS / SCSS / CSS Modules / Vue scoped styles
- [x] Pseudo-state editing (:hover, :focus…)
- [x] @media responsive editing
- [x] @container query editing
- [x] DOM breadcrumb navigation
- [x] No React peer dependency (Preact bundled)
- [x] Tailwind utility detection
- [x] Rollback / undo + session history
- [x] CSS custom properties editor
- [x] SCSS $variable editor
- [x] Create rules for unstyled elements
- [x] Element search by class / id / selector with highlight
- [x] Keyboard shortcuts (Alt+S, arrow key nudge)
- [x] Native color picker for color properties
- [x] Next.js / webpack support
- [ ] Storybook integration

---

## Contributing

Contributions are welcome. Here's how to get started:

### Setup

```bash
git clone https://github.com/Artyx71/livestylesync
cd livestylesync
pnpm install
```

### Project structure

```
packages/
  overlay/        # Browser panel (Preact + TypeScript, bundled with tsup)
  server-core/    # Framework-agnostic WebSocket server + CSS/SCSS patchers
  vite-plugin/    # Vite plugin — thin wrapper around server-core
  nextjs-plugin/  # Next.js webpack plugin — thin wrapper around server-core
  livestylesync/  # Meta-package re-exporting overlay + vite-plugin
apps/
  demo/           # Vite + React demo app for manual testing
```

### Dev workflow

```bash
# Run the demo (watches overlay + plugin via pnpm workspaces)
cd apps/demo && pnpm dev

# After changing overlay or plugin source, rebuild:
pnpm --filter livestylesync-overlay build
pnpm --filter livestylesync-server-core build
pnpm --filter livestylesync-vite-plugin build
# Then restart the demo dev server
```

### Run tests

```bash
pnpm --filter livestylesync-server-core test
```

### Opening issues

Please use the GitHub issue tracker. When reporting a bug, include:

- **What you did** — steps to reproduce
- **What you expected** — what should have happened
- **What happened** — actual behavior, error messages, screenshots
- **Environment** — framework, CSS format (plain CSS / SCSS / Modules / Vue), browser

Feature requests are welcome too — describe the use case, not just the solution.

### Pull requests

- One PR per fix or feature
- Keep changes focused — avoid unrelated cleanup in the same PR
- Add a test if you're changing patcher logic (`packages/server-core/src/patchers/`)
- Run `pnpm tsc --noEmit` in the changed package before submitting

---

## License

MIT
