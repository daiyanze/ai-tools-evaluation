# Chrome Web Store new-term scanner

This repository does one thing: every day it scans the Chrome Web Store for search terms that just appeared (a new product, feature or trend) where page 1 of the store search has no relevant extension with 10,000+ users yet.

- Code and details: [`scanner/cws-new-terms/`](scanner/cws-new-terms/README.md)
- Schedule: [`.github/workflows/cws-new-terms.yml`](.github/workflows/cws-new-terms.yml) runs daily at 07:30 JST and can be started by hand from the Actions tab.
- Results: each run shows the top 30 terms on its run page and attaches `report.csv` as an artifact for 30 days.
- Cloudflare: the same scan also runs as a Python Workflow on Cloudflare Workers, with results on a password-protected page. See [`scanner/cws-new-terms/worker/`](scanner/cws-new-terms/worker/README.md).
