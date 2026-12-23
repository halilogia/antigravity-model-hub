import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { waitForDrain } from '../src/server.js';

function backpressuredResponse() {
  const res = new EventEmitter() as any;
  res.destroyed = false;
  res.writableEnded = false;
  res.writableNeedDrain = true;
  return res;
}

test('repeated SSE backpressure waits do not accumulate close listeners', async () => {
  const res = backpressuredResponse();
  for (let cycle = 0; cycle < 25; cycle++) {
    const waiting = waitForDrain(res);
    assert.equal(res.listenerCount('drain'), 1);
    assert.equal(res.listenerCount('close'), 1);
    res.emit('drain');
    await waiting;
    assert.equal(res.listenerCount('close'), 0);
    assert.equal(res.listenerCount('drain'), 0);
  }
});

test('a closed SSE response releases the drain listener and does not wait forever', async () => {
  const res = backpressuredResponse();
  const waiting = waitForDrain(res);
  res.emit('close');
  await waiting;
  assert.equal(res.listenerCount('drain'), 0);
  assert.equal(res.listenerCount('close'), 0);
});

test('destroyed or ended SSE responses skip waiting and writing', async () => {
  for (const flags of [{ destroyed: true }, { writableEnded: true }]) {
    const res = backpressuredResponse();
    Object.assign(res, flags);
    await waitForDrain(res);
    assert.equal(res.listenerCount('drain'), 0);
    assert.equal(res.listenerCount('close'), 0);
  }
});
