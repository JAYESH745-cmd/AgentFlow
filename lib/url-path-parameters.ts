const PATH_PARAMETER = /%7B([a-z_][a-z0-9_-]{0,99})%7D/gi;

// Placeholders are supported only as complete path segments, never in a host.
export function pathParameterNames(template: string): string[] {
  const url = new URL(template);
  const names: string[] = [];
  for (const segment of url.pathname.split('/')) {
    const match = /^%7B([a-z_][a-z0-9_-]{0,99})%7D$/i.exec(segment);
    if (match) names.push(match[1]);
    else if (/%7b|%7d/i.test(segment)) throw new Error('URL placeholders must be complete path segments.');
  }
  return [...new Set(names)];
}

export function resolvePathParameters(template: string, params: Record<string, string | number | boolean | null>): URL {
  const names = pathParameterNames(template);
  const url = new URL(template);
  url.pathname = url.pathname.replace(PATH_PARAMETER, (_match, name: string) => {
    if (!names.includes(name) || !Object.hasOwn(params, name) || params[name] === null) throw new Error(`Missing URL parameter: ${name}`);
    const value = String(params[name]);
    if (!value || value === '.' || value === '..') throw new Error(`Invalid URL parameter: ${name}`);
    return encodeURIComponent(value);
  });
  return url;
}
