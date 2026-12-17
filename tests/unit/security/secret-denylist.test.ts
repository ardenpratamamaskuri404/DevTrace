import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isHardSecretDenylistedPath } from "../../../src/shared/security/index.js";

void describe("Hard secret-file denylist", () => {
  void it("blocks all documented environment, key, certificate, and credential files", () => {
    const blocked = [
      ".env",
      ".env.local",
      "config/.env.production",
      "certs/server.pem",
      "certs/private.key",
      "keystore.p12",
      "cert.pfx",
      "truststore.jks",
      ".ssh/id_rsa",
      ".ssh/id_rsa.pub",
      "keys/id_ed25519_deploy",
      ".npmrc",
      ".pypirc",
      ".netrc",
      "credentials.json",
      "credentials-prod.json",
      "config/app-secrets.json"
    ];

    for (const candidate of blocked) {
      assert.equal(
        isHardSecretDenylistedPath(candidate),
        true,
        `Expected "${candidate}" to be blocked by hard secret denylist`
      );
    }
  });

  void it("allows normal source and manifest files", () => {
    const allowed = [
      "src/index.ts",
      "src/env-config.ts",
      "package.json",
      "tsconfig.json",
      "src/keyboard.ts"
    ];

    for (const candidate of allowed) {
      assert.equal(
        isHardSecretDenylistedPath(candidate),
        false,
        `Expected "${candidate}" to be allowed`
      );
    }
  });
});
