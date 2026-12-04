// Copyright 2026 Governate
// SPDX-License-Identifier: Apache-2.0

/**
 * A request the installation refused, or that never reached it. `message` is
 * the installation's own sentence, such as "the owner has not allowed
 * downloading the original", and is fit to show to a person.
 */
export class GovernateError extends Error {
  /** The HTTP status, or 0 if the installation could not be reached. */
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'GovernateError';
    this.status = status;
  }

  /** The file does not exist, or is not shared with the caller: the two look the same on purpose. */
  get notFound(): boolean {
    return this.status === 404;
  }

  /** The key is missing, wrong, expired or removed. */
  get unauthorized(): boolean {
    return this.status === 401;
  }

  /** The caller is known but not allowed to do this. */
  get forbidden(): boolean {
    return this.status === 403;
  }

  /** The file has been revoked. */
  get revoked(): boolean {
    return this.status === 410;
  }

  /** The installation has no valid licence, or no free seat. */
  get needsLicence(): boolean {
    return this.status === 402;
  }
}
