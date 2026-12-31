# @mcp-z/mcp-pdf tool reference

Detailed parameters and examples for the tools summarized in the [package README](https://github.com/mcp-z/mcp-pdf/blob/master/README.md).

### pdf-resume

Generate professional resumes from JSON Resume format.

Parameters:

- `filename` (string, optional) - Filename for the PDF (defaults to "resume.pdf")
- `resume` (object, required) - JSON Resume schema
- `sections` (object, optional) - Section ordering and field templates
- `layout` (object, optional) - Spatial arrangement (single-column or two-column)
- `styling` (object, optional) - Typography and spacing options
- `font` (string, optional) - Font; see [Fonts](#fonts)
- `markdown` (boolean, optional) - Parse inline markdown in free text; see [Markdown](#markdown) (default: true)
- `pageSize` (string, optional) - Page size (default: "LETTER")
- `backgroundColor` (string, optional) - Page background color

Resume schema sections:

- `basics` - Name, contact, summary, location
- `work` - Work experience with highlights
- `education` - Degrees and institutions
- `projects` - Personal/professional projects
- `skills` - Skills grouped by category
- `awards`, `certificates`, `languages`, `volunteer`, `publications`, `interests`, `references`

#### Section configuration

Control which sections appear and in what order using `sections.sections`:

```ts
await client.callTool('pdf-resume', {
  resume: { /* JSON Resume data */ },
  sections: {
    sections: [
      { source: 'basics', render: 'header' },
      { source: 'basics.summary', title: 'Summary' },
      { source: 'work', title: 'Experience' },
      { source: 'skills', title: 'Skills' },
      { source: 'education', title: 'Education' }
    ]
  }
});
```

Section config properties:

- `source` (string, required) - Path to data in resume schema (e.g., `basics`, `work`, `meta.customField`)
- `render` (string, optional) - Built-in renderer. Use `header` explicitly or to force a renderer
- `title` (string, optional) - Section heading (omit for no title)
- `template` (string, optional) - LiquidJS template for custom rendering

Available renderers:

- `header` - Name + contact line from basics (never auto-inferred)
- `entry-list` - Arrays with position/institution/organization
- `keyword-list` - Arrays with `keywords`
- `language-list` - Arrays with `language`
- `credential-list` - Arrays with awarder/issuer/publisher
- `reference-list` - Arrays with `reference`
- `text` - String or string array

Example: custom section order with meta fields

```ts
await client.callTool('pdf-resume', {
  resume: {
    basics: { name: 'Jane Doe', email: 'jane@example.com' },
    work: [{ /* ... */ }],
    meta: { valueProp: 'Full-stack engineer with 10+ years experience...' }
  },
  sections: {
    sections: [
      { source: 'basics', render: 'header' },
      { source: 'meta.valueProp', title: 'Value Proposition' },
      { source: 'work', title: 'Experience' }
    ]
  }
});
```

#### Field templates

Field templates use LiquidJS syntax to customize how fields are rendered. A template produces markdown, so `**bold**`, `*italic*` and `[links](url)` in the template itself are formatted whatever the `markdown` setting. Every inserted value is escaped and prints as written; `| raw` inserts a value that is already markdown. Empty values count as missing, so `{% if field %}` skips them. An invalid template fails the call with an error naming it.

Available field templates:

- `location` - `{{ city }}{% if region %}, {{ region }}{% endif %}`
- `dateRange` - `{{ start | date: 'MMM YYYY' }}{% if start %} – {% endif %}{{ end | date: 'MMM YYYY' | default: 'Present' }}`
- `degree` - `{{ studyType }}{% if area %}, {{ area }}{% endif %}`
- `credential` - `{{ title | default: name }}{% if awarder %}, {{ awarder }}{% endif %}{% if issuer %}, {{ issuer }}{% endif %}{% if publisher %}, {{ publisher }}{% endif %}`
- `language` - `{{ language }}{% if fluency %} ({{ fluency }}){% endif %}`
- `skill` - `**{{ name }}**{% if level %} ({{ level }}){% endif %}: {{ keywords | join: ', ' }}`
- `url` - `[{{ text }}]({{ url }})`
- `contactLine` - `{{ items | join: ' | ' | raw }}` (items are already markdown: locations, links and escaped text)

Date format tokens:

- `YYYY`, `YY`, `MMMM`, `MMM`, `MM`, `M`, `DD`, `D`

Available filters:

- `date` - Format a date string
- `default` - Fallback for empty values
- `tenure` - Calculate duration
- `join` - Join array elements

Example: French resume

```ts
await client.callTool('pdf-resume', {
  filename: 'cv-francais.pdf',
  resume: { /* JSON Resume data */ },
  sections: {
    fieldTemplates: {
      dateRange: "{{ start | date: 'MM/YYYY' }} - {{ end | date: 'MM/YYYY' | default: 'Present' }}",
      location: '{{ city }}'
    }
  }
});
```

Example: verbose date format

```ts
await client.callTool('pdf-resume', {
  filename: 'resume.pdf',
  resume: { /* JSON Resume data */ },
  sections: {
    fieldTemplates: {
      dateRange: "{{ start | date: 'MMMM YYYY' }} to {{ end | date: 'MMMM YYYY' | default: 'Present' }}"
    }
  }
});
```

#### Two-column resume layout

```ts
await client.callTool('pdf-resume', {
  filename: 'two-column-resume.pdf',
  resume: {
    basics: {
      name: 'Jane Doe',
      label: 'Product Designer',
      email: 'jane@example.com'
    },
    work: [{
      name: 'Design Studio',
      position: 'Lead Designer',
      startDate: '2019-03',
      highlights: ['Redesigned product UI', 'Increased conversion by 25%']
    }],
    skills: [
      { name: 'Design', keywords: ['Figma', 'Sketch', 'Adobe XD'] },
      { name: 'Frontend', keywords: ['HTML', 'CSS', 'React'] }
    ],
    languages: [
      { language: 'English', fluency: 'Native' },
      { language: 'Spanish', fluency: 'Intermediate' }
    ]
  },
  layout: {
    style: 'two-column',
    gap: 30,
    columns: {
      left: { width: '30%', sections: ['skills', 'languages'] },
      right: { width: '70%', sections: ['work'] }
    }
  }
});
```

Layout options:

- `style` - "single-column" (default) or "two-column"
- `gap` - Space between columns in points (default: 30)
- `columns.left.width` - Left column width (percentage or points)
- `columns.left.sections` - Section source paths for left column
- `columns.right.width` - Right column width
- `columns.right.sections` - Section source paths for right column

### pdf-layout

Create a PDF with precise positioning and Yoga flexbox layout.

Parameters:

- `filename` (string, optional) - Filename for the PDF (defaults to "document.pdf")
- `title` (string, optional) - Document metadata
- `author` (string, optional) - Document metadata
- `font` (string, optional) - Font; see [Fonts](#fonts)
- `markdown` (boolean, optional) - Parse inline markdown in text; see [Markdown](#markdown) (default: true)
- `pageSetup` (object, optional) - Page configuration
- `content` (array, required) - Content items
- `layout` (object, optional) - Layout options

Page setup:

```ts
pageSetup: {
  size: [612, 792],
  margins: { top: 72, bottom: 72, left: 72, right: 72 },
  backgroundColor: '#FFFFFF'
}
```

Content types:

Text and headings:

```ts
{
  type: 'text',
  text: 'Content here',
  fontSize: 12,
  bold: true,
  color: '#000000',
  align: 'left',
  x: 100,
  y: 200,
  oblique: 15,
  characterSpacing: 1,
  moveDown: 1,
  underline: true,
  strike: true
}
```

Shapes:

```ts
{ type: 'rect', x: 50, y: 50, width: 200, height: 100, fillColor: '#FF0000', strokeColor: '#000000', lineWidth: 2 }
{ type: 'circle', x: 300, y: 400, radius: 50, fillColor: '#00FF00', strokeColor: '#000000', lineWidth: 1 }
{ type: 'line', x1: 100, y1: 100, x2: 500, y2: 100, strokeColor: '#0000FF', lineWidth: 2 }
```

Images and pages:

```ts
{ type: 'image', imagePath: 'https://example.com/logo.png', width: 200, x: 100, y: 200 }
{ type: 'image', imagePath: '/path/to/image.png', width: 200, height: 150 }
{ type: 'pageBreak' }
```

`imagePath` is a PNG or JPEG. An https URL on a public host works over either transport and is downloaded once into `~/.mcp-z/mcp-pdf/cache/images/` (at most 20 MB, redirects checked). A local file path works only when the server runs over stdio; over HTTP it is refused, so remote callers cannot read the server's files. Omitted width or height comes from the image's own size.

#### Flexbox layout engine

Use `type: 'group'` to create flexbox containers:

```ts
{
  type: 'group',
  direction: 'row',
  gap: 20,
  flex: 1,
  justify: 'center',
  alignItems: 'center',
  align: 'center',
  width: 300,
  height: 200,
  padding: 15,
  background: '#f5f5f5',
  border: { color: '#333', width: 1 },
  children: [
    { type: 'text', text: 'Child 1' },
    { type: 'text', text: 'Child 2' }
  ]
}
```

Common layout patterns:

Two equal columns:

```ts
{
  type: 'group',
  direction: 'row',
  gap: 20,
  children: [
    { type: 'group', flex: 1, children: [{ type: 'text', text: 'Left' }] },
    { type: 'group', flex: 1, children: [{ type: 'text', text: 'Right' }] }
  ]
}
```

Three columns with proportions (1:2:1):

```ts
{
  type: 'group',
  direction: 'row',
  gap: 15,
  children: [
    { type: 'group', flex: 1, children: [/* ... */] },
    { type: 'group', flex: 2, children: [/* ... */] },
    { type: 'group', flex: 1, children: [/* ... */] }
  ]
}
```

Centered card:

```ts
{
  type: 'group',
  width: 300,
  align: 'center',
  border: { color: '#333', width: 2 },
  padding: 20,
  children: [
    { type: 'heading', text: 'Card Title', align: 'center' },
    { type: 'text', text: 'Card content here' }
  ]
}
```

Space between items:

```ts
{
  type: 'group',
  direction: 'row',
  justify: 'space-between',
  children: [
    { type: 'text', text: 'Left' },
    { type: 'text', text: 'Right' }
  ]
}
```

Mixed positioning:

```ts
await client.callTool('pdf-layout', {
  layout: { overflow: 'auto' },
  content: [
    { type: 'heading', text: 'TITLE', x: 54, y: 50 },
    {
      type: 'group',
      direction: 'row',
      gap: 20,
      x: 54,
      y: 100,
      children: [
        { type: 'group', flex: 1, children: [/* ... */] },
        { type: 'group', flex: 1, children: [/* ... */] }
      ]
    },
    { type: 'text', text: 'Footer', x: 54, y: 700 }
  ]
});
```

Complete flyer example:

```ts
await client.callTool('pdf-layout', {
  pageSetup: { backgroundColor: '#fffef5' },
  content: [
    { type: 'heading', text: 'SUMMER FESTIVAL 2024', align: 'center', fontSize: 28, y: 50 },
    { type: 'text', text: 'July 15-17 | Central Park', align: 'center', y: 90 },
    {
      type: 'group',
      direction: 'row',
      gap: 20,
      x: 54,
      y: 130,
      children: [
        {
          type: 'group',
          flex: 1,
          border: { color: '#2196f3', width: 2 },
          padding: 15,
          children: [
            { type: 'heading', text: 'MUSIC', align: 'center', fontSize: 18 },
            { type: 'text', text: 'Live bands all weekend' },
            { type: 'text', text: '- Main Stage' },
            { type: 'text', text: '- Acoustic Tent' }
          ]
        },
        {
          type: 'group',
          flex: 1,
          border: { color: '#4caf50', width: 2 },
          padding: 15,
          children: [
            { type: 'heading', text: 'FOOD', align: 'center', fontSize: 18 },
            { type: 'text', text: '50+ local vendors' },
            { type: 'text', text: '- Food Court' },
            { type: 'text', text: '- Craft Beers' }
          ]
        }
      ]
    },
    {
      type: 'group',
      width: 300,
      align: 'center',
      y: 400,
      border: { color: '#ff9800', width: 2 },
      padding: 15,
      background: '#fff8e1',
      children: [
        { type: 'heading', text: 'TICKETS', align: 'center', fontSize: 16 },
        { type: 'text', text: 'Early Bird: $25', align: 'center' },
        { type: 'text', text: 'At Door: $35', align: 'center' }
      ]
    }
  ]
});
```

#### Emoji and Unicode support

Color emoji render as inline images. Text renders in every script the font covers; the default `auto` font is a Unicode system font. A character the font lacks is reported in the result's `warnings`.

```json
{
  "basics": {
    "name": "John Doe",
    "summary": "Developer passionate about clean code"
  }
}
```

### pdf-document

Create a flowing PDF document with automatic pagination. Takes the same `font` and `markdown` options as pdf-layout.

### pdf-image

Render PDF pages to PNG images for previews or export.

`pdfPath` is the PDF to render:

- **HTTP:** only a PDF this server made, given as the link (`uri`) or the stored name (`documentId`) that `pdf-document`, `pdf-layout` or `pdf-resume` returned. The file must be directly inside the server's file store. Any other path, `file://` link, link to another host or route, or name with `..` or a separator is refused with `pdfPath must be the link (uri) or the stored name that a pdf-* tool returned when the server runs over HTTP`, before any file is opened.
- **stdio:** the `file://` link (`uri`) the pdf-* tools return (names with spaces and Unicode work), or an absolute or relative path to any PDF on this machine. The stored name is not accepted over stdio: it would be read as a path from the working directory.

### text-measure

Measure text width and height before layout. Takes the same `font` and `markdown` options as pdf-layout, and reports the size pdf-layout and pdf-document draw the same text at.

### Fonts

`font` is the same for every tool that draws or measures text:

- `auto` (default) - a Unicode system font, such as Arial Unicode on macOS or Noto Sans on Linux
- `Helvetica`, `Times-Roman`, `Courier` - built into every PDF reader, Latin-1 characters only
- an https URL to a `.ttf`, `.otf` or `.ttc` file - renders every script the font covers. URLs must be on a public host (redirects are checked the same way), at most 20 MB; each URL is downloaded once into `~/.mcp-z/mcp-pdf/cache/fonts/`
- over stdio only, a path to such a file on this machine. Over HTTP a local font path is never opened: an absolute path, Windows drive or UNC path, or `file://` link is refused with `Local font paths are only available when the server runs over stdio`, and any other name that is not a standard font, `auto` or an https link is ignored and the default font is used

Bold and italic use the font's own faces when it has them: the built-in fonts do, and a `.ttc` collection supplies whichever bold and italic faces it contains. A font file with a single style gets synthesized bold (thickened outlines) and italic (slanted), as browsers do.

### Markdown

With `markdown` on (the default), text is formatted inline: `**bold**`, `*italic*`, `***both***`, `[links](https://example.com)`, `` `code` `` (drawn as plain text) and backslash escapes such as `\*`. Line-start syntax stays literal, so `1. Led the team`, `- item` and `# C# expert` print as written, and line breaks are kept. Pass `markdown: false` to draw text exactly as written.

