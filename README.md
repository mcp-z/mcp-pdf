# @mcp-z/mcp-pdf

Create PDF documents and layouts, render pages to PNG, and measure text through MCP. The server runs locally and requires no API key.

Requires Node.js >=22.13. The examples use `npx`, included with npm, to run this server and `@mcp-z/cli`.

## Transports

MCP supports stdio and HTTP.

Both transports support the 2025 and 2026-07-28 protocol revisions. The 2026 revision is stateless, so clients using it send no `initialize` handshake or session ID.

Save one of these configurations as `.mcp.json` in the directory where you will run the commands.

**Stdio**
```json
{
  "mcpServers": {
    "pdf": {
      "command": "npx",
      "args": ["-y", "@mcp-z/mcp-pdf"]
    }
  }
}
```

**HTTP**
```json
{
  "mcpServers": {
    "pdf": {
      "type": "http",
      "url": "http://localhost:9010/mcp",
      "start": {
        "command": "npx",
        "args": ["-y", "@mcp-z/mcp-pdf", "--port=9010"]
      }
    }
  }
}
```

`start` is an extension used by `npx @mcp-z/cli up` to launch HTTP servers for you. The MCP endpoint is `/mcp`.

The server listens on `127.0.0.1` only, so other machines cannot reach it. It has no sign-in: a reverse proxy or tunnel in front of it lets everyone who can reach the proxy use it.

## First use

```bash
# List tools
npx -y @mcp-z/cli inspect --servers pdf --tools

# Create a simple PDF
npx -y @mcp-z/cli call-tool pdf pdf-document '{"content":[{"type":"text","text":"Hello from MCP"}]}'
```

The tool returns a file URI and metadata for the generated PDF. See the [complete tool reference](https://github.com/mcp-z/mcp-pdf/blob/master/TOOLS.md) for parameters and examples.

## Tool summary

| Tool | Use |
|---|---|
| `pdf-document` | Flowing documents with automatic pagination |
| `pdf-layout` | Precisely positioned layouts such as slides and flyers |
| `pdf-resume` | JSON Resume documents |
| `pdf-image` | Render PDF pages to PNG |
| `text-measure` | Measure text before layout |

## Files a caller can reach

Over **stdio** the caller is on the same machine, so local paths work: a font file path, an image file path, and a PDF path or `file://` link for `pdf-image`.

Over **HTTP** a caller cannot make the server open its own files:

- `pdf-image` renders only a PDF this server made, given as the link (`uri`) or stored name (`documentId`) that `pdf-document`, `pdf-layout` or `pdf-resume` returned. Any other path or link is refused.
- `font` takes a standard font name, `auto` or an https link to a font file; a local font path is never opened (it is refused, or ignored in favour of the default font).
- `imagePath` takes an https link; a local path is refused.
- `pdf-resume` templates (`sections.sections[].template` and `sections.fieldTemplates`) never read files, over either transport: Liquid `{% include %}`, `{% render %}` and `{% layout %}` fail the call, naming the template.

## External resources

None.

## Prompts

1. resource-fetching

## Resources

- PDFKit Documentation
- JSON Resume Schema
- JSON Resume Editor

## Documentation

[API Docs](https://mcp-z.github.io/mcp-pdf)
