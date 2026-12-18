package main

// reportThemeCSS holds the colours shared by every exported HTML report. They match
// the app's paper theme, so a report prints well whatever theme the app is using.
// Keep it in step with frontend/src/lib/reportTheme.js. It must not contain a percent
// sign: it is joined into fmt format strings.
const reportThemeCSS = `
  :root {
    color-scheme: light;
    --page: #f7f5f0;
    --sheet: #ffffff;
    --soft: #f7f5f0;
    --head: #ebe8e0;
    --line: #dcd8ce;
    --ink: #1f1e1b;
    --body: #3d3b36;
    --mute: #5f5c54;
    --accent: #0f5f6b;
    --accent-dark: #0b4a54;
    --accent-soft: #dfe9e7;
    --good: #1f7a43;
    --good-soft: #e8f1ea;
    --warn: #946200;
    --warn-soft: #f7eeda;
    --bad: #b3261e;
    --bad-soft: #f8e6e3;
    --sans: "IBM Plex Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif;
    --mono: "JetBrains Mono", "Cascadia Mono", Consolas, monospace;
  }`

// reportLogoSVG is the Masar wave in the report accent colour.
const reportLogoSVG = `<svg class="logo" width="40" height="40" viewBox="13 20 74 56" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="M18 72C18 42 25 24 35 24C45 24 47 52 50 52C53 52 55 24 65 24C75 24 82 42 82 72C74 72 69 58 65 40C61 52 57 69 50 69C43 69 39 52 35 40C31 58 26 72 18 72Z" style="fill:var(--accent)"/></svg>`
