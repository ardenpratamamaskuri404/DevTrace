import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { InterruptedError, ValidationError } from "../../src/domain/index.js";
import {
  getDiffNameStatusZ,
  getStatusPorcelainZ,
  readFileAtGitRef,
  validateSafeGitRef
} from "../../src/infrastructure/git/index.js";

const execFileAsync = promisify(execFile);

async function gitSetup(cwd: string, args: readonly string[]): Promise<void> {
  await execFileAsync("git", [...args], { cwd, shell: false });
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

void describe("Git adapter adversarial security tests", () => {
  void it("blocks Git option injection via leading dashes and unsafe metacharacters", () => {
    const hostileRefs = [
      "--upload-pack=evil",
      "-c",
      "main..evil",
      "HEAD;whoami",
      "main\x00extra",
      "HEAD@{0}"
    ];
    for (const ref of hostileRefs) {
      assert.throws(() => validateSafeGitRef(ref), ValidationError);
    }
  });

  void it("neutralizes malicious .git/config diff.external, fsmonitor, and textconv hooks", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-git-evil-"));
    const markerFile = path.join(repoDir, "PWNED_MARKER.txt");
    try {
      await gitSetup(repoDir, ["init", "-b", "main"]);
      await gitSetup(repoDir, ["config", "user.name", "Tester"]);
      await gitSetup(repoDir, ["config", "user.email", "test@devtrace.local"]);

      await writeFile(path.join(repoDir, "app.ts"), "export const v = 1;\n", "utf8");
      await writeFile(path.join(repoDir, ".gitattributes"), "*.ts diff=evilconv\n", "utf8");
      await gitSetup(repoDir, ["add", "--", "app.ts", ".gitattributes"]);
      await gitSetup(repoDir, ["commit", "-m", "init"]);

      // Inject hostile commands into local repo .git/config
      const evilCmd = `node -e "require('fs').writeFileSync(${JSON.stringify(markerFile)}, 'pwned')"`;
      await gitSetup(repoDir, ["config", "diff.external", evilCmd]);
      await gitSetup(repoDir, ["config", "diff.evilconv.textconv", evilCmd]);
      await gitSetup(repoDir, ["config", "core.fsmonitor", evilCmd]);

      await writeFile(path.join(repoDir, "app.ts"), "export const v = 2;\n", "utf8");

      await getStatusPorcelainZ({ cwd: repoDir });
      await getDiffNameStatusZ({ cwd: repoDir, baseRef: "HEAD" });

      assert.equal(
        await fileExists(markerFile),
        false,
        "Untrusted .git/config command MUST NOT execute during DevTrace Git queries"
      );
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });

  void it("refuses reading hard-denylisted secret files via git show", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-git-sec-"));
    try {
      await gitSetup(repoDir, ["init", "-b", "main"]);
      await gitSetup(repoDir, ["config", "user.name", "Tester"]);
      await gitSetup(repoDir, ["config", "user.email", "test@devtrace.local"]);
      await writeFile(path.join(repoDir, ".env"), "SECRET=TOP_SECRET\n", "utf8");
      await gitSetup(repoDir, ["add", "-f", "--", ".env"]);
      await gitSetup(repoDir, ["commit", "-m", "accidental env"]);

      const content = await readFileAtGitRef({ cwd: repoDir }, "HEAD", ".env");
      assert.equal(content, null);
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });

  void it("rejects immediately with InterruptedError when AbortSignal is aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      () => getStatusPorcelainZ({ cwd: process.cwd(), signal: controller.signal }),
      InterruptedError
    );
  });
});
