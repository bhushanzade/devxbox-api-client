const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_VAR_NAME = /^[a-zA-Z_][a-zA-Z0-9_.-]{0,63}$/;

export function isSafeVariableName(name: string): boolean {
  return VALID_VAR_NAME.test(name) && !FORBIDDEN_KEYS.has(name);
}

/**
 * Replaces `{{variableName}}` placeholders with values from the merged variable map.
 * Unmatched or forbidden placeholders are preserved verbatim.
 */
export function interpolateString(
  input: string,
  variables: Record<string, string>
): string {
  if (!input.includes("{{")) {
    return input;
  }
  return input.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key: string) => {
    if (FORBIDDEN_KEYS.has(key)) {
      return match;
    }
    return Object.prototype.hasOwnProperty.call(variables, key)
      ? variables[key]
      : match;
  });
}

/**
 * Merges variable scopes from lowest to highest precedence:
 * global -> environment -> secrets, filtering out prototype-polluting keys.
 */
export function mergeVariableScopes(
  globalVars: Record<string, string>,
  envVars: Record<string, string>,
  secretVars: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const scope of [globalVars, envVars, secretVars]) {
    for (const [key, value] of Object.entries(scope)) {
      if (isSafeVariableName(key)) {
        result[key] = value;
      }
    }
  }
  return result;
}
