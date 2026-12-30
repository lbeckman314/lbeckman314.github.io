# Powers of ten

One continuous zoom, from a rooftop to the edge of the observable universe
(about 24 powers of ten), drawn from public data. A prototype, kept apart from
the site so that it can move to its own repository.

```sh
npm install
npm run data:fetch   # about 1 minute, then about 8 for Gaia, whose server is slow
npm run data:build   # writes public/data/ (19 MB, not in git)
npm run dev
```

`npm test` checks the maths. `npm run build && npm run check` drives the built
app in a browser. `node scripts/shots.mjs shots at213 chart-at213` takes pictures.

The **Time** button adds a timeline. Whatever sent its light at the chosen
moment, and is seen from Earth now, lights up; satellites and exoplanets appear
in the year they were launched or found.

## How it works

- `src/space.ts` holds every position in metres, in double precision, and the
  camera path. Each frame, each layer is shifted so the camera is at zero and
  scaled so the view distance is 1. The GPU never sees a number it can't hold.
- `src/layers.ts` draws. Layers are painted far to near, so no depth buffer has
  to span the universe. `Exposure` keeps crowded star fields from burning out.
- `scripts/build.mjs` bakes the ground: 12 nested levels, each blended into the
  next in colour and height so there are no seams.
- `src/time.ts` turns time into distance (Planck 2018 cosmology) and paces the
  ruler. `src/moments.ts` holds the captioned moments and says when there is
  nothing to show.
- `src/stops.ts` is the captions. Each says whether it shows something measured,
  inferred or modelled.

## Versions

The address picks the version, e.g. `#chart-square-model-at213`. `at213` means
a view distance of 10^21.3 metres. Add `then550` to turn time on. The words are listed in `src/options.ts`.

## Known limits

- Starting places are fixed: three in the US, where aerial imagery is public domain.
- Satellite orbits are a snapshot and go stale over weeks. Refetch to update.
- Galaxy distances past about 11 Mpc come from redshift alone, so clusters
  smear into streaks pointing at us.
- Past satellites have real launch dates, heights and tilts, taken from their last
  known orbit. Which way each orbit faced is not recorded, so it is invented.
- The timeline shows light arriving now. It does not move stars or galaxies, or
  shrink the universe, as you go back.
- The spiral arms are drawn beyond the range Reid et al. fitted, to close the disc.
- Precession and the flattening of the Earth are ignored.

Credits and licences are in `src/sources.ts` and the app's Sources panel.
