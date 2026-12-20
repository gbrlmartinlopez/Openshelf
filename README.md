# OpenShelf

**Find and compare open-source desktop apps for Windows, macOS and Linux.**

🌐 **Live site:** [openshelf.live](https://openshelf.live) · [Browse apps](https://openshelf.live/browse) · [Example listing: OBS Studio](https://openshelf.live/app/obs-studio) · [How scores work](https://openshelf.live/trust)

OpenShelf is a searchable directory of open-source apps found on GitHub. For each app it shows signals such as recent releases, maintenance activity and published checksums, then links to the original project for the download. OpenShelf never rehosts installers.

---

## Features

- **Discover**: search by name or browse the catalog and curated collections.
- **Compare**: look up open-source alternatives to well-known paid software (for example, [alternatives to Photoshop](https://openshelf.live/alternatives/photoshop)).
- **Evaluate**: each score shows the signals behind it. A score is a guide only. It is not a security audit or a guarantee.
- **Download upstream**: every download link goes to the app's official project page.

## How it works

| Part | What it does |
|---|---|
| `crawler/` | Collects app data from GitHub and package directories |
| `seed/` | The starting list of apps the crawler tracks |
| `site/` | The static front end (search, listings, collections) |
| `hosting/` | Vercel configuration and the server-side page renderer |
| `.github/workflows/` | Rebuilds the catalog every day and deploys the site |

The catalog refreshes daily and is served through GitHub Pages and Vercel. The [maintainer guide](docs/maintainer-guide.md) covers the crawler, scoring, deployment and local setup.

## Contributing

Feedback is welcome. The quickest way to help is the **[five-minute contributor task](https://github.com/gbrlmartinlopez-08080808/Openshelf/issues/1)**: pick an app you know, check where its download link leads, and report anything missing or confusing. Missing apps, broken links and misleading scores are all useful [issues](https://github.com/gbrlmartinlopez-08080808/Openshelf/issues).

## Development notes

I designed and directed this project. Parts of the code were written with the help of AI coding assistants (Claude), and those commits show "Claude" as a co-author. I reviewed, tested and deployed all of the code.

## License

Released under the [MIT License](LICENSE).

## Author

**Gabriel** · [@gbrlmartinlopez-08080808](https://github.com/gbrlmartinlopez-08080808)
