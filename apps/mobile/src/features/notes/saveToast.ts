import { createSaveToasts, failKind, type FailKind } from '@cache/core';
import { toast } from '../../ui/Toast';

export { failKind, type FailKind };

/** `run` runs a write and tells the owner when it fails. */
export const { toastSaveFailure, run } = createSaveToasts(toast);
