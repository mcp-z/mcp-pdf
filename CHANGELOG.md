# Changelog

## [3.6.3] - 2027-01-01

### Security

- A request body that could not be read (broken JSON, too large, unknown encoding) was answered with an error page that showed the server's file paths, and the body could be written to the log, without sign-in. The answer is now a short JSON-RPC error with the same status, and the body is not logged.

### Documentation

- The README says that the server listens on `127.0.0.1` only, and what a public address needs.

## [3.6.2] - 2026-12-31

### Security

- An empty `RESOURCE_STORE_URI` or `--resource-store-uri` made the folder the server was started in the file store. Over HTTP, `/files` then gave out any file directly in that folder, such as `.env`, without sign-in. The empty variable is now taken as not set, and the empty argument is refused.

### Fixed

- Empty `LOG_LEVEL` and `BASE_URL` are taken as not set.
- `--log-level`, `--resource-store-uri` and `--base-url` without a value are refused. Before, a following option could be taken as the value.

## [3.6.1] - 2026-12-31

### Changed

- Called directly without a server context, `text-measure` treats the caller as remote and refuses a local font path.

### Fixed

- **Security:** a `pdf-resume` template (`sections.sections[].template` or `sections.fieldTemplates`) could read files from the server's working directory with Liquid `{% include %}`, `{% render %}` or `{% layout %}` and print them into the PDF, so an HTTP caller could read the server's files, such as a `.env` or another server's saved tokens. This was so in every earlier version, 3.6.0 included. Templates now never read files; such a tag fails the call naming the template. `liquidjs` ^10.15.0 is now required, the first release that honours the option this fix uses.

## [3.6.0] - 2026-12-31

### Changed

- **Over HTTP, `pdf-image` renders only a PDF this server made.** `pdfPath` takes the link (`uri`) or the stored name (`documentId`) that `pdf-document`, `pdf-layout` or `pdf-resume` returned, and it must be a file directly inside the file store. Absolute and relative paths, `file://` links, links to other hosts or routes, names with `..` or encoded separators, and a symlink that leads out of the store are refused before any file is opened, with a message that says nothing about what exists elsewhere. Before, any path on the server's disk that was a PDF could be rendered by an HTTP caller. Over stdio nothing is taken away: absolute and relative paths still open, and the `file://` link the pdf-* tools return is now accepted too, including names with spaces and Unicode.
- **Over HTTP, a local `font` path is refused** by `pdf-document`, `pdf-layout`, `pdf-resume` and `text-measure` with "Local font paths are only available when the server runs over stdio" (an absolute path, Windows drive or UNC path, or `file://` link). Standard fonts, `auto` and https font links work as before, and over stdio a font path still works. Over HTTP a local font path is never opened: the forms above are refused, and any other name that is not a standard font, `auto` or an https link is ignored and the default font is used. Over stdio, a font path with a lower-case Windows drive letter (`c:\fonts\x.ttf`) now opens instead of silently falling back to the default font. Local image paths were already refused over HTTP.
- Over HTTP, `pdf-image` names the pages it renders after the PDF's original filename (`<id>~report-p1.png`) instead of repeating the PDF's own stored id (`<id>~<old id>~report-p1.png`). Over stdio the names are unchanged.
- **Links to names containing `#`, `?` or `%` need `@mcp-z/server` 2.5.0.** Before 2.5.0 the server writes such names into links unescaped, so `pdf-image` refuses the returned `uri` for them (it cannot tell them from a query or an encoded separator); pass the stored name (`documentId`) instead. Names with spaces and Unicode work by link and by name. The same server version also stops a `filename` from writing outside the file store.
- The tool descriptions and the README say which paths each transport accepts.

### Fixed

- Stored PNGs from `pdf-image` are served from `/files` as `image/png` instead of `application/pdf`.
- **Security:** with `@mcp-z/server` before 2.5.0, a crafted `filename` such as `x/../../escape.pdf` passed to `pdf-document`, `pdf-layout` or `pdf-resume` over HTTP wrote the file outside the file store. `@mcp-z/server` 2.5.0 is now required (`^2.5.0`), and it drops the directory parts from `filename`, so the file stays inside the store.

