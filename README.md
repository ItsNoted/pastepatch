# PastePatch

[![FOSSFEED Verified Maintainer](https://fossfeed.com/embed/918/badge-maintainer.svg?style=flat)](https://fossfeed.com/p/918)

A self-hosted, clipboard-first screenshot editor for tutorials and documentation. Paste an image, make your changes and copy the edited result without uploading it anywhere.

The idea behind PastePatch came from my own need to quickly edit screenshots while writing tutorials. I wanted to crop images and add annotations without having to open a separate image editor or save temporary files. The same workflow is just as useful for everyday tasks, whether you're sharing a screenshot with someone or marking up an image for reference.

**[Try the live demo](https://itsnoted.github.io/pastepatch/)** — No installation required.

[![PastePatch demo: paste a screenshot, crop it, mark a paused backup with an arrow and numbered callout, then copy the image](docs/pastepatch-walkthrough.webp)](https://itsnoted.github.io/pastepatch/demo/)

[Watch the silent MP4](https://itsnoted.github.io/pastepatch/demo/)

## Features

- Paste images with Ctrl+V (Cmd+V on macOS), open a local file or drag and drop.
- Crop images immediately; crop is the default tool.
- Add arrows, rectangles, ellipses, numbered markers, text and freehand annotations.
- Select, move and delete annotations; double-click selected text to edit it.
- Pan the entire image with the Hand tool, Space+drag, middle-button drag or Select on an unannotated area. Center view resets the workspace position without changing the exported image.
- Highlight, blur, pixelate and apply solid black redactions.
- Undo and redo edits.
- Copy the edited PNG to your clipboard or save it to your device.
- Optional local session recovery using IndexedDB, disabled by default.
- No application backend, accounts, telemetry, external assets or image uploads.

## Installation

### Docker run

```sh
git clone https://github.com/ItsNoted/pastepatch.git
cd pastepatch
docker build -t pastepatch .
docker run -d --name pastepatch --restart unless-stopped -p 0.0.0.0:7098:80 pastepatch
```

### Docker Compose

```yaml
services:
  pastepatch:
    build: .
    image: pastepatch:local
    container_name: pastepatch
    ports:
      - "0.0.0.0:7098:80"
    restart: unless-stopped
```

Clone the repository, then run `docker compose up -d --build` from its directory. Both methods serve the editor on port 7098. No volumes are required.

### HTTPS and clipboard access

Open `http://localhost:7098` on the Docker host, or configure an HTTPS reverse proxy to port 7098 when accessing PastePatch remotely. Ordinary HTTP on a LAN IP does not support image clipboard writes in modern browsers. File import and saving remain available on HTTP. Copy failures are reported explicitly; the old clipboard image may remain unchanged.

### Updating

For a Git clone installed with Docker run:

```sh
git pull --ff-only
docker build -t pastepatch .
docker rm -f pastepatch
docker run -d --name pastepatch --restart unless-stopped -p 0.0.0.0:7098:80 pastepatch
```

For Compose, run `git pull --ff-only` followed by `docker compose up -d --build`.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl / Cmd + V | Paste image |
| Ctrl / Cmd + C | Copy edited image |
| Ctrl / Cmd + S | Save PNG |
| Ctrl / Cmd + Z | Undo |
| Ctrl / Cmd + Shift + Z | Redo |
| V | Select and move annotations / pan on empty image areas |
| G | Hand / pan |
| Space + drag | Temporary pan |
| C | Crop |
| A / R / E | Arrow / rectangle / ellipse |
| N / T | Number / text |
| P / H | Pen / highlight |
| B / X / D | Blur / pixelate / redact |
| Delete | Delete selected annotation |

## Privacy and redaction

Images are processed locally by the browser. Nginx only serves static assets. Session recovery is opt-in and stores the original working image and editable annotations in IndexedDB on this device. Use **Clear saved session** to delete that record and disable recovery. Undo history and the open editor can still contain unredacted pixels. For sensitive information, use solid redaction rather than blur or pixelation, and verify the final exported image before sharing. Exported PNGs are flattened and do not contain editable annotation objects or the selection outline.

## License

[MIT](LICENSE).
