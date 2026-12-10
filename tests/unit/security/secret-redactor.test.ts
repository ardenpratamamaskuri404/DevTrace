import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { containsSecretPattern, redactSecrets } from "../../../src/shared/security/index.js";

void describe("Secret redactor", () => {
  void it("redacts URLs with embedded user:pass credentials", () => {
    const input = "remote: https://deploy:supersecret99@github.com/org/repo.git";
    const output = redactSecrets(input);
    assert.equal(output, "remote: https://[REDACTED]@github.com/org/repo.git");
  });

  void it("redacts Bearer headers and JWTs", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.signature_value_here";
    const output = redactSecrets(`Authorization: Bearer my_secret_token_123456\njwt=${jwt}`);
    assert.equal(output.includes("my_secret_token_123456"), false);
    assert.equal(output.includes("signature_value_here"), false);
    assert.match(output, /Bearer \[REDACTED\]/);
  });

  void it("redacts provider tokens and private key blocks", () => {
    const ghToken = "ghp_1234567890abcdef1234567890abcdef";
    const awsKey = "AKIA1234567890ABCDEF";
    const pem = "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n-----END RSA PRIVATE KEY-----";
    const output = redactSecrets(`${ghToken}\n${awsKey}\n${pem}`);
    assert.equal(output.includes(ghToken), false);
    assert.equal(output.includes(awsKey), false);
    assert.equal(output.includes("MIIEowIBAAKCAQEA"), false);
    assert.match(output, /\[REDACTED PRIVATE KEY\]/);
  });

  void it("redacts key-value secret assignments while leaving normal code untouched", () => {
    const sample = 'api_key="very_secret_value_123"\nconst count = 42;';
    const output = redactSecrets(sample);
    assert.equal(output, 'api_key="[REDACTED]"\nconst count = 42;');
    assert.equal(containsSecretPattern("const count = 42;"), false);
    assert.equal(containsSecretPattern(sample), true);
  });
});