## [3.5.3] - 2026-12-29

### Fixed

- A URL that returns an empty file now fails with "Download returned an empty file: <url>" instead of an internal cache verification message.

## [3.5.2] - 2026-12-29

### Fixed

- Importing the ES module build from node -e, node -p or a script piped to Node no longer resolves files and dependencies from the current directory (or crashes); it now behaves as it does from a script file.
- A font face with no PostScript name now fails with a clear error instead of registering under a null name.

## [3.5.0] - 2026-12-06

### Changed

- PDFs are rendered with PDFKit 0.21, which brings its bug fixes, including gradients, text decoration placement and named-destination links in Chrome and qpdf.

### Fixed

- A PNG whose last few bytes are cut off is rejected when its dimensions are read, instead of failing later while the PDF is being written.

## [3.4.2]

### Changed

- Downloaded fonts and images are cached through `staged-cache`. A cached file counts as a hit only when it is a non-empty file; an empty file or a folder in its place is replaced by a fresh download instead of being returned.
- A URL that returns an empty file now fails the download instead of saving the empty file.

### Fixed

- A failed font or image download could leave `*.tmp` files in `~/.mcp-z/mcp-pdf/cache/`. Nothing is left behind now, and two processes downloading the same URL at once both get a valid file, including on Windows.

## [3.4.1] - 2026-11-16

### Fixed

- `pdf-resume` reported an internal failure to load its resume schema (a broken install) as invalid input in the resume. It now reports an internal error.
- The package failed to load (`The requested module 'linebreak' does not provide an export named 'default'`) with `linebreak` 2.0.0; text layout now imports it by name.

## [3.4.0] - 2026-10-10

### Added

- Images accept an https URL as `imagePath` in `pdf-document` and `pdf-layout`; it is downloaded once into `~/.mcp-z/mcp-pdf/cache/images/`. Width or height left out comes from the image's own size.
- `text-measure` takes the `markdown` option (default `true`) and reports the size `pdf-document` and `pdf-layout` draw the same text at.

### Changed

- Local image paths are only read when the server runs over stdio. Over HTTP they are refused, so remote callers cannot read the server's files; pass an https URL instead.
- Font and image URLs must be https on a public address, checked again on every redirect, and at most 20 MB. Fonts are cached per URL in `~/.mcp-z/mcp-pdf/cache/fonts/` instead of by file name in the system temp directory, so two URLs ending in the same file name no longer share one cached font.
- Resume pages break between lines instead of keeping whole sections together. Section titles and entry headers stay with the line after them, so a long section starts under its header instead of leaving the rest of the page empty.

### Fixed

- Moonshot (Kimi) rejected `pdf-document` and `pdf-layout` because of the custom page size schema; it is now a two-number array.
- Chinese and Japanese text with markdown or emoji did not wrap and ran off the page.
- Text placed at a fixed position could spill onto a new page; it stays on its page.
- `continued` text ignored markdown in the text that followed it.
- Resume sections of entries without a title, and sections using a custom template, printed nothing.

## [3.3.0] - 2026-10-09

### Added

- Bold and italic in any font: a font's own bold and italic faces are used when it has them, and a font file with a single style gets synthesized ones (thickened outlines, slanted text), as browsers do.
- `.ttc` font collections can be passed as `font`; each collection supplies whichever regular, bold and italic faces it contains, matched by style flags or weight.
- `fonts.standardFonts(name)` returns the faces of a built-in font family, and `fonts.createFontValidator(fonts)` checks text against a font set from `fonts.setupFonts`. `FontConfig` gains `synthetic` (styles drawn without a face of their own) and `file`.

### Changed

