This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Swipe navigation on touch devices

On phones and tablets a painting page shows the current work in the middle and a narrow strip (about 20px) of the previous and next works at the screen edges. Swiping left or right anywhere on the page moves to the neighbor. The sequence loops: the first work's previous is the last one, and the "← / →" text links follow the same order on every device.

### How it works

- `src/SwipeStage.js` renders the three works side by side with a fixed gap and translates them with the finger. Releasing past 20% of the screen width, or with a quick flick, slides the neighbor to the center and then calls `history.push`. Shorter swipes snap back.
- The layout is rigid, so where the animation ends is exactly where the next page draws the paintings. The route change is invisible, and the incoming image keeps its DOM node (keyed by slug), so it does not reload.
- Painting sizes come from the catalogued cm dimensions until the file loads, then from the image's real aspect ratio. The stage height interpolates between the current and incoming painting during the drag.
- The gesture locks to an axis after 8px. Vertical drags scroll the page as usual and pinch zoom is left to the browser (`touch-action: pan-y pinch-zoom`).
- The works two steps away in each direction are preloaded, so the new strip is ready after a swipe.
- Touch devices are detected with `(hover: none) and (pointer: coarse)`. Those devices get the swipe stage; mouse devices keep the magnifier.

### Locked caption in portrait

On touch devices held upright (`(orientation: portrait)` added to the touch query), the page is exactly one screen tall and does not scroll. The header sits at the top, the caption (title, year, material, size) and the "← / →" links are locked to the bottom, and the painting is centered in the space between them.

- `.painting-page--locked` makes the page a flex column of height `100svh`. `svh` is the viewport with the browser toolbars showing, so the bottom links never hide behind Safari's toolbar.
- `.swipe-slot` takes the remaining height. `SwipeStage` gets `fillParent`, measures that slot with a `ResizeObserver` and sizes the paintings to fit it, minus 16px of breathing room. The slot is sized by flexbox, not by its content, so the measurement cannot loop.
- The bottom padding respects `env(safe-area-inset-bottom)` for phones with a home indicator.
- In landscape the page keeps the scrolling layout, with the caption below the painting.
- The "← / →" links (on every device) split the row into two equal halves with a gap between them. A long name is cut to one line with an ellipsis, the arrow always stays visible, and the full name shows on hover (`title`).

### Testing locally

Run `yarn start`, open a painting in Chrome DevTools device mode (any phone preset), reload so the touch media query applies, and drag horizontally. On a real phone, open `http://<your-LAN-IP>:3000/work/gut`.

## Metadata, link previews and Open Graph images

The site is a client-side React app, and link crawlers (WhatsApp, iMessage, Slack, X, Google) do not run JavaScript. To give every page its own title, description and preview image, metadata is generated as static HTML at build time.

### How it works

- `scripts/meta.js` is the single source of truth for page metadata: `<title>`, `description`, canonical URL, Open Graph, Twitter card and a `VisualArtwork` JSON-LD block for each work.
- `scripts/prerender.js` runs automatically after `react-scripts build` (see the `build` script in `package.json`). It rewrites `build/index.html` with the home metadata, writes `build/work/<slug>/index.html` for every work in `src/data/images.js`, and writes `build/sitemap.xml` with the home page and all visible works.
- nginx on the server uses `try_files $uri $uri/ /index.html`, so `/work/<slug>` is served from the prerendered directory and the React app takes over on load. Unknown routes still fall back to `index.html`.
- `public/og/<slug>.jpg` are 1200x630 preview images, one per work, plus `public/og/home.jpg` (a grid of the first six visible works). They are committed to the repo so CI never downloads source images. Each file is kept under 280 KB, which is what WhatsApp accepts.
- `Gallery.js` and `PaintingPage.js` also set `document.title` on the client so the tab title follows in-app navigation.
- `public/index.html` carries the home metadata as a default for `yarn start`; the prerender step replaces it in production builds.

### Adding a new work

1. Add the entry to `src/data/images.js` and upload the large image to S3 as usual.
2. Run `yarn og-images` (requires ImageMagick 7, `brew install imagemagick`). It downloads missing source images into `.cache/og-src/` (gitignored), generates only the preview images that do not exist yet, and skips the rest. Use `node scripts/og-images.js --force` to regenerate everything, including `home.jpg`.
3. Commit the new file in `public/og/`. The prerendered page and the sitemap entry are produced by `yarn build` on deploy. A work without an OG image falls back to `home.jpg`.

### Testing locally

```sh
yarn build
sed 's/></>\n</g' build/work/milagre/index.html | grep -E 'og:|twitter:|<title'
cat build/sitemap.xml
```

To check what a crawler sees in production, use the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) or `curl -L https://gustavosaiani.art.br/work/milagre | grep og:image`. WhatsApp caches previews per URL, so a changed image may need a new URL or a cache refresh in the debugger.

### Scripts

| Script | What it does |
| --- | --- |
| `yarn build` | Production build, then prerender per-route HTML and the sitemap |
| `yarn og-images` | Generate missing Open Graph images into `public/og/` |
| `node scripts/og-images.js --force` | Regenerate all Open Graph images |

No new environment variables are required.

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.<br>
Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

The page will reload if you make edits.<br>
You will also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.<br>
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.<br>
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.<br>
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can’t go back!**

If you aren’t satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (Webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you’re on your own.

You don’t have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn’t feel obligated to use this feature. However we understand that this tool wouldn’t be useful if you couldn’t customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: https://facebook.github.io/create-react-app/docs/code-splitting

### Analyzing the Bundle Size

This section has moved here: https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size

### Making a Progressive Web App

This section has moved here: https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app

### Advanced Configuration

This section has moved here: https://facebook.github.io/create-react-app/docs/advanced-configuration

### Deployment

This section has moved here: https://facebook.github.io/create-react-app/docs/deployment

### `npm run build` fails to minify

This section has moved here: https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify
