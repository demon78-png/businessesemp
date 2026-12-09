import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  it,
  test as vitestTest,
} from 'vitest';

type NodeTestOptions = {
  timeout?: number;
  skip?: boolean | string;
  only?: boolean;
  todo?: boolean | string;
};

type TestFn = () => unknown | Promise<unknown>;

function registerTest(
  name: string,
  fnOrOptions?: TestFn | NodeTestOptions,
  maybeFn?: TestFn
) {
  let options: NodeTestOptions | undefined;
  let fn: TestFn | undefined;

  if (typeof fnOrOptions === 'function') {
    fn = fnOrOptions;
  } else {
    options = fnOrOptions;
    fn = maybeFn;
  }

  if (options?.todo) {
    vitestTest.todo(name);
    return;
  }

  const target = options?.skip
    ? vitestTest.skip
    : options?.only
      ? vitestTest.only
      : vitestTest;

  if (!fn) {
    vitestTest.todo(name);
    return;
  }

  if (typeof options?.timeout === 'number') {
    target(name, fn, options.timeout);
    return;
  }

  target(name, fn);
}

const testCompat = Object.assign(registerTest, {
  skip: (name: string, fn?: TestFn) => (fn ? vitestTest.skip(name, fn) : vitestTest.skip(name)),
  only: (name: string, fn: TestFn) => vitestTest.only(name, fn),
  todo: (name: string) => vitestTest.todo(name),
});

export {
  testCompat as default,
  testCompat as test,
  describe,
  describe as suite,
  it,
  beforeAll as before,
  afterAll as after,
  beforeEach,
  afterEach,
};
