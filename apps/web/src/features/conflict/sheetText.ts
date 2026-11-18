import {
  conflictText,
  keepBothLabel,
  keepSelectedLabel,
  mergedToast,
  pickedToast,
  primaryText,
  splitTitle,
} from '@cache/core';

const text = conflictText('computer');

export const THIS_COMPUTER = text.mineHead;
export const { whoLabel, sheetSub, keepMineLabel, keepOtherLabel, keptMineToast, keptOtherToast } =
  text;
export { keepBothLabel, keepSelectedLabel, mergedToast, pickedToast, primaryText, splitTitle };
