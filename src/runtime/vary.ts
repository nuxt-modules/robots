/** The `Vary` header value with `User-Agent` added once. */
export function withUserAgentVary(vary: string | number | string[] | null | undefined): string {
  const names = [vary ?? []].flat().join(',').split(',').map(name => name.trim()).filter(Boolean)
  if (names.some(name => name === '*' || name.toLowerCase() === 'user-agent'))
    return names.join(', ')
  return [...names, 'User-Agent'].join(', ')
}
