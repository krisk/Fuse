---
title: Getting Started
description: Install Fuse.js via npm, yarn, or CDN. Quick start guide with code examples, build variants, and import paths for ES modules and CommonJS.
---

# Getting Started

## Installation

::: code-group

```sh [npm]
npm install fuse.js
```

```sh [pnpm]
pnpm add fuse.js
```

```sh [yarn]
yarn add fuse.js
```

```sh [bun]
bun add fuse.js
```

:::

#### Importing

::: code-group

```js [ESM]
import Fuse from 'fuse.js'
```

```js [CJS]
const Fuse = require('fuse.js')
```

:::

#### CDN

Fuse.js ships as an ES module, so load it from a `<script type="module">`. A classic `<script src="...">` tag won't work: there's no build that defines a global `Fuse`.

```html
<script type="module">
  import Fuse from 'https://cdn.jsdelivr.net/npm/fuse.js@7.5.0/dist/fuse.mjs'
</script>
```

Also available on [unpkg](https://unpkg.com/fuse.js).

#### Deno

```typescript
// @deno-types="https://deno.land/x/fuse@v7.5.0/dist/fuse.d.ts"
import Fuse from 'https://deno.land/x/fuse@v7.5.0/dist/fuse.min.mjs'
```

## Quick Start

```js
import Fuse from 'fuse.js'

const books = [
  { title: "Old Man's War", author: 'John Scalzi' },
  { title: 'The Lock Artist', author: 'Steve Hamilton' }
]

const fuse = new Fuse(books, {
  keys: ['title', 'author']
})

const results = fuse.search('jon')
// [
//   { item: { title: "Old Man's War", author: "John Scalzi" }, refIndex: 0 },
//   { item: { title: "The Lock Artist", author: "Steve Hamilton" }, refIndex: 1 }
// ]
```

Fuse.js searches the `keys` you specify and returns results ranked by relevance. A score of `0` is a perfect match; `1` is a complete mismatch.

## Builds

Fuse.js ships two builds:

| Build | Includes | Gzip |
|-------|----------|------|
| **Full** | Fuzzy + extended + logical + token search | ~8.6 kB |
| **Basic** | Fuzzy search only | ~6.8 kB |

Import paths:

```js
// Full build (default)
import Fuse from 'fuse.js'

// Basic build
import Fuse from 'fuse.js/basic'

// Minified variants
import Fuse from 'fuse.js/min'
import Fuse from 'fuse.js/min-basic'
```

Build files in `dist/`:

| | CommonJS | ES Module |
|---|---|---|
| **Full** | fuse.cjs | fuse.mjs |
| **Basic** | fuse.basic.cjs | fuse.basic.mjs |
| **Full (min)** | fuse.min.cjs | fuse.min.mjs |
| **Basic (min)** | fuse.basic.min.cjs | fuse.basic.min.mjs |

The basic build leaves out extended search, logical queries and token search to save size; using them there throws an error such as `Extended search is not available`. If you need any of them, use the full build.
