import { createSaveToasts, failKind, type FailKind } from '@cache/core';
import { toast } from '../../lib/toast';

export { failKind, type FailKind };

export const { toastSaveFailure } = createSaveToasts(toast);
