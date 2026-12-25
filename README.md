# mdpub

Turn a local markdown file into a nice web page on your own domain, with one command.

```console
$ mdpub essay.md
✓ Published The Quiet Art of Shipping Words · 1 asset, 1 uploaded
  Uploaded ~/essays/photo.jpg
  https://docs.example.com/essay-k3m9p  (copied)
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img alt="A published page with a large title, an author line, and a table of contents on the left" src="docs/screenshot-light.png">
</picture>

Use it when you've written something in a plain file and want to send it to someone, without asking them to open a markdown editor or sign in to anything. mdpub gives the file a link. Edit the file, run the same command again, and the link shows the new version.

It has two parts: a small command-line tool on your computer, and a website that runs on your own Cloudflare account.

## What you get

- **Easy reading.** Good typography, light and dark themes, adjustable text size, and a table of contents for longer pieces.
- **Images that just work.** Local images are uploaded with the page, and so are linked files from the same folder.
- **Live preview.** `mdpub watch` updates the page in your browser each time you save.
- **HTML too.** Publish an `.html` file and it is served as you wrote it.
- **Unlisted by default.** Links end in random characters, and pages ask search engines not to index them.

> [!IMPORTANT]
> Unlisted is not private. Anyone who has a link can read the page and download its markdown source.

## Set it up

You need [Bun](https://bun.sh) and a [Cloudflare](https://dash.cloudflare.com/sign-up) account with R2 storage turned on.

**1. Get the code and sign in to Cloudflare**

```sh
git clone https://github.com/Justinabox/mdpub.git
cd mdpub
bun install
bunx wrangler login
```

**2. Create the storage bucket and deploy the site**

```sh
bunx wrangler r2 bucket create mdpub
bun run deploy --domain docs.example.com
```

The domain has to be on your Cloudflare account. If you don't have one, leave out `--domain` and the site goes to a free `workers.dev` address.

**3. Choose a publish token**

This is the password that lets you, and nobody else, publish. Generate one, keep a copy, and paste it when Wrangler asks:

```sh
openssl rand -hex 32
bunx wrangler secret put PUBLISH_TOKEN
```

**4. Install the command and log in**

```sh
bun link
mdpub login --endpoint https://docs.example.com
```

It asks for the token from step 3.

Now try `mdpub README.md`.

## Use it

| Command | What it does |
| --- | --- |
| `mdpub <file>` | Publish a file, or update it, and copy the link |
| `mdpub watch <file>` | Publish again on every save, with a live view in the browser |
| `mdpub ls` | List everything you've published |
| `mdpub open <file>` | Open a published page |
| `mdpub rm <file>` | Take a page down and delete its images |

Add `--slug my-essay` to choose the link yourself, or `--open` to open the page after publishing.

mdpub names every file it uploads. Hidden files, and files outside the document's folder that aren't images, video or audio, are skipped unless you add `--all-files`. The same goes for links to your other published pages.

> [!WARNING]
> Read a file from someone else before you publish it. Anything it refers to in its own folder is uploaded too, and any HTML or scripts inside it will run on your domain.

mdpub remembers which link belongs to which file by the file's location. If you move or rename a file, pass `--slug` once to keep its old link.

## Writing

Everything you'd expect from GitHub's markdown works: tables, task lists, footnotes, and callouts such as `> [!NOTE]`. You can also use [Mermaid](https://mermaid.js.org) diagrams and raw HTML.

Line breaks stay where you put them. A first `# Heading` becomes the page title. To label a code block with a file name, write ` ```ts title="server.ts" `.

For more control, start the file with any of these settings:

```yaml
---
title: A different title
subtitle: Shown under the title and in link previews
author: Ada
date: 2026-10-23
cover: https://example.com/cover.jpg   # header image, also used in link previews
lang: zh          # the page's language
index: true       # let search engines find this page
breaks: false     # ignore single line breaks, for text wrapped at a fixed width
---
```

## How it works

The command-line tool ([`cli/mdpub.ts`](cli/mdpub.ts)) finds the local files a document refers to, uploads them, and sends the markdown to the site. The site is a [Nuxt](https://nuxt.com) app running on Cloudflare Workers. It renders the page once, stores it in R2, and serves it from there.

To work on the site itself:

```sh
cp .dev.vars.example .dev.vars
bun run dev
mdpub login dev-token --endpoint http://localhost:8787
```

Local pages are kept on your machine, separate from your real site. When you're done, log in again with your real token and address.

If you change how markdown is rendered in [`server/utils/render.ts`](server/utils/render.ts), increase `RENDER_VERSION` in the same file. Existing pages then update the next time someone opens them.

## Good to know

- mdpub is built and used on macOS. It should run on Linux, but I haven't tested it there, and the link isn't copied to the clipboard automatically.
- Pages load their fonts from Google Fonts, and Mermaid from jsDelivr when a page has a diagram.

## License

[MIT](LICENSE)
