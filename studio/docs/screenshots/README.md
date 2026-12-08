# Pharos Studio screenshots

PNG captures for documentation and pull requests. Regenerate while Studio is running:

```bash
./scripts/run-pharos-studio.sh   # from repo root
cd studio && node scripts/capture-pr-screenshots.mjs
```

Review images before publishing — redact tokens, internal API hostnames, and usernames if they appear in cluster lists or forms.