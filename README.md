# Afterstill

[Visit Afterstill](https://afterstill.tharunkunamalla7-1d0.workers.dev) · [Tharun on GitHub](https://github.com/Tharunkunamalla) · [Buy me a coffee](https://buymeacoffee.com/tharun_0509)

A digital exhibition of memories, confessions, photographs and unfinished dreams. Use the mouse wheel, arrow keys, swipe gestures or on-screen controls to travel between frames. Select the central frame to read or comment.

## Run locally

Use Node.js 22.21 or later and npm.

```sh
npm ci
npm run setup
npm run dev
```

Visit http://127.0.0.1:8787. In another terminal, run `npm test` with Chrome installed. The Playwright test adds a photo and comment to local Wrangler storage. It checks deferred photo requests, byte preservation and persistence after reload.

## Cloudflare

The Worker serves the static frontend from `public/`. D1 holds exhibit text, tiny photo previews and comments. KV stores one original per upload. JPEG, PNG and WebP files up to 8 MiB are supported. The browser creates a preview with a longest edge of 24 pixels. Distant frames use that preview. Moving to a frame or opening the story loads the original. Blurring saves transfer, while full-quality storage still costs the size of the original plus the preview.

Run `npx wrangler login` and `npm run deploy` to apply the idempotent schema and deploy the Worker. For a separate installation, create a D1 database and KV namespace in your account and replace their identifiers in `wrangler.jsonc` first. Keep credentials outside the repository.

## Publishing and privacy

Posts are immediately public. Display names and social handles are optional and unverified. X and Instagram open profiles. Discord is shown as a username. Original files may contain location metadata. Remove sensitive information before uploading.

The Worker limits writes per client IP. There is no identity verification, moderation dashboard or automatic content review. For takedowns, remove the exhibit and associated comments in D1 and the matching photo key in KV. Cached copies may persist.

The six sample exhibits use fictional writing and generated images. The landing scene is generated artwork. Instrument Serif and DM Sans licenses are included in `public/`.
