import assert from "node:assert/strict";
import test from "node:test";
import { createSingleFlight } from "../lib/single-flight";

test("createSingleFlight runs one in-flight promise for concurrent callers", async () => {
  const flight = createSingleFlight<number>();
  let runs = 0;

  const first = flight(async () => {
    runs += 1;
    await new Promise((resolve) => setTimeout(resolve, 25));
    return 42;
  });
  const second = flight(async () => {
    runs += 1;
    return 99;
  });

  assert.equal(runs, 1);
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, 42);
  assert.equal(b, 42);
});

test("createSingleFlight allows a new run after the previous completes", async () => {
  const flight = createSingleFlight<string>();
  const one = await flight(async () => "first");
  const two = await flight(async () => "second");
  assert.equal(one, "first");
  assert.equal(two, "second");
});