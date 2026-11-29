# Modern interface review shots

Screenshots of the modern layout for review. `compare-*.png` is a before and
after sheet, `after/` is the current dark build, `light/` is the same build with
the Light theme.

## Rebuild

The app runs from the production bundle, so build first. Then run the capture
script against a throwaway profile.

```sh
npx cross-env NODE_ENV=production vite build
node scripts/modern-screenshots.mjs docs/modern-ui/review/after
node scripts/modern-screenshots.mjs docs/modern-ui/review/light --light
```

The second run reuses the profile from the first, so the setup popup does not
appear again. Add `--reuse` to keep the profile between runs, `--width` and
`--height` to change the emulated viewport, and `--theme=<name>` to pick a theme
during the first run.

The script completes first-run setup, switches to the modern interface, opens the
example show through quick search, and captures the settings, show, edit and live
screens. On a machine with more than one display it also picks the first output
screen so the live shot shows the on-air state.

## Notes

- Screenshots use an emulated viewport, not the real window bounds, so they stay
  the same size regardless of the screen the app runs on.
- The profile lives in `/tmp/freeshow-screenshot-profile`. Delete it to start
  from a clean install.
- `index.txt` in each folder lists the captured frames.

A full `npm run build` rewrites `public/index.html` to point at the production
bundle. Run `git checkout -- public/index.html` before committing if you only
built to take screenshots.
