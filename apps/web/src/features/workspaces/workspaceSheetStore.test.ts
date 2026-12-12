import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLockState } from '../lock/lockStore';
import {
  mountWorkspaceSheets,
  openWorkspaceSheet,
  peekWorkspaceSheet as peek,
} from './workspaceSheetStore';

const rename = { kind: 'rename', id: 'a' } as const;
let unmount: () => void = () => undefined;

beforeEach(() => setLockState({ phase: 'open' }));
afterEach(() => unmount());

describe('workspace sheet requests', () => {
  it('are dropped while no host is on screen', () => {
    openWorkspaceSheet(rename);
    expect(peek()).toBeNull();
  });
  it('open while the host is on screen', () => {
    unmount = mountWorkspaceSheets();
    openWorkspaceSheet(rename);
    expect(peek()).toEqual(rename);
  });
  it('are cleared when the host goes, and an open that comes after is dropped', () => {
    unmount = mountWorkspaceSheets();
    openWorkspaceSheet(rename);
    unmount();
    expect(peek()).toBeNull();
    openWorkspaceSheet(rename);
    expect(peek()).toBeNull();
  });
  it('are cleared when the app locks, and ignored while it is locked', () => {
    unmount = mountWorkspaceSheets();
    openWorkspaceSheet(rename);
    setLockState({ phase: 'locked', method: 'password', reask: false });
    expect(peek()).toBeNull();
    openWorkspaceSheet(rename);
    expect(peek()).toBeNull();
  });
});
