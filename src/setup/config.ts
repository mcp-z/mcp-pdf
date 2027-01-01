import { fileURLToPath, pathToFileURL } from 'node:url';
import type * as McpServer from '@mcp-z/server';
import { Module } from 'module';
import { homedir } from 'os';
import * as path from 'path';
import { parseArgs } from 'util';
import type { ServerConfig } from '../types.ts';
import { readPkg } from './version-help.ts';

const pkg = readPkg();

// @mcp-z/server is requireable at the >=20 floor; deferred so --version/--help (handled via
// version-help.ts, never this file) load neither it nor its transitive graph.
// `node -e`, `node -p` and stdin scripts define require and __filename as globals, so a typeof check alone
// sends the ESM build down the CJS branch there; only the CJS build has module-scoped bindings that differ from the globals.
const _require = typeof require !== 'undefined' && require !== global.require ? require : Module.createRequire(import.meta.url);

/**
 * Parse PDF server configuration from CLI arguments and environment.
 */
export function parseConfig(args: string[], env: Record<string, string | undefined>): ServerConfig {
  const mcpServer = _require('@mcp-z/server') as typeof McpServer;
  const transportConfig = mcpServer.parseConfig(args, env);

  // Parse application-level config (LOG_LEVEL, RESOURCE_STORE_URI, BASE_URL)
  const { values } = parseArgs({
    args,
    options: {
      'log-level': { type: 'string' },
      'base-url': { type: 'string' },
      'resource-store-uri': { type: 'string' },
    },
    strict: false, // Allow other arguments
    allowPositionals: true,
  });

  for (const name of ['log-level', 'resource-store-uri', 'base-url'] as const) {
    const value = values[name];
    // parseArgs gives true for a last argument without a value, and takes a following option as the value.
    if (value !== undefined && (typeof value !== 'string' || value.trim() === '' || value.startsWith('--'))) throw new Error(`--${name} is empty or has no value: give it a value (--${name}=<value>) or remove it`);
  }

  const name = pkg.name.replace(/^@[^/]+\//, '');
  let rootDir = homedir();
  try {
    const configPath = mcpServer.findConfigPath({ config: '.mcp.json', cwd: process.cwd(), stopDir: homedir() });
    rootDir = path.dirname(configPath);
  } catch {
    rootDir = homedir();
  }
  const baseDir = path.join(rootDir, '.mcp-z');
  const cliBaseUrl = typeof values['base-url'] === 'string' ? values['base-url'] : undefined;
  const envBaseUrl = env.BASE_URL || undefined;
  const baseUrl = cliBaseUrl ?? envBaseUrl;

  const cliLogLevel = typeof values['log-level'] === 'string' ? values['log-level'] : undefined;
  const envLogLevel = env.LOG_LEVEL || undefined;
  const logLevel = cliLogLevel ?? envLogLevel ?? 'info';

  // Parse file storage configuration
  const cliResourceStoreUri = typeof values['resource-store-uri'] === 'string' ? values['resource-store-uri'] : undefined;
  const envResourceStoreUri = env.RESOURCE_STORE_URI || undefined;
  const defaultResourceStorePath = path.join(baseDir, name, 'files');
  const resourceStoreUri = normalizeResourceStoreUri(cliResourceStoreUri ?? envResourceStoreUri ?? defaultResourceStorePath);

  // Combine configs
  return {
    ...transportConfig,
    resourceStoreUri,
    ...(baseUrl && { baseUrl }),
    logLevel,
    baseDir,
    name,
    version: pkg.version,
  };
}

/**
 * Build production configuration from process globals.
 * Entry point for production server.
 */
export function createConfig(): ServerConfig {
  return parseConfig(process.argv, process.env);
}

function normalizeResourceStoreUri(resourceStoreUri: string): string {
  // An empty path resolves to the current folder, and /files would then serve whatever is in it.
  if (resourceStoreUri.trim() === '') throw new Error('--resource-store-uri (RESOURCE_STORE_URI) is blank: give it a value or remove it');
  const filePrefix = 'file://';
  if (resourceStoreUri.startsWith(filePrefix)) {
    const rawPath = resourceStoreUri.slice(filePrefix.length);
    const filePath = rawPath.startsWith('~') ? rawPath.replace(/^~/, homedir()) : rawPath.startsWith('/') ? fileURLToPath(resourceStoreUri) : rawPath;
    return pathToFileURL(path.resolve(filePath)).href;
  }

  if (resourceStoreUri.includes('://')) return resourceStoreUri;

  const expandedPath = resourceStoreUri.startsWith('~') ? resourceStoreUri.replace(/^~/, homedir()) : resourceStoreUri;
  return pathToFileURL(path.resolve(expandedPath)).href;
}
