# idea-machine

The companion site for the blog post "When the idea machine runs dry" on [smus.com](https://smus.com).

- `viewer/`: the replay viewer. One run of the invention machine at a time, step by step: generate, judge, sort into
  families, the grid, and what each arm finds after the pile slows down, with pictures of the good families. It reads
  `runs/index.json` and `runs/<key>.json`, with pictures in `runs/<key>-pictures/`.
- `quiz/`: the reader quiz. Pick the ideas you'd want from twelve, then see where each came from.
- `index.html` sends visitors to `viewer/`.

Three runs: an electric foiling boat, a hose sprinkler toy and a portable drum kit (the request paraphrased).

Served as a static site (GitHub Pages, from the repo root).
