import type { VaultLogin } from '../vault';

export type ImportFormat = 'bitwarden' | 'chrome' | 'firefox' | 'keepass';

export type ImportedLogin = VaultLogin;

export interface ParsedImport {
  format: ImportFormat;
  logins: ImportedLogin[];
}

export interface CheckedLogin {
  login: ImportedLogin;
  duplicate: boolean;
}
