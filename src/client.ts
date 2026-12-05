// Copyright 2026 Governate
// SPDX-License-Identifier: Apache-2.0

import { GovernateError } from './errors.ts';
import type { Account, FileInfo, HistoryEvent, Permissions, Policy, Share } from './types.ts';

/** How to reach an installation. */
export interface Options {
  /** The installation's address, for example "https://docs.example.com". */
  address: string;
  /** The key the program acts with. Keep it on a server: never put it in a web page. */
  key: string;
  /** Replaces the global `fetch`, for tests or a runtime without one. */
  fetch?: typeof fetch;
}

/** What to protect, and how. */
export interface ProtectOptions {
  /** The file's name, without any folder. */
  name: string;
  /** A policy's name or ID. Left out, the organisation's default is used. */
  policy?: string;
}

type Body = BodyInit | Uint8Array | ArrayBuffer;

/**
 * A connection to one Governate installation.
 *
 * This is the thin client: it holds no rules and does no encryption. Every
 * call goes to the installation, which encrypts, decides and records. Whether
 * something is allowed is always the installation's answer.
 */
export class Governate {
  readonly address: string;
  readonly #key: string;
  readonly #fetch: typeof fetch;

  constructor(options: Options) {
    let parsed: URL;
    try {
      parsed = new URL(options.address);
    } catch {
      throw new GovernateError(0, `"${options.address}" is not an address; give one like https://docs.example.com`);
    }
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
      // A key is never sent over a connection that is not encrypted.
      throw new GovernateError(0, 'the address must start with https://');
    }
    if (!options.key) {
      throw new GovernateError(0, 'give the key the program acts with');
    }
    this.address = parsed.origin;
    this.#key = options.key;
    this.#fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  // ---- the account ----

  /** The account the key acts as. */
  async whoami(): Promise<Account> {
    return this.#json('GET', '/me');
  }

  // ---- files ----

  /**
   * Protects a file. The readable file is sent over the encrypted connection
   * and the installation encrypts it and keeps the result. Refused where the
   * installation only accepts files encrypted before they reach it.
   */
  async protect(content: Body, options: ProtectOptions): Promise<FileInfo> {
    const query = new URLSearchParams({ name: options.name });
    if (options.policy) query.set('policy', options.policy);
    return this.#json('POST', `/protect?${query}`, undefined, content);
  }

