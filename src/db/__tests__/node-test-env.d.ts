declare module 'node:assert/strict' {
  function equal(actual: unknown, expected: unknown, message?: string): void;
  function notEqual(actual: unknown, expected: unknown, message?: string): void;
  function deepEqual(actual: unknown, expected: unknown, message?: string): void;
  function ok(value: unknown, message?: string): asserts value;
  function match(string: string, regexp: RegExp, message?: string): void;
  function throws(block: () => unknown, error?: unknown, message?: string): void;
  function rejects(
    block: () => Promise<unknown>,
    error?: unknown,
    message?: string
  ): Promise<void>;
  const assert: {
    equal: typeof equal;
    notEqual: typeof notEqual;
    deepEqual: typeof deepEqual;
    ok: typeof ok;
    match: typeof match;
    throws: typeof throws;
    rejects: typeof rejects;
  };
  export default assert;
}

declare module 'node:test' {
  export function describe(name: string, fn: () => void | Promise<void>): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function beforeEach(fn: () => void | Promise<void>): void;
  export function afterEach(fn: () => void | Promise<void>): void;
}

declare module 'node:sqlite' {
  export interface StatementResultingChanges {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  }

  export class StatementSync {
    run(...params: ReadonlyArray<string | number | null>): StatementResultingChanges;
    get(...params: ReadonlyArray<string | number | null>): unknown;
    all(...params: ReadonlyArray<string | number | null>): unknown[];
  }

  export class DatabaseSync {
    constructor(location?: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}

declare module 'node:fs' {
  export function mkdtempSync(prefix: string): string;
  export function rmSync(
    path: string,
    options?: { recursive?: boolean; force?: boolean }
  ): void;
  const fs: {
    mkdtempSync: typeof mkdtempSync;
    rmSync: typeof rmSync;
  };
  export default fs;
}

declare module 'node:os' {
  export function tmpdir(): string;
  const os: {
    tmpdir: typeof tmpdir;
  };
  export default os;
}

declare module 'node:path' {
  export function join(...paths: string[]): string;
  const path: {
    join: typeof join;
  };
  export default path;
}
