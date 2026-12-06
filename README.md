# JD-to-Scorecard Builder

Turn a messy hiring-manager brief into an aligned, weighted screening scorecard, then compare up to three candidates consistently.

1. **Brief**: paste a raw Slack message or email (or load a sample).
2. **Weighted Scorecard**: an elevated job description, Must-Haves and Nice-to-Haves with 1 to 5 rubrics, editable weights that total 100%, then lock it.
3. **Candidate Evaluation**: paste 1 to 3 resumes, get a side-by-side comparison with weighted scores out of 100 and a Strong Match / Partial Match / Pass recommendation.

## Two engines

- **Claude**: used when the page is opened from its shared Claude link on claude.ai (the page uses the runtime's `sample` capability, on the viewer's own account).
- **Demo engine**: a built-in keyword matcher, clearly labelled "not AI". It is what runs on any other host, including this static site, and offline. It has built-in templates for growth and performance marketing, enterprise B2B sales and backend engineering roles.

## Run it

It is a static site with no build step and no dependencies. Open `index.html` in a browser, or serve the folder with any static host.

`JD-Scorecard-Builder.html` is the same app in one self-contained file. Regenerate it after editing the sources:

```
ruby build.rb
```

## Files

`index.html`, `styles.css`, `util.js`, `samples.js` (fictional sample briefs and resumes), `engine.js` (Demo engine), `ai.js` (Claude and engine switch), `app.js` (UI).
