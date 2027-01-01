import { pathToFileURL } from 'node:url';
import { setup } from '@mcp-z/mcp-pdf';
import assert from 'assert';
import * as path from 'path';

describe('Config parsing', () => {
  describe('BASE_URL parsing', () => {
    it('parses BASE_URL env var', () => {
      const config = setup.parseConfig([], {
        BASE_URL: 'https://api.example.com',
      });
      assert.strictEqual(config.baseUrl, 'https://api.example.com');
    });

    it('parses --base-url CLI arg', () => {
      const config = setup.parseConfig(['--base-url=https://api.example.com'], {});
      assert.strictEqual(config.baseUrl, 'https://api.example.com');
    });

    it('CLI arg overrides env var', () => {
      const config = setup.parseConfig(['--base-url=https://cli.example.com'], {
        BASE_URL: 'https://env.example.com',
      });
      assert.strictEqual(config.baseUrl, 'https://cli.example.com');
    });

    it('baseUrl is undefined when not provided', () => {
      const config = setup.createConfig();
      assert.strictEqual(config.baseUrl, undefined);
    });
  });

  describe('resourceStoreUri parsing', () => {
    it('uses RESOURCE_STORE_URI env var', () => {
      const customPath = path.join(path.parse(process.cwd()).root, 'custom', 'path');
      const config = setup.parseConfig([], {
        RESOURCE_STORE_URI: pathToFileURL(customPath).href,
      });
      assert.strictEqual(config.resourceStoreUri, pathToFileURL(customPath).href);
    });

    it('defaults to ~/.mcp-z/pdf/files when not provided', () => {
      const config = setup.createConfig();
      assert.ok(config.resourceStoreUri.startsWith('file://'));
      assert.ok(config.resourceStoreUri.includes('.mcp-z'));
      assert.ok(config.resourceStoreUri.includes('pdf'));
    });

    it('expands tilde in path', () => {
      const config = setup.parseConfig([], {
        RESOURCE_STORE_URI: 'file://~/my-pdfs',
      });
      assert.ok(!config.resourceStoreUri.startsWith('~'));
      assert.ok(config.resourceStoreUri.includes('my-pdfs'));
      assert.ok(config.resourceStoreUri.startsWith('file://'));
    });
  });

  describe('logLevel parsing', () => {
    it('refuses an argument without a value', () => {
      for (const name of ['log-level', 'resource-store-uri', 'base-url']) {
        for (const args of [[`--${name}=`], [`--${name}`], [`--${name}`, '--headless']]) assert.throws(() => setup.parseConfig(args, {}), new RegExp(`--${name} is empty or has no value`));
      }
    });

    it('takes empty environment variables as not set', () => {
      const env = {};
      assert.deepStrictEqual(setup.parseConfig(['--port=3000'], { ...env, LOG_LEVEL: '', RESOURCE_STORE_URI: '', BASE_URL: '' }), setup.parseConfig(['--port=3000'], env));
    });

    it('parses LOG_LEVEL env var', () => {
      const config = setup.parseConfig([], {
        LOG_LEVEL: 'debug',
      });
      assert.strictEqual(config.logLevel, 'debug');
    });

    it('parses --log-level CLI arg', () => {
      const config = setup.parseConfig(['--log-level=warn'], {});
      assert.strictEqual(config.logLevel, 'warn');
    });

    it('CLI arg overrides env var', () => {
      const config = setup.parseConfig(['--log-level=error'], {
        LOG_LEVEL: 'debug',
      });
      assert.strictEqual(config.logLevel, 'error');
    });

    it('defaults to info when not provided', () => {
      const config = setup.createConfig();
      assert.strictEqual(config.logLevel, 'info');
    });
  });

  describe('transport parsing', () => {
    it('defaults to stdio transport', () => {
      const config = setup.createConfig();
      assert.strictEqual(config.transport.type, 'stdio');
    });

    it('parses --port for HTTP transport', () => {
      const config = setup.parseConfig(['--port=3457'], {});
      assert.strictEqual(config.transport.type, 'http');
      assert.strictEqual(config.transport.port, 3457);
    });

    it('parses PORT env var for HTTP transport', () => {
      const config = setup.parseConfig([], { PORT: '3457' });
      assert.strictEqual(config.transport.type, 'http');
      assert.strictEqual(config.transport.port, 3457);
    });
  });
});
