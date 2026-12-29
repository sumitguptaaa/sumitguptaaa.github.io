# sumitguptaaa.github.io

A portfolio and research notebook published with GitHub Pages. The first page opens with a short film, LOOSE. When it ends, only two things of it are left on a black page: a name in light bulbs, and a crow. A single white thread runs on from there through every page, and whatever there is to see stands on it.

## Local preview

```bash
bundle install
bundle exec jekyll serve
```

The production build is generated with:

```bash
JEKYLL_ENV=production bundle exec jekyll build --strict_front_matter
```

## How it is put together

Every drawing exists twice: in ink (`assets/ink/`, lights on) and in glowing threads (`assets/thread/`, lights off). The bulb that hangs on every page, and the loose one in the name, switch between them.

| File | What it does |
| --- | --- |
| `assets/film/` | The film with sound: `wide` for screens, `tall` for phones, each as AV1 and H.264 |
| `assets/js/core.js` | The shared clock, drawings that never hold still, the light |
| `assets/js/thread.js` | The thread: it runs through everything marked `data-run` and is drawn as one scrolls |
| `assets/js/crow.js` | The crow: it sits on anything marked `class="perch"` and follows the reader |
| `assets/js/home.js` | The film and the name in bulbs |
| `assets/js/parts.js`, `figures.js` | What stands on the thread for each project: horns, a sheet with card players, jars |
| `assets/js/doors.js` | The projects page: a door for each of the first three |
| `assets/js/stairs.js` | The about page: scrolling walks down the stairs |
| `_includes/part.html` | One project: a thing on the thread and a few words |

With reduced motion switched on in the system the film is skipped and the drawings hold still. Without JavaScript all text and links are still there.

## Publish writing

1. Copy the closest file from `_templates/` into `_posts/`.
2. Rename it to `YYYY-MM-DD-short-title.md`.
3. Complete the front matter and write the article in Markdown.
4. Preview the site locally before committing.

Posts are published at `/writing/short-title/` and automatically appear in the yearly and tag archives.

## Publish a project

1. Copy `_templates/project-page.md` into `_projects/`.
2. Use a short lowercase filename such as `project-name.md`.
3. Add a factual description, repository URL, status, and display order.
4. `scene: horns`, `scene: sheet` or `scene: jars` picks what stands next to it on the thread; without one there are only words. The first three projects get the doors on the projects page, further ones a list below.

Projects are published at `/projects/project-name/`.

## Deployment

GitHub Pages builds the `main` branch from the repository root. Merging a reviewed pull request into `main` updates the live site automatically.
