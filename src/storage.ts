import * as fs from 'fs/promises';
import { existsSync } from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { BrowserWindow } from 'electron';
import { EventEmitter } from 'events';

const RENAME_RETRYABLE_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);
const RENAME_MAX_ATTEMPTS = 5;

/**
 * Manages persistent storage for the application.
 * Stores key-value pairs.
 */
export class StorageManager {
  private storagePath: string;
  private defaults: Map<string, boolean> | undefined;
  private emitter: EventEmitter;
  private writeQueue: Promise<void> = Promise.resolve();
  onDidChange: (listener: (changes: Record<string, string | null>) => void) => { dispose(): void };

  constructor(storagePath: string, defaults?: Map<string, boolean>) {
    this.storagePath = storagePath;
    this.defaults = defaults;
    this.emitter = new EventEmitter();
    this.onDidChange = (listener) => {
      this.emitter.on('changed', listener);
      return {
        dispose: () => this.emitter.off('changed', listener),
      };
    };
  }

  /**
   * Reads raw items strictly. Missing or empty files are empty maps, but
   * unreadable or malformed files throw so callers updating storage never
   * overwrite existing data with an empty map.
   */
  private async readRawItemsStrict(): Promise<Record<string, string>> {
    if (!existsSync(this.storagePath)) {
      return {};
    }
    const content = await fs.readFile(this.storagePath, 'utf-8');
    if (!content || content.trim() === '') {
      return {};
    }
    const parsed = JSON.parse(content);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Storage file must contain a JSON object');
    }
    return parsed as Record<string, string>;
  }

  /**
   * Gets raw items from the storage file.
   */
  async getRawItems(): Promise<Record<string, string>> {
    try {
      return await this.readRawItemsStrict();
    } catch (e) {
      console.error('Error reading storage items:', e);
      return {};
    }
  }

  /**
   * Gets all items from the storage, with defaults applied.
   *
   * @returns A record of key-value pairs.
   */
  async getItems(): Promise<Record<string, string | null>> {
    const items = await this.getRawItems();
    const merged: Record<string, string | null> = { ...items };
    if (this.defaults) {
      for (const [key, value] of this.defaults.entries()) {
        if (merged[key] === undefined) {
          merged[key] = String(value);
        }
      }
    }
    return merged;
  }

  /**
   * Updates items in the storage.
   *
   * @param changes A record of key-value pairs to update. If a value is null, the key will be deleted.
   */
  async updateItems(changes: Record<string, string | null>): Promise<void> {
    const run = this.writeQueue.then(() => this.applyUpdates(changes));
    // Keep the queue usable after a failed update while still surfacing the error to this caller.
    this.writeQueue = run.catch(() => {});
    return run;
  }

  private async applyUpdates(changes: Record<string, string | null>): Promise<void> {
    try {
      const currentItems = await this.readRawItemsStrict();
      for (const [key, value] of Object.entries(changes)) {
        if (value === null) {
          delete currentItems[key];
        } else {
          currentItems[key] = value;
        }
      }
      await this.writeFileAtomic(JSON.stringify(currentItems, null, 2));
      const windows = BrowserWindow.getAllWindows();
      for (const win of windows) {
        const webContents = win.webContents as typeof win.webContents & { isDestroyed?: () => boolean };
        if (win.isDestroyed() || webContents.isDestroyed?.()) continue;
        win.webContents.send('storage:changed', changes);
      }
      this.emitter.emit('changed', changes);
    } catch (e) {
      console.error('Error updating storage items:', e);
      throw e;
    }
  }

  private async writeFileAtomic(content: string): Promise<void> {
    const dir = path.dirname(this.storagePath);
    await fs.mkdir(dir, { recursive: true });
    const temporary = `${this.storagePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporary, content, { encoding: 'utf-8', flag: 'wx' });
      await this.renameWithRetry(temporary, this.storagePath);
    } finally {
      await fs.unlink(temporary).catch(() => {});
    }
  }

  private async renameWithRetry(from: string, to: string): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        // Node maps rename to MoveFileExW(..., MOVEFILE_REPLACE_EXISTING) on Windows,
        // which replaces the destination atomically when it is not transiently locked.
        await fs.rename(from, to);
        return;
      } catch (error: any) {
        if (attempt >= RENAME_MAX_ATTEMPTS - 1 || !RENAME_RETRYABLE_CODES.has(error?.code)) throw error;
        await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)));
      }
    }
  }
}
