import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const mockState = vi.hoisted(() => ({ windows: [] as any[] }));
vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => mockState.windows },
}));

import { StorageManager } from '../storage';

const directories: string[] = [];

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-storage-'));
  directories.push(directory);
  return { directory, file: path.join(directory, 'storage.json') };
}

afterEach(() => {
  mockState.windows = [];
  for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

describe('StorageManager', () => {
  it('serializes concurrent updates without losing any keys', async () => {
    const { directory, file } = fixture();
    const storage = new StorageManager(file);
    const entries = Array.from({ length: 25 }, (_, index) => [`key${index}`, `value${index}`] as const);

    await Promise.all(entries.map(([key, value]) => storage.updateItems({ [key]: value })));

    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const [key, value] of entries) expect(saved[key]).toBe(value);
    expect(fs.readdirSync(directory).filter(name => name.endsWith('.tmp'))).toEqual([]);
  });

  it('refuses to overwrite a malformed storage file and keeps accepting later updates', async () => {
    const { file } = fixture();
    fs.writeFileSync(file, '{not valid json', 'utf8');
    const storage = new StorageManager(file);

    await expect(storage.updateItems({ key: 'value' })).rejects.toThrow();
    expect(fs.readFileSync(file, 'utf8')).toBe('{not valid json');

    fs.writeFileSync(file, JSON.stringify({ existing: 'kept' }), 'utf8');
    await storage.updateItems({ added: 'yes' });
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ existing: 'kept', added: 'yes' });
  });

  it('skips destroyed windows but still notifies listeners', async () => {
    const { file } = fixture();
    const storage = new StorageManager(file);
    const liveSend = vi.fn();
    const destroyedWindowSend = vi.fn();
    const destroyedContentsSend = vi.fn();
    mockState.windows = [
      { isDestroyed: () => true, webContents: { isDestroyed: () => false, send: destroyedWindowSend } },
      { isDestroyed: () => false, webContents: { isDestroyed: () => true, send: destroyedContentsSend } },
      { isDestroyed: () => false, webContents: { isDestroyed: () => false, send: liveSend } },
    ];
    const changed = vi.fn();
    storage.onDidChange(changed);

    await expect(storage.updateItems({ ready: 'true' })).resolves.toBeUndefined();

    expect(liveSend).toHaveBeenCalledWith('storage:changed', { ready: 'true' });
    expect(destroyedWindowSend).not.toHaveBeenCalled();
    expect(destroyedContentsSend).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledWith({ ready: 'true' });
  });
});
