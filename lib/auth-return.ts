export function authReturn(value: unknown) {
  return typeof value === 'string' && /^\/(?:register|entries|prizes|mine(?:\/[\w-]+\/results)?|surveys\/[\w-]+(?:\?participate=1)?)$/.test(value) ? value : '/'
}
