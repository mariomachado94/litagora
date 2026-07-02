#!/usr/bin/env node

const { spawn } = require('node:child_process');
const { createReadStream, existsSync, readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { extname, join, normalize, resolve } = require('node:path');

function parseEnvFile(filePath) {
  const values = {};
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    const trimmedLine = line.trim();

    if (!trimmedLine || trimmedLine.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmedLine.indexOf('=');

    if (separatorIndex === -1) {
      throw new Error(
        `${filePath}:${index + 1} must use KEY=value syntax. Do not use KEY: value syntax.`,
      );
    }

    const key = trimmedLine.slice(0, separatorIndex).trim();
    let value = trimmedLine.slice(separatorIndex + 1).trim();

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      throw new Error(`${filePath}:${index + 1} has an invalid environment variable name.`);
    }

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    values[key] = value;
  }

  return values;
}

function run(command, args, env) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      env,
      shell: process.platform === 'win32',
      stdio: 'inherit',
    });

    child.on('exit', (code, signal) => {
      if (signal) {
        rejectPromise(new Error(`${command} exited with signal ${signal}`));
        return;
      }

      if (code === 0) {
        resolvePromise();
        return;
      }

      rejectPromise(new Error(`${command} exited with code ${code ?? 1}`));
    });
  });
}

function contentType(filePath) {
  switch (extname(filePath)) {
    case '.css':
      return 'text/css';
    case '.html':
      return 'text/html';
    case '.ico':
      return 'image/x-icon';
    case '.js':
      return 'text/javascript';
    case '.json':
      return 'application/json';
    case '.png':
      return 'image/png';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}

function serve(directory, port) {
  const root = resolve(directory);
  const server = createServer((request, response) => {
    const requestUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
    const normalizedPath = normalize(decodeURIComponent(requestUrl.pathname)).replace(/^(\.\.[/\\])+/, '');
    let filePath = join(root, normalizedPath);

    if (!filePath.startsWith(root)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }

    if (requestUrl.pathname === '/' || !existsSync(filePath)) {
      filePath = join(root, 'index.html');
    }

    response.writeHead(200, {
      'Content-Type': contentType(filePath),
      'Cache-Control': 'no-store',
    });
    createReadStream(filePath).pipe(response);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Serving exported web app at http://localhost:${port}`);
  });
}

async function main() {
  const [, , envFilePath, outputDirectory = '/tmp/litagora-prod-web', port = '8099'] = process.argv;

  if (!envFilePath) {
    console.error('Usage: node scripts/export-and-serve-web.js <env-file> [output-dir] [port]');
    process.exit(1);
  }

  if (!existsSync(envFilePath)) {
    console.error(`Missing ${envFilePath}. Copy the matching example file and fill in its values.`);
    process.exit(1);
  }

  const env = {
    ...process.env,
    ...parseEnvFile(envFilePath),
    EXPO_NO_DOTENV: '1',
  };

  await run(
    'npx',
    ['expo', 'export', '--platform', 'web', '--output-dir', outputDirectory, '--clear'],
    env,
  );
  serve(outputDirectory, Number(port));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
