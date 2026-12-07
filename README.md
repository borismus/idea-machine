# idea-machine

The companion site for the blog post "When the idea machine runs dry" on [smus.com](https://smus.com).

- `viewer/`: the replay viewer. One run of the idea machine at a time, step by step: propose and judge, sort into
  families, the grid, what each arm finds after the pile stops, and the final families, each with a picture and
  Codex's judgement of its ideas. It reads
  `runs/index.json` and `runs/<key>.json`, with pictures in `runs/<key>-pictures/`.
- `quiz/`: the reader quiz. Pick the ideas you'd want from twelve, then see where each came from.
- `index.html` sends visitors to `viewer/`.

Eight runs, the eight briefs in the post's results: an electric foiling boat, a hose sprinkler toy, a portable drum
kit, a soil dryness meter, an energy-to-heat demo, a book highlighter, a hairbrush and a desk posture reminder. Requests
from other people (the drum kit, the soil meter and the hairbrush) are paraphrased.

Served as a static site (GitHub Pages, from the repo root).
