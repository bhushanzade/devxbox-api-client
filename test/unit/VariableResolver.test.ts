import { describe, expect, it } from "vitest";
import { interpolateString, mergeVariableScopes } from "../../src/services/VariableResolver.js";

describe("VariableResolver", () => {
  it("replaces {{variables}} with whitespace tolerance and preserves missing keys", () => {
    const vars = { baseUrl: "http://localhost:3000/api", userId: "42" };
    const result = interpolateString("{{ baseUrl }}/users/{{userId}}/{{missing}}", vars);
    expect(result).toBe("http://localhost:3000/api/users/42/{{missing}}");
  });

  it("merges global, environment, and secret scopes with secret precedence", () => {
    const merged = mergeVariableScopes(
      { baseUrl: "http://global", token: "g" },
      { baseUrl: "http://dev", token: "e" },
      { token: "s3cr3t" }
    );
    expect(merged).toEqual({
      baseUrl: "http://dev",
      token: "s3cr3t",
    });
  });
});
