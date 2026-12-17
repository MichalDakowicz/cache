import { ApiError } from '../request';

/** The server cannot answer with the requested folder scope. */
export class FolderSearchUnavailable extends ApiError {}
