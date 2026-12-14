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

Eleven articles in `content/blog/` are published as HTML in `blog/`. The remaining 13 are complete drafts. To publish one:

1. Review its Markdown source and change `status: draft` to `status: published`.
2. Add the publication date.
3. Create the corresponding HTML page using an existing article page as the template.
4. Add its card to `blog/index.html`.
5. Add it to `rss.xml` and `sitemap.xml`.
6. Check navigation, metadata, and responsive layout before deployment.

The site is intentionally dependency-free and can be hosted directly with GitHub Pages.

## Beta application

`beta.html` is the dedicated beta application page. All beta-request calls to action point to it, with relative paths appropriate to each page. It collects contact details, evaluation goals, DITA background, team/timing preferences and setup needs. Additional content/publishing details are optional; no content uploads or credentials are collected.

The static page uses `assets/beta-signup.css`, `assets/beta-signup.js` and `assets/beta-config.js`. Server-side schema, private GitHub storage, owner email delivery, tests and infrastructure are in `services/beta-intake/`. The public config contains only the HTTPS endpoint and an enabled flag, never credentials. Submission must stay disabled until private storage and mail delivery have passed an actual end-to-end verification. Existing beta links must not be published pointing to an unfinished service.

The beta page deliberately omits production analytics and keeps entered applicant details out of local/session storage. Account approval, Cognito invitation, permissions and evaluation assignment remain manual steps; form interests do not grant access. See the intake service README for credential setup, deployment, privacy handling, delivery retries and rollback boundaries.

## Contextual videos

Seven pages include a relevant ForgeDITA YouTube video within their explanation: Home, Architecture (semantic registry), Oxygen workflows, dependency graph, publishing drift, content portability, and immutable toolchain bundles. Each placement includes an introduction, duration, takeaway and direct YouTube link. Video explanations supplement rather than replace the status and conformance boundaries.

`assets/contextual-video.css` and `assets/contextual-video.js` provide the shared player facade. Official poster images and the attributed Lucide play icon are stored in `assets/videos/`. YouTube is contacted only after the visitor selects a video; the privacy-enhanced iframe disables autoplay and requests captions. Text and the direct link remain usable without JavaScript.

When changing a placement, keep the video ID, title, duration, poster and fallback URL consistent. Check the new section at 320, 390, 768 and 1366 pixels, including keyboard activation, visible focus and the no-JavaScript link. Preserve the player's minimum 200-by-200-pixel viewport. Caption availability or accuracy and actual playback need separate verification; a successful facade check does not prove either.
