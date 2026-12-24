// Preserve the Pages origin for story submissions and multiplayer WebSockets.
export function onRequest({ request, env }) {
  return env.MUSEUM.fetch(request)
}
