#!/usr/bin/env node

const { spawn } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');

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

const [, , envFilePath, separator, command, ...args] = process.argv;

if (!envFilePath || separator !== '--' || !command) {
  console.error('Usage: node scripts/run-with-env-file.js <env-file> -- <command> [...args]');
  process.exit(1);
}

if (!existsSync(envFilePath)) {
  console.error(`Missing ${envFilePath}. Copy the matching example file and fill in its values.`);
  process.exit(1);
}

let envFileValues;

try {
  envFileValues = parseEnvFile(envFilePath);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const child = spawn(command, args, {
  env: {
    ...process.env,
    ...envFileValues,
    EXPO_NO_DOTENV: '1',
  },
  shell: process.platform === 'win32',
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});
