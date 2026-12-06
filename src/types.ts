// Copyright 2026 Governate
// SPDX-License-Identifier: Apache-2.0

/**
 * What the people a file is shared with may do. Reading needs no permission:
 * anyone a file is shared with can read it. Everything else is off until
 * allowed. The owner is not bound by these.
 */
export interface Permissions {
  /** Readers may get the original, unprotected file. */
  download_original: boolean;
  /** Readers may change the document; changes are saved for everyone. */
  edit: boolean;
  /** Readers may copy text out of the document. */
  copy_paste: boolean;
  /** Readers may print. */
  print: boolean;
  /** When false, the document is covered while its window is not in front. */
  screen_capture: boolean;
  /** Readers may share the file with further people. */
  share: boolean;
  /** Draw the reader's email address across the document. */
  screen_watermark: boolean;
  /** Watermark printed pages. */
  print_watermark: boolean;
  /** How many times each person may open the file. 0 means unlimited. */
  access_count: number;
  /** The file cannot be opened before this time (RFC 3339). */
  access_from?: string;
  /** The file cannot be opened from this time on (RFC 3339). */
  access_until?: string;
  /** Email domains the file may be shared with. Empty or absent: anyone. */
  allowed_domains?: string[];
  /** Shown to people when they open the file. */
  message?: string;
}

/** One protected file, as the installation describes it. */
export interface FileInfo {
  id: string;
  /** The original file's name. May be empty for a file that is not stored on the server. */
  name: string;
  /** When it was protected (RFC 3339). */
  created: string;
  /** Nobody can open a revoked file again. */
  revoked: boolean;
  /** Whether the server holds the protected file, so that it can be read in a browser. */
  viewable: boolean;
  /** The original's size in bytes; -1 if the server does not hold the file. */
  size: number;
  /** The policy the file was protected with; empty once its permissions were set by hand. */
  policy: string;
  /** The owner's email address. Present only when an administrator lists every file. */
  owner?: string;
  /** Whether the caller owns it. Present with `owner`, and on a single file. */
  mine?: boolean;
  owned?: boolean;
  /** On files shared with the caller: whether the original may be downloaded. */
  can_download?: boolean;
}

/** One of the organisation's named policies: permissions to start a file with. */
export interface Policy {
  id: string;
  name: string;
  description: string;
  rules: Permissions;
}

/** A person a file is shared with. */
export interface Share {
  email: string;
  /** Since when (RFC 3339). */
  since: string;
}

/** One entry in a file's history. */
export interface HistoryEvent {
  at: string;
  /** Who did it: an email address, or "system". */
  actor: string;
  action: string;
  file_id: string;
  detail: string;
}

/** The account the key acts as. */
/**
 * Someone who signed in to your website through the installation. Keep
 * `person` on your server, in their session: it is the installation's own
 * word on who they are, and asks for tickets that show them files
 * (`ticketFor`). It lasts a working day.
 */
export interface Person {
  person: string;
  email: string;
  /** When the sign-in ends, as an ISO 8601 time. */
  expires: string;
}

export interface Account {
  id: string;
  email: string;
  /** A person who protects files, a person who only opens them, or a program acting through API keys. */
  kind: 'member' | 'guest' | 'program';
  is_admin: boolean;
  disabled: boolean;
}
