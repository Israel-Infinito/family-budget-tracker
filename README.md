# Family Budget Tracker

A personal finance tracker built as a clean, maintainable web app. The UI is organized into reusable sections for income, expenses, savings, investments, and monthly trend charts.

## Project structure

- index.html — main entry page
- src/css/styles.css — app styling
- src/js/app.js — application logic and data handling

## Run locally

Open index.html in a browser, or serve the folder with a simple static server:

```bash
python -m http.server 8000
```

Then visit http://localhost:8000.

## Features

- Track monthly income, expenses, savings, and investments
- Save data in the browser with localStorage
- View progress bars and 6-month trend charts
- Export the current month as CSV
