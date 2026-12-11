import * as vscode from "vscode";
import { isSafeVariableName } from "./VariableResolver.js";

const SECRET_KEYS_INDEX = "apiClient.secretKeys";
const SECRET_PREFIX = "apiClient.secret.";

/**
 * Wraps vscode.SecretStorage so sensitive tokens (e.g., {{apiToken}})
 * are stored in the OS keychain and never committed to .api-client/*.json.
 */
export class SecretService {
  private readonly secrets: vscode.SecretStorage;
  private readonly globalState: vscode.Memento;

  constructor(secrets: vscode.SecretStorage, globalState: vscode.Memento) {
    this.secrets = secrets;
    this.globalState = globalState;
  }

  listSecretNames(): string[] {
    return this.globalState
      .get<string[]>(SECRET_KEYS_INDEX, [])
      .filter((name) => isSafeVariableName(name));
  }

  async setSecret(name: string, value: string): Promise<void> {
    const cleanName = name.trim();
    if (!isSafeVariableName(cleanName)) {
      throw new Error(
        "Invalid secret name. Use letters, digits, underscores, dots, or hyphens starting with a letter or '_'."
      );
    }
    await this.secrets.store(`${SECRET_PREFIX}${cleanName}`, value);
    const keys = new Set(this.listSecretNames());
    keys.add(cleanName);
    await this.globalState.update(SECRET_KEYS_INDEX, Array.from(keys).sort());
  }

  async deleteSecret(name: string): Promise<void> {
    if (!isSafeVariableName(name)) {
      return;
    }
    await this.secrets.delete(`${SECRET_PREFIX}${name}`);
    const keys = this.listSecretNames().filter((k) => k !== name);
    await this.globalState.update(SECRET_KEYS_INDEX, keys);
  }

  async getAllSecretsMap(): Promise<Record<string, string>> {
    const keys = this.listSecretNames();
    const map: Record<string, string> = Object.create(null) as Record<string, string>;
    await Promise.all(
      keys.map(async (key) => {
        const val = await this.secrets.get(`${SECRET_PREFIX}${key}`);
        if (val !== undefined) {
          map[key] = val;
        }
      })
    );
    return map;
  }
}
