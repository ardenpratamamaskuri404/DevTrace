export type ChangeStatus =
  | "added"
  | "modified"
  | "deleted"
  | "renamed"
  | "copied"
  | "untracked"
  | "unknown";

export type ChangeSource = "working-tree" | "staged" | "commit-range" | "snapshot";

export interface ChangedFile {
  readonly path: string;
  readonly status: ChangeStatus;
  readonly oldPath?: string | undefined;
  readonly changeSource: ChangeSource;
  readonly binary: boolean;
}

export type ChangeSet = readonly ChangedFile[];

export interface ModuleReference {
  readonly specifier: string;
  readonly resolvedPath: string | null;
  readonly kind: "relative" | "package" | "builtin" | "unresolved";
}

export interface Relationship {
  readonly importer: string;
  readonly imported: string;
  readonly kind: "static-import" | "re-export" | "static-require";
}
