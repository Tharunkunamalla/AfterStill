# Afterstill

[Visit Afterstill](https://afterstill.pages.dev/) · [Tharun on GitHub](https://github.com/Tharunkunamalla) · [Buy me a coffee](https://buymeacoffee.com/tharun_0509)

The public site uses a Cloudflare Pages Function in `pages/` to forward requests to the production Worker through the MUSEUM service binding. Direct requests to the Worker address permanently redirect to Pages. Keep that route enabled so existing bookmarks work. Only when changing the Pages routing itself, run `npx wrangler pages deploy --branch main` from `pages/`.

A multiplayer 3D museum of memories, confessions, photographs and unfinished dreams. A central promenade opens onto exhibition walls on both sides. Each wall holds three stories. New work expands the atrium.

## Visiting

- Choose First person or Third person in the upper right, including while seated. The browser remembers your choice. New visitors start in third person. Scroll up to zoom into first person and down to pull back, or press V to toggle. On touchscreens, pinch to zoom. The camera pulls in near walls and restores your selected distance when clear.
- Walk with WASD. Hold Shift to walk faster. Arrow keys move forward, backward and turn.
- Click the floor to capture the mouse, then move it to look around. Escape releases the pointer. Dragging also turns the camera.
- Approach a photograph and click it to read and comment. With the pointer locked, aim the dot and click or press E.
- Walk up to a bench and press F or tap Sit & talk. Select Join & listen to join muted, enable the mic to speak, then stand up to leave.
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

## Multiplayer

Entering the hall opens a same-origin WebSocket to an Atrium Durable Object. The shared hall supports up to 40 simultaneous visitors. A guest badge opens the live roster and avatar editor. Names are self-chosen, unverified and independent of story authorship. Profile settings stay in the browser. Position updates are sent while moving or turning at about 10 Hz. Remote avatars interpolate between updates. The server allocates six distinct positions per bench and releases each seat on departure. Speaking indicators use locally measured microphone activity. The presence service receives only status changes for voice.

## Bench conversations

Each of the four benches has a separate Cloudflare Durable Object for WebSocket signaling. Up to six visitors can join a bench. Voice uses WebRTC peer connections with Cloudflare STUN. There is no TURN relay, so some restrictive networks may prevent a connection. Direct connections can expose peer IP addresses. This is a public space with no vetted membership. Audio is not recorded by the app. Leaving, hiding the tab or standing up releases the microphone. A local test uses simulated audio devices and two browser contexts.

## Cloudflare

The Worker serves the Vite build from `dist/`. The first deployment creates the Bench Durable Object binding through the migration in wrangler.jsonc. D1 holds exhibit text, tiny photo previews and comments. KV stores one original per upload. JPEG, PNG and WebP files up to 8 MiB each are supported, with up to six photos and a 24 MiB total per story. The existing D1 preview column accepts both legacy thumbnails and a JSON array of photo keys and thumbnails. The browser creates a preview with a longest edge of 24 pixels. Distant frames use that preview. Moving to a frame or opening the story loads the original. Blurring saves transfer, while full-quality storage still costs the size of the original plus the preview.

Run `npx wrangler login` and `npm run deploy` to build and deploy the Worker. For a separate installation, create a D1 database and KV namespace in your account, replace their identifiers in `wrangler.jsonc` and run `npx wrangler d1 execute DB --remote --file=schema.sql` before deploying. Keep credentials outside the repository.

## Publishing and privacy

Posts are immediately public. Display names and social handles are optional and unverified. X and Instagram accept handles and profile links. Discord needs a numeric ID or profile URL. Older username-only Discord entries remain plain text. Original files may contain location metadata. Remove sensitive information before uploading.

The Worker limits writes per client IP. There is no identity verification, moderation dashboard or automatic content review. For takedowns, remove the exhibit and associated comments in D1 and all matching photo keys in KV. Cached copies may persist.

The twelve sample exhibits pair fictional writing with animated color studies drawn by `src/ColorStudy.jsx`. The entrance landscape is drawn in Canvas 2D by `src/Threshold.jsx`. The entrance and sharing buttons use [Liquid Glass UI](https://liquidglass.onemorethink.dev/docs) by Bilal Abdullah Gürşen under the [MIT license](src/liquid-glass/LICENSE). Instrument Serif and DM Sans licenses are included in `public/`.
