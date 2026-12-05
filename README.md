English | [日本語](README.ja.md)

# astro-notion-blog

[![GitHub stars](https://img.shields.io/github/stars/otoyo/astro-notion-blog)](https://github.com/otoyo/astro-notion-blog/stargazers)
[![GitHub license](https://img.shields.io/github/license/otoyo/astro-notion-blog)](https://github.com/otoyo/astro-notion-blog/blob/main/LICENSE)
[![GitHub sponsors](https://img.shields.io/static/v1?label=Sponsor&message=%E2%9D%A4&logo=GitHub&color=%23fe8e86)](https://github.com/sponsors/otoyo)

<img src="https://user-images.githubusercontent.com/1063435/213838069-c9654c32-ec9b-4e82-a3b5-2acbd665b16a.png" width="480">

astro-notion-blog enables you to create a blog using [Notion](https://www.notion.so/) and generates it statically, resulting in lightning-fast page views.

- :rocket: **Blazing fast** page views
- :pencil: With the ability to write blog content in **Notion**
- :hammer_and_wrench: **Customize** your site's appearance to your liking
- :white_check_mark: Take advantage of **the official Notion APIs**

## :camera_flash: Screenshots

### PC

<img src="https://github.com/otoyo/astro-notion-blog/assets/1063435/967bbc23-014c-427d-b6cd-02c41822fb45" width="600">

### Smartphone

<img src="https://github.com/otoyo/astro-notion-blog/assets/1063435/bf1add06-1f1c-42ca-88c9-decb8c0dcf8f" width="300">

## :globe_with_meridians: Demo

[https://astro-notion-blog.pages.dev](https://astro-notion-blog.pages.dev)

## :motor_scooter: Quick Start

### Requirements

- [Notion](https://www.notion.so/)
- [Cloudflare Pages](https://pages.cloudflare.com/)
- Git

### Steps

1. If you enjoy using this repo, **don't forget to give it a star!** :wink:
   - This is very motivating!
2. Simply duplicate [the blog template](https://otoyo.notion.site/e2c5fa2e8660452988d6137ba57fd974?v=abe305cd8b3d467285e91a2a85f4d8de) into your Notion workspace.
3. Once you've duplicated the page (database), customize it to your liking by changing the icon, title, and description.

<img src="https://user-images.githubusercontent.com/1063435/223611374-86d7172c-9cda-477b-b8a3-dc724fa7ccf4.png" width="600">

4. For future reference, identify the `DATABASE_ID` by noting the portion of the duplicated page (database) URL that appears as https://notion.so/your-account/<HERE>?v=xxxx.

<img src="https://user-images.githubusercontent.com/1063435/213966685-3a2afed2-45c0-4ea5-8070-e634d8d648de.png" width="260">

<img src="https://user-images.githubusercontent.com/1063435/213966888-c3f1f741-62ac-42f3-9af2-94ab375b5676.png" width="600">

5. [Create an integration](https://developers.notion.com/docs/create-a-notion-integration#step-1-create-an-integration) and note "Internal Integration Token" as `NOTION_API_SECRET`
6. To integrate your application with Notion, [share a database with your integration](https://developers.notion.com/docs/create-a-notion-integration#step-2-share-a-database-with-your-integration).
7. To make a copy of this repository in your own account, fork it by clicking on the 'Fork' button in the top-right corner of the repository page.
8. Go to [Cloudflare Pages](https://pages.cloudflare.com/) and sign in
9. Create new project with "Connect to Git" with your forked repository `<your-account>/astro-notion-blog`, then click "Begin setup"
10. In "Build settings" section,
    1. Select "Astro" as "Framework preset"
    2. Open "Environment Variables (advanced)" and set `NODE_VERSION`, `NOTION_API_SECRET` and `DATABASE_ID`
       - `NODE_VERSION` is `24.16.0` or higher
       - [How to deploy a site with Git](https://docs.astro.build/en/guides/deploy/cloudflare/#how-to-deploy-a-site-with-git) is helpful

<img src="https://user-images.githubusercontent.com/1063435/213967061-06f488fe-0b42-40a5-8f19-ac441f0168ff.png" width="400">

<img src="https://github.com/otoyo/astro-notion-blog/assets/1063435/bc1ceef1-d67a-490b-b465-34af1b0f8010" width="600">

11. After clicking the 'Save and Deploy' button, your Notion Blog will be published once the deployment process is complete.

Please note that the astro-notion-blog requires manual deployment every time you publish a new post or make updates. You can deploy manually from the Cloudflare Pages dashboard or set up a scheduled deploy using CI tools such as GitHub Actions.

## :hammer_and_pick: How to customize

### Additional requirements

- Node.js 24.16.0 or higher and pnpm 12.26.0

### Steps

1. To set your secrets as environment variables, run the following commands in your terminal:

```sh
export NOTION_API_SECRET=<YOUR_NOTION_API_SECRET>
export DATABASE_ID=<YOUR_DATABASE_ID>
```

2. Install dependencies and start local server

```sh
npm install --global pnpm@12.26.0
pnpm install --frozen-lockfile
pnpm run dev
```

3. Open [http://localhost:3000](http://localhost:3000) in your browser
4. Press `Ctrl+C` in the terminal to stop

### Reading theme

- The dark theme, responsive layout, and reduced-motion-aware smooth anchor scrolling live in `src/layouts/Layout.astro`. The homepage and posts share one centered reading column beside the side categories.
- Posts use 18px body text with larger paragraph gaps. Related and recent posts appear below the content.
- The side category menu shows its full list on first visit, remembers subsequent open/closed choices locally, and underlines the active tag without a coloured overlay.
- Posts with four or more top-level headings get a compact, collapsed automatic table of contents unless a Notion TOC is already present. Authored TOCs keep their existing placement. Long posts retain the floating **Contents** menu; repeated heading names use distinct anchors. Every post also has a **Back to top** link that appears after scrolling past the article start.
- Code highlighting reuses the bundled [Prism Tomorrow Night theme](https://prismjs.com/); code blocks scroll independently on narrow screens.
- `src/styles/notion-color.css` maps Notion text colours, highlights, and tags to dark-mode colours. Continue writing and publishing in Notion as before.
- Lucide's Astro icons inherit the theme colours for attachments and page-link indicators. File links, bookmark cards, checklists, and table headers use the same readable dark palette.
- The animated header uses Gen V pixel-art Oshawott from [PokéAPI Sprites](https://github.com/PokeAPI/sprites/tree/master/sprites/pokemon/versions/generation-v/black-white/animated). The face-crop favicon has an explicit PNG link and ICO fallback, both derived from the same sprite. Pokémon imagery © The Pokémon Company.
- Pushing to `main`, manually running **Publish blog to Pages**, or the weekly schedule runs `.github/workflows/pages.yml`. It uses Node.js 24, pnpm 12.26.0 (from `package.json`) with the committed lockfile, and the existing `NOTION_API_SECRET` and `DATABASE_ID` repository secrets. The build uploads one Pages artifact; the separate deployment job publishes it to the existing `github-pages` environment.
- The app uses Astro 7 and the current Notion data-source API. `DATABASE_ID` still identifies the database; the integration discovers its first data source without another secret.
- Sitemap generation uses the official Astro integration (`/sitemap-index.xml`), not a crawl of the previous live site. Math uses bundled KaTeX styles; diagrams use Mermaid's current rendering API.
- `pnpm run cache:fetch` checks fresh published-page edit times, reuses unchanged block files in `tmp/`, refreshes edited and synced content, and removes unpublished pages. `pnpm run cache:purge` discards local block files.
- Native dependency build permissions and the security update for the native installer's archive library are recorded in `pnpm-workspace.yaml`. `pnpm run lint` uses ESLint's flat configuration.
- Actions restores both `.cache/` and `tmp/`, then runs `cache:fetch` before every build. Bookmark HTML uses HTTP freshness and revalidation via `make-fetch-happen`; processed assets use ETag/Last-Modified revalidation and integrity-checked `cacache` storage. `no-store` responses are not retained.
- Raw Notion block requests and duplicate downloads/previews share in-flight promises within a build. Unchanged page attachments can reuse verified processed bytes after signed URLs expire. A missing or damaged cache refreshes from Notion or fails the build rather than silently publishing stale content.

### For more information

See [wiki](https://github.com/otoyo/astro-notion-blog/wiki).

## :lady_beetle: Bug reports & feature requests

To report an issue, please create a new Issue. You can use **either English or Japanese** to describe the issue. :wink:

## :two_hearts: Sponsorship

If you like astro-notion-blog, sponsor me so that I can keep on developing software. Thank you.

[![GitHub sponsors](https://img.shields.io/static/v1?label=Sponsor&message=%E2%9D%A4&logo=GitHub&color=%23fe8e86)](https://github.com/sponsors/otoyo)

---

astro-notion-blog is based [otoyo/notion-blog](https://github.com/otoyo/notion-blog)
# vicevirus.github.io
# vicevirus.github.io
