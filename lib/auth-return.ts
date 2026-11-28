export function authReturn(value: unknown) {
  return typeof value === 'string' && /^\/(?:register|mine|surveys\/[\w-]+(?:\?participate=1)?)$/.test(value) ? value : '/'
}
