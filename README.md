# ForgeDITA Website

This repository contains the static website for [forgedita.com](https://www.forgedita.com).

## Site structure

- `index.html`: product landing page
- `architecture.html`, `conformance.html`, `status.html`, `about.html`: product evidence and project context
- `blog/`: published article pages and the blog index
- `content/blog/`: Markdown source for the 24-article editorial plan
- `*-alternative.html`: comparison and evaluation pages
- `rss.xml`, `sitemap.xml`, `robots.txt`: discovery files
- `styles.css`: shared site styling

## Preview locally

From the repository root, run:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Publishing an article

Seven articles in `content/blog/` are published as HTML in `blog/`. The remaining 17 are complete drafts. To publish one:

1. Review its Markdown source and change `status: draft` to `status: published`.
2. Add the publication date.
3. Create the corresponding HTML page using an existing article page as the template.
4. Add its card to `blog/index.html`.
5. Add it to `rss.xml` and `sitemap.xml`.
6. Check navigation, metadata, and responsive layout before deployment.

The site is intentionally dependency-free and can be hosted directly with GitHub Pages.

## Contextual videos

Seven pages include a relevant ForgeDITA YouTube video within their explanation: Home, Architecture (semantic registry), Oxygen workflows, dependency graph, publishing drift, content portability, and immutable toolchain bundles. Each placement includes an introduction, duration, takeaway and direct YouTube link. Video explanations supplement rather than replace the status and conformance boundaries.

`assets/contextual-video.css` and `assets/contextual-video.js` provide the shared player facade. Official poster images and the attributed Lucide play icon are stored in `assets/videos/`. YouTube is contacted only after the visitor selects a video; the privacy-enhanced iframe disables autoplay and requests captions. Text and the direct link remain usable without JavaScript.

When changing a placement, keep the video ID, title, duration, poster and fallback URL consistent. Check the new section at 320, 390, 768 and 1366 pixels, including keyboard activation, visible focus and the no-JavaScript link. Preserve the player's minimum 200-by-200-pixel viewport. Caption availability or accuracy and actual playback need separate verification; a successful facade check does not prove either.
