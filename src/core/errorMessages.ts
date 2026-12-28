export const EXTENDED_SEARCH_UNAVAILABLE = 'Extended search is not available'

export const LOGICAL_SEARCH_UNAVAILABLE = 'Logical search is not available'

export const TOKEN_SEARCH_UNAVAILABLE = 'Token search is not available'

export const INCORRECT_INDEX_TYPE = "Incorrect 'index' type"

export const INVALID_INDEX_RECORD =
  'Invalid index record: document indexes, field keys and array positions must be non-negative integers below 2^31'

export const INVALID_SERIALIZED_INDEX = (detail: string): string =>
  `Invalid serialized index: ${detail}`

export const UNSUPPORTED_INDEX_VERSION = (version: unknown): string =>
  `Unsupported serialized index version: ${String(version)} (this version of Fuse.js reads version 1)`

export const INVALID_DOC_INDEX =
  'Invalid doc index: must be a non-negative integer within the bounds of the docs array'

export const LOGICAL_SEARCH_INVALID_QUERY_FOR_KEY = (key: string): string =>
  `Invalid value for key ${key}`

// ── Object ("MongoDB-style") query syntax ──────────────────────────

export const UNKNOWN_QUERY_OPERATOR = (op: string): string =>
  `Unknown query operator '${op}'`

export const EMPTY_QUERY_VALUE = (op: string, key: string): string =>
  `Empty value for operator '${op}' on key '${key}'`

export const INVALID_FIELD_QUERY = (key: string, reason: string): string =>
  `Invalid field query for key '${key}': ${reason}`

export const OBJECT_QUERY_UNAVAILABLE =
  'Object query syntax is not available in this build'

export const PATTERN_LENGTH_TOO_LARGE = (max: number): string =>
  `Pattern length exceeds max of ${max}.`

export const MISSING_KEY_PROPERTY = (name: string): string =>
  `Missing ${name} property in key`

export const INVALID_KEY_WEIGHT_VALUE = (key: string): string =>
  `Property 'weight' in key '${key}' must be a finite positive number`

export const FUSE_WORKER_UNSUPPORTED_FN_OPTION = (option: string): string =>
  `FuseWorker does not support function-valued option '${option}': ` +
  `functions cannot be transferred to Web Workers via postMessage. ` +
  `Remove this option or fall back to Fuse.`

export const FUSE_WORKER_TOKEN_SEARCH_UNSUPPORTED =
  `FuseWorker does not support useTokenSearch: token search depends on ` +
  `corpus-level statistics (df, fieldCount) that are computed per shard, ` +
  `so per-shard scores would diverge from single-thread Fuse. Use Fuse on ` +
  `the main thread for token search.`

export const FUSE_WORKER_INVALID_NUM_WORKERS =
  'FuseWorker numWorkers must be a positive integer.'

export const FUSE_MATCH_TOKEN_SEARCH_UNSUPPORTED =
  `Fuse.match does not support useTokenSearch: token search requires ` +
  `corpus-level statistics (df, fieldCount) that a one-off string ` +
  `comparison does not have. Use new Fuse(...).search(...) instead.`
