import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { collectAssets, formatManifest, parseExtensions } from './manifest.ts';

const USAGE = `Usage: imgmanifest <image-dir> [options]

Hash image assets and write a manifest for cache busting.

Options:
  -o, --out <file>   Manifest path (default: manifest.json)
  -e, --ext <list>   Comma-separated extensions (default: png,jpg,jpeg,gif,webp,avif,svg,ico)
  -q, --quiet        Suppress the summary line
  -h, --help         Show this help
`;

interface Writable {
  write(chunk: string): unknown;
}

function printUsage(stream: Writable): void {
  stream.write(USAGE);
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: 'string', short: 'o', default: 'manifest.json' },
        ext: { type: 'string', short: 'e' },
        quiet: { type: 'boolean', short: 'q', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    printUsage(process.stderr);
    return 2;
  }

  if (parsed.values.help) {
    printUsage(process.stdout);
    return 0;
  }

  const root = parsed.positionals[0];
  if (!root) {
    process.stderr.write('missing image directory\n');
    printUsage(process.stderr);
    return 2;
  }

  try {
    const extensions = parsed.values.ext ? parseExtensions(parsed.values.ext) : undefined;
    const manifest = await collectAssets(root, { extensions });
    const outPath = path.resolve(parsed.values.out ?? 'manifest.json');
    await mkdir(path.dirname(outPath), { recursive: true });
    await writeFile(outPath, formatManifest(manifest), 'utf8');
    if (!parsed.values.quiet) {
      const count = Object.keys(manifest.assets).length;
      process.stdout.write(`wrote ${count} asset${count === 1 ? '' : 's'} to ${outPath}\n`);
    }
    return 0;
  } catch (error) {
    process.stderr.write(`imgmanifest: ${(error as Error).message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => {
    process.exitCode = code;
  });
}
