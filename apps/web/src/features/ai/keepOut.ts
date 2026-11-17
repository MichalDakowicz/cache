import { createKeepOutToggle } from '@cache/core';
import { toast } from '../../lib/toast';
import { updateRow } from '../sync/writes';

export { unlessKeptOut } from '@cache/core';

export const toggleKeepOut = createKeepOutToggle({ updateRow, toast });
