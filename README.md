# imgmanifest-cli

Hash image assets with SHA-256 and emit a JSON manifest for cache-busting static deployments.

## Quick start

```sh
node --experimental-strip-types src/cli.ts public/img --out manifest.json
```

The command walks the image directory, hashes each matching file, and writes a manifest with a stable cache key per asset.

## Flags

| Flag | Default | Description |
| --- | --- | --- |
| `--out`, `-o` | `manifest.json` | Output path for the generated manifest. |
| `--ext`, `-e` | png,jpg,jpeg,gif,webp,avif,svg,ico | Comma-separated extension allowlist. |
| `--quiet`, `-q` | off | Suppress the summary line. |
| `--help`, `-h` | off | Print usage information. |

## Manifest shape

```json
{
  "version": 1,
  "algorithm": "sha256",
  "generatedAt": "2025-01-15T10:00:00.000Z",
  "root": "img",
  "assets": {
    "logo.png": {
      "hash": "9f86d081884c7d65...",
      "cacheKey": "9f86d081884c",
      "bytes": 4821,
      "mime": "image/png"
    }
  }
}
```

`cacheKey` is the first 12 hex characters of the SHA-256 digest. Use it in URLs or filenames when you need cache busting.

## Example

Input tree:

```text
public/img/
  logo.png
  icons/arrow.svg
  notes.txt
```

Run:

```sh
node --experimental-strip-types src/cli.ts public/img --out public/manifest.json
```

Output:

```text
wrote 2 assets to /work/public/manifest.json
```

`notes.txt` is skipped because it is not in the default image extension set. Hidden directories are ignored unless `includeHidden` is passed through the library API.

## Exit codes

- `0`: manifest written successfully.
- `1`: directory read or write failed.
- `2`: invalid arguments or missing image directory.

## Tests

```sh
node --experimental-strip-types --test
```

The tests create temporary image trees, check hashing and filtering, and clean up after each case.
