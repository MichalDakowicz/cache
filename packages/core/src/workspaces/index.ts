export {
  contentCount,
  inScope,
  liveWorkspaces,
  mainIdOf,
  nextPosition,
  parseWorkspace,
  restoreTarget,
  scopeFilter,
  settleRow,
  workspaceOf,
} from './model';
export type { DeleteContents, Workspace, WorkspaceChange, WorkspaceScope } from './model';
export { createWorkspaceWork } from './work';
export type { WorkspaceWork } from './work';
export { subscribeWorkspaces } from './subscribe';
export { createWorkspaceActions } from './actions';
export type { WorkspaceActionDeps, WorkspaceActions } from './actions';
export {
  deleteNeedsAsk,
  deleteSub,
  deleteTitle,
  deletedText,
  EMPTY_DELETED,
  movedText,
} from './delete';
export { createWorkspaceMemory } from './memory';
export type { WorkspaceMemory } from './memory';
export { canDelete, moveHead, moveTargets, workspaceHead } from './menu';
export {
  effectiveScope,
  folderParam,
  parseScope,
  scopePlace,
  scopeTarget,
  workspaceParam,
} from './scope';
export type { ScopeChoice } from './scope';
export {
  countsOf,
  inWorkspace,
  liveOf,
  nameOfPlace,
  placeOfNew,
  resolveCurrent,
  restorePatch,
} from './view';
export type { Placed } from './view';