  /** The files the account owns, newest first. */
  async files(): Promise<FileInfo[]> {
    return (await this.#json<{ files: FileInfo[] }>('GET', '/files')).files;
  }

  /** Every file on the installation, each with its owner. Administrators only. */
  async allFiles(): Promise<FileInfo[]> {
    return (await this.#json<{ files: FileInfo[] }>('GET', '/files?scope=all')).files;
  }

  /** The files other people have shared with the account. */
  async sharedWithMe(): Promise<FileInfo[]> {
    return (await this.#json<{ files: FileInfo[] }>('GET', '/shared')).files;
  }

  /** One file the account owns or that is shared with it. */
  async file(id: string): Promise<FileInfo> {
    return this.#json('GET', `/files/${segment(id)}`);
  }

  /** The original, readable file: for its owner, or where its permissions allow downloading it. */
  async original(id: string): Promise<Uint8Array> {
    const res = await this.#send('GET', `/files/${segment(id)}/original`);
    return new Uint8Array(await res.arrayBuffer());
  }

  /** The protected file (.gvf). Safe to keep or pass on: it opens only for the people it is shared with. */
  async protectedFile(id: string): Promise<Uint8Array> {
    const res = await this.#send('GET', `/files/${segment(id)}/content`);
    return new Uint8Array(await res.arrayBuffer());
  }

  /** Everything that has happened to a file, newest first. Owner only. */
  async history(id: string): Promise<HistoryEvent[]> {
    return (await this.#json<{ events: HistoryEvent[] }>('GET', `/files/${segment(id)}/events`)).events;
  }

  /**
   * A ticket that shows a file, in a page of your own, to one person: its
   * owner or someone it is shared with. The installation checks the file's
   * permissions for that person, and the view counts as their opening it.
   * Hand the ticket to the page's <governate-file> element. It works once,
   * within a minute: ask for one each time the page is drawn. Refused (a
   * forbidden GovernateError) when the person may not see the file now.
   * The key needs the right to show files.
   */
  async viewTicket(id: string, email: string): Promise<string> {
    return (await this.#json<{ ticket: string }>('POST', `/files/${segment(id)}/tickets`, { email })).ticket;
  }

  /** Stops everyone, the owner included, from opening a file again. This cannot be undone. */
  async revoke(id: string): Promise<void> {
    await this.#send('POST', `/files/${segment(id)}/revoke`, {});
  }

  /** Hands a file to another member, who becomes its owner. */
  async transferOwnership(id: string, email: string): Promise<void> {
    await this.#send('POST', `/files/${segment(id)}/owner`, { email });
  }

  // ---- sharing ----

  /** The people a file is shared with. Owner only. */
  async shares(id: string): Promise<Share[]> {
    return (await this.#json<{ grants: Share[] }>('GET', `/files/${segment(id)}/grants`)).grants;
  }

  /** Lets a person read a file. */
  async share(id: string, email: string): Promise<void> {
    await this.#send('PUT', `/files/${segment(id)}/grants`, { email });
  }

  /** Withdraws a person's access. It takes effect at once. */
  async unshare(id: string, email: string): Promise<void> {
    await this.#send('DELETE', `/files/${segment(id)}/grants`, { email });
  }

  // ---- permissions and policies ----

  /** A file's permissions, and how many times each person has opened it. */
  async policy(id: string): Promise<{ policy: Permissions; opens: Record<string, number> }> {
    return this.#json('GET', `/files/${segment(id)}/policy`);
  }

  /**
   * Changes a file's permissions. Only what is given changes; the rest stays
   * as it is. An empty string for `access_from` or `access_until` removes
   * that limit.
   */
  async setPolicy(id: string, changes: Partial<Permissions>): Promise<Permissions> {
    const { policy } = await this.policy(id);
    const next: Record<string, unknown> = { ...policy, ...changes };
    for (const limit of ['access_from', 'access_until']) {
      if (next[limit] === '') delete next[limit];
    }
    return (await this.#json<{ policy: Permissions }>('PUT', `/files/${segment(id)}/policy`, next)).policy;
  }

  /**
   * Gives a file the permissions of one of the organisation's policies, by
   * name or ID. They are copied: changing the policy later does not change
   * the file.
   */
  async applyPolicy(id: string, policy: string): Promise<Permissions> {
    return (await this.#json<{ policy: Permissions }>('POST', `/files/${segment(id)}/policy/apply`, { policy })).policy;
  }

  /** The organisation's policies, and the ID of the default one. */
  async policies(): Promise<{ policies: Policy[]; default: string }> {
    return this.#json('GET', '/policies');
  }

  // ---- requests ----

  async #json<T>(method: string, path: string, json?: unknown, body?: Body): Promise<T> {
    const res = await this.#send(method, path, json, body);
    const text = await res.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new GovernateError(res.status, 'the installation answered with something that could not be read');
    }
  }

  async #send(method: string, path: string, json?: unknown, body?: Body): Promise<Response> {
    const headers: Record<string, string> = { Authorization: `Bearer ${this.#key}`, Accept: 'application/json' };
    let payload: BodyInit | undefined;
    if (json !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(json);
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/octet-stream';
      payload = body as BodyInit;
    }
    let res: Response;
    try {
      res = await this.#fetch(`${this.address}/api/v1${path}`, { method, headers, body: payload });
    } catch (cause) {
      throw new GovernateError(0, `the installation at ${this.address} could not be reached: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
    if (res.ok) return res;
    let message = `the installation refused the request (${res.status})`;
    try {
      const answer = (await res.json()) as { error?: string };
      if (answer.error) message = answer.error;
    } catch {
      // No sentence came with the refusal; the status says what there is to say.
    }
    throw new GovernateError(res.status, message);
  }
}

/** A file ID, made safe to put in an address. */
function segment(id: string): string {
  if (!/^[0-9a-f]{32}$/.test(id)) {
    throw new GovernateError(0, 'a file ID is 32 hexadecimal characters');
  }
  return id;
}
