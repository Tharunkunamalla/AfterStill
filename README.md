# Afterstill

[Visit Afterstill](https://afterstill.tharunkunamalla7-1d0.workers.dev) · [Tharun on GitHub](https://github.com/Tharunkunamalla) · [Buy me a coffee](https://buymeacoffee.com/tharun_0509)

A first-person digital museum of memories, confessions, photographs and unfinished dreams. Each collection occupies one or more connected rooms. Additional rooms appear as people publish new work.

## Visiting

- Walk with WASD. Hold Shift to walk faster. Arrow keys move forward, backward and turn.
- Click the floor to capture the mouse, then move it to look around. Escape releases the pointer. Dragging also turns the camera.
- Approach a photograph and click it to read and comment. With the pointer locked, aim the dot and click or press E.
- On touchscreens, use the joystick to walk, drag the view to turn and tap a nearby frame.
- Open the story index for direct reading. It is also the fallback when WebGL is unavailable.

The interface uses React 19 and Vite. React Three Fiber mounts the Three.js scene on entry. `src/layout.js` defines the floor plan and collision boundaries, `src/Architecture.jsx` builds the gallery and handles texture loading, and `src/Museum.jsx` controls movement and picking.

## Run locally

Use Node.js 22.21 or later and npm.

```sh
npm ci
npm run setup
npm run dev
```

Visit http://127.0.0.1:8791. For hot reloading, run `npm run ui` alongside the Worker. In another terminal, run `npm test` with Chrome installed. Playwright tests the production build on port 8791. It checks collisions, movement, pointer lock, frame selection, deferred photo requests, byte preservation and persistence after reload. It adds a photo and comment to local Wrangler storage.

## Cloudflare

The Worker serves the Vite build from `dist/`. D1 holds exhibit text, tiny photo previews and comments. KV stores one original per upload. JPEG, PNG and WebP files up to 8 MiB are supported. The browser creates a preview with a longest edge of 24 pixels. Distant frames use that preview. Moving to a frame or opening the story loads the original. Blurring saves transfer, while full-quality storage still costs the size of the original plus the preview.

Run `npx wrangler login` and `npm run deploy` to build and deploy the Worker. For a separate installation, create a D1 database and KV namespace in your account, replace their identifiers in `wrangler.jsonc` and run `npx wrangler d1 execute DB --remote --file=schema.sql` before deploying. Keep credentials outside the repository.

## Publishing and privacy

Posts are immediately public. Display names and social handles are optional and unverified. X and Instagram open profiles. Discord is shown as a username. Original files may contain location metadata. Remove sensitive information before uploading.

The Worker limits writes per client IP. There is no identity verification, moderation dashboard or automatic content review. For takedowns, remove the exhibit and associated comments in D1 and the matching photo key in KV. Cached copies may persist.

The six sample exhibits use fictional writing and generated images. The landing scene is generated artwork. Instrument Serif and DM Sans licenses are included in `public/`.
