# DevTrace Examples

This directory contains a realistic TypeScript sample package (`sample-ts-app/`) demonstrating how **DevTrace** discovers project metadata, traces static JS/TS module relationships, evaluates core rules, and produces deterministic Markdown and JSON review reports.

## Try it locally

From the repository root (after `npm install && npm run build`):

```bash
# 1. Inspect the example project (terminal output)
node dist/cli/index.js analyze examples/sample-ts-app

# 2. Emit canonical deterministic JSON
node dist/cli/index.js analyze examples/sample-ts-app --json --output ./sample-analysis.json

# 3. Render a sanitized 10-section Markdown report from saved JSON
node dist/cli/index.js report --input ./sample-analysis.json --format markdown --output ./sample-report.md --title "Sample App Review"
```

## Example configuration

See [sample-ts-app/devtrace.config.json](sample-ts-app/devtrace.config.json) for a valid `version: 1` configuration file that scopes analysis to `src/**/*.{js,jsx,ts,tsx}` while excluding build artifacts.
