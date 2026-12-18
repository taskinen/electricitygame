# 50 Hz

A browser game about running the electricity grid of a small Finnish-style
town. Weather and the time of day change what people consume and what the
wind and the sun give. You switch and adjust the power plants, the battery and
a few flexible loads so that production equals consumption and the grid
frequency stays at 50 hertz.

Play it at <https://taskinen.github.io/electricitygame/>.

- Twelve levels, each adding a plant or a tool, and an endless mode after them.
- Works on desktop and phone, in light and dark mode, in English and Finnish
  (chosen from the browser language; both can be changed in the settings).
- Can be installed to the home screen and played offline after the first visit.
- No accounts, no tracking, no network calls while playing. Progress is saved
  in the browser.

## How it works

Production below consumption pulls the frequency down, and too much pushes it
up. A small reserve absorbs differences of about three percent. Beyond that:

- below 49.5 Hz customers are disconnected one feeder at a time, hospital last;
- above 50.5 Hz protection disconnects power plants;
- far outside those limits the whole grid goes dark and the level is lost.

Each level shows three goals. The first one passes the level and earns a star;
the other two are worth a star each.

## Development

Node 26 and npm.

```sh
npm install
npm run dev      # development server
npm run check    # lint, format check and type check
npm test         # unit tests, including an autopilot that plays every level
npm run build    # production build in dist/
npm run preview  # serve the production build
npm run tune     # print the autopilot's results per level, for balancing
```

The simulation in `src/sim/` is plain TypeScript without any browser
dependencies; the interface in `src/ui/` draws its state. There is no game
engine and no runtime dependency: the scene is one SVG, the charts are drawn on
a canvas, and the rest is HTML and CSS.

A push to `main` runs the checks and publishes the build to GitHub Pages
(`.github/workflows/deploy.yml`).

`AGENTS.md` describes the structure and the conventions in more detail.
