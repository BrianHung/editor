<p align="center">
  <img src="docs/logo.svg" alt="Tern" width="120">
</p>

# Tern

[![CI](https://github.com/example/tern/actions/workflows/ci.yml/badge.svg)](https://github.com/example/tern/actions) [![npm](https://img.shields.io/npm/v/tern.svg)](https://www.npmjs.com/package/tern)

Tern is a tiny task runner. It reads a `tern.toml`, works out what depends on what,
and runs each task once, in parallel where it can.

> [!NOTE]
> Tern needs Node.js 20 or later.

## Contents

- [Install](#install)
- [Usage](#usage)
  - [Watching](#watching)
- [License](#license)

## Install

```sh
npm install --save-dev tern
```

## Usage

1. Write a `tern.toml`:

   ```toml
   [tasks.build]
   run = "tsc -b"
   deps = ["lint"]
   ```

2. Run `npx tern build`.

| Flag | Default | What it does |
| :--- | :---: | ---: |
| `--jobs` | CPUs | How many tasks run at once |
| `--watch` | off | Runs again when a file changes |
| `--dry-run` | off | Prints the plan, \| and runs nothing |

### Watching

With `--watch`, Tern keeps going after the first run. Press <kbd>q</kbd> to stop.

Roadmap:

- [x] Parallel tasks
- [x] Caching
- [ ] Remote cache
  - [ ] S3

***

Made with care. See https://example.com/tern for the docs, and the ~~old~~ new [changelog](CHANGELOG.md).

<!-- badges end -->

## License

MIT © Tern contributors