- Inline markdown is parsed by default in `pdf-document`, `pdf-layout` and `pdf-resume`: `**bold**`, `*italic*`, `[links](url)`, `` `code` `` and backslash escapes. Line-start syntax stays literal, so `1. Led the team` or `# C# expert` prints as written, and line breaks are kept. Text that relies on literal `*`, `_` or `[..](..)` needs `markdown: false` or backslash escapes.
- The `font` option is honored: the default `auto` system font and font file paths or URLs render in that font. Previously every font other than Helvetica, Times-Roman and Courier was replaced by Helvetica, so non-Latin text did not render; default output now uses the system Unicode font.
- Resume field templates produce markdown, and every value inserted into one is escaped so it prints as written; `| raw` inserts a value that is already markdown. Template formatting applies whatever the `markdown` setting.
- Skills render through the `skill` field template like every other section. The default, `**{{ name }}**{% if level %} ({{ level }}){% endif %}: {{ keywords | join: ', ' }}`, bolds the name only and now includes the level.
- An invalid field template fails the call with an error naming the template instead of printing its source.

### Fixed

- Award, certificate and publication detail lines printed raw template code; they show the title and its awarder, issuer or publisher.
- Text item `color`, `oblique`, `underline`, `strike`, `link`, `continued` and `lineBreak` were accepted but ignored by `pdf-document` and `pdf-layout`.
- Bold and italic markdown spans were always drawn black, ignoring the text color.
- Text containing both emoji and markdown drew the literal `**` and link markup and styled the wrong words.
- Bold or italic ending inside a word (`**Tools**:`) styled the whole word.
- Wrapped markdown text was measured shorter than it was drawn, so resume summaries could overlap the next block.
- A partial nested resume `typography` override, such as `header.name.marginBottom`, discarded its sibling defaults such as the name's font size.
- Empty template values counted as present, so a skill without a level printed `()`.
- Character warnings for a font file check the glyphs that font actually has.

## [3.2.0] - 2026-09-07

### Changed

- Clients speaking the 2026-07-28 protocol revision now receive cache hints on list results: `tools/list`, `prompts/list`, `resources/templates/list` and `server/discover` carry a five-minute TTL and `cacheScope: 'public'`, while `resources/list` and `resources/read` stay `private` with no TTL because they vary by account. Previously every cacheable result used the SDK's conservative `ttlMs: 0` / `private` default, which caches nothing. 2025-era clients are unaffected — the fields do not exist on that revision.
- Tools, resources and prompts are now registered in name order, so `tools/list` returns the same order from every connection and a client can keep a cached catalog valid across a reconnect. The listed order differs from previous releases; no tool is added, removed or renamed.

## [3.1.0] - 2026-09-06

### Added

- Serves the 2026-07-28 MCP protocol revision alongside the existing 2025 revision, over both HTTP and stdio. A client speaking either one reaches the same tools; the 2026 revision is stateless, so such a client sends no `initialize` handshake. Legacy 2025 clients are unaffected.

### Fixed

- The MCP server is now built per request (HTTP) and per connection (stdio) rather than shared. The SDK caches the negotiated protocol revision on the server instance, so a shared one pinned itself to whichever revision arrived first and answered the other with `-32601 Method not found`.

## [3.0.0] - 2026-09-06

### Changed

- Migrated to the v2 MCP SDK by way of `@mcp-z/server` 2.x. Error types are `ProtocolError` / `ProtocolErrorCode` (the wire codes are unchanged), and the SDK surface is reached through `@mcp-z/server` rather than imported directly.
- The 2.x line is maintained on `support/2.x` and published under the `support-2` dist-tag.

## [2.2.1] - 2026-09-05

### Fixed

- Origin validation and loopback bind for the HTTP transport (DNS rebinding).

## [2.2.0] - 2026-09-02

### Removed

- Obsolete PDF resume tests and fixtures.

## [2.1.0] - 2026-08-29

### Changed

- Dependency refresh.

## [2.0.0] - 2025-12-28

Initial 2.x release.
