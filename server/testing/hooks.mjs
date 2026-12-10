const MAP = { express: './miniExpress.js', cors: './cors.js' };
export async function resolve(specifier, context, nextResolve) {
  if (MAP[specifier]) return { url: new URL(MAP[specifier], import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
