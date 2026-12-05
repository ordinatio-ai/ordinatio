// The steps every editing request takes, kept in one place so no handler can
// leave one out or get one subtly wrong: the host says who is asking, the
// feature must be on, the caller must be within its limit, and an unexpected
// failure leaves with a code and reference instead of a bare 500.

import { cmsError } from '../errors';
import type { CmsAccess, CmsContentChange, CmsFeature, CmsHost, CmsRateKind } from './host';

export interface HandlerSpec {
  /** The request is answered 503 while this feature is off. */
  feature?: CmsFeature;
  /**
   * A second switch for one part of a feature, asked after `feature` and
   * before the limit, with its own refusal in place of the 503.
   */
  also?: { feature: CmsFeature; refusal: () => Response };
  /** The host is asked whether this caller is over its limit before the handler runs. */
  limit?: { bucket: string; kind: CmsRateKind };
  /** What the caller is told when the handler fails unexpectedly. */
  failure: { code: string; message: string };
}

export interface HandlerContext {
  request: Request;
  params: Record<string, string>;
  access: CmsAccess;
  /**
   * Whether a feature is on for this caller, for a part of a request only
   * known once its body is read. A host that never says is on for everything.
   */
  enabled: (feature: CmsFeature) => Promise<boolean>;
  /** Tell the host that a finished write changed what visitors see. */
  changed: (change: CmsContentChange) => Promise<void>;
  /**
   * Tell the host's log about something the handler answers itself: a
   * refused request, a finished write, or (`error`) a failure it reports
   * under a code of its own rather than the handler's.
   */
  note: (level: 'info' | 'warn' | 'error', message: string, context?: Record<string, unknown>, error?: Error) => void;
}

/** A request handler any framework can mount: a web Request in, a web Response out. */
export type CmsHandler = (request: Request, params?: Record<string, string>) => Promise<Response>;

export function json(body: unknown, init?: ResponseInit): Response {
  return Response.json(body, init);
}

// Judged by shape: a host's framework may hand back a Response built from a
// different copy of the class, which `instanceof` would not recognise.
function isResponse(value: unknown): value is Response {
  const candidate = value as { status?: unknown; headers?: { get?: unknown } } | null;
  return typeof candidate?.status === 'number' && typeof candidate.headers?.get === 'function';
}

function isName(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isAccess<Access extends CmsAccess>(value: unknown): value is Access {
  const candidate = value as Partial<CmsAccess> | null;
  return (
    isName(candidate?.userId) &&
    isName(candidate.organizationId) &&
    typeof candidate.storage === 'object' && candidate.storage !== null && !Array.isArray(candidate.storage)
  );
}

/** A reference for a refusal that has no entry of its own in the error list: the code and the moment, to the millisecond. */
export function refusalRef(code: string): string {
  return `${code}-${new Date().toISOString().replace(/[-:]/g, '').replace(/\.(\d{3})Z$/, '$1')}`;
}

// The reference lets a report of "the CMS said it was switched off" be
// matched to one moment.
function featureDisabled(feature: CmsFeature): Response {
  return json(
    { error: 'Service Unavailable', message: `Feature '${feature}' is currently disabled`, code: 'FEATURE_DISABLED', ref: refusalRef('FEATURE_DISABLED') },
    { status: 503 },
  );
}

// Describing the request must never be what fails while reporting a failure.
function routeOf(request: Request): string {
  const path = URL.canParse(request.url) ? new URL(request.url).pathname : String(request.url);
  return `${request.method} ${path}`;
}

// Whatever was thrown, including a value that cannot be turned into text.
function describe(cause: unknown): string {
  try {
    return cause instanceof Error ? String(cause.message) : String(cause);
  } catch (unreadable) {
    return `a thrown value that could not be read (${unreadable instanceof Error ? unreadable.name : 'unknown'})`;
  }
}

// Thrown when a request's body is not JSON. It is the caller's mistake, so it
// is answered 400; a SyntaxError from anywhere else in a handler stays a 500.
class UnreadableBody extends SyntaxError {}

// Handlers read the body with request.json(); this makes an unparsable one
// identifiable without every handler repeating the same try/catch.
// clone() is not wrapped: a handler that reads a clone's body gets a plain error.
function withReadableBodyErrors(request: Request): Request {
  return new Proxy(request, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property !== 'json') return typeof value === 'function' ? value.bind(target) : value;
      return async () => {
        try {
          return await target.json();
        } catch (error) {
          if (error instanceof SyntaxError) throw new UnreadableBody('The request body is not valid JSON', { cause: error });
          throw error;
        }
      };
    },
  });
}

/** Wrap a handler body in the checks every request must pass before it runs. */
export function guarded<Access extends CmsAccess>(
  host: CmsHost<Access>,
  spec: HandlerSpec,
  run: (context: HandlerContext) => Promise<Response>,
): CmsHandler {
  // The caller gets a code and reference; the cause goes to the host's log,
  // or to the console when the host has none, so a failure is never silent.
  const fail = (request: Request, code: string, message: string, cause: unknown, userId?: string): Response => {
    const failure = cmsError(code, { error: describe(cause) });
    const context = { route: routeOf(request), code: failure.code, ref: failure.ref, userId, error: failure.context.error };
    const error = cause instanceof Error ? cause : undefined;
    const toConsole = (logFailure?: unknown): void => {
      console.error(`[@ordinatio/cms] ${message}`, context, error ?? '');
      if (logFailure !== undefined) console.error('[@ordinatio/cms] the host log refused the entry above', logFailure);
    };
    if (!host.log) {
      toConsole();
    } else {
      try {
        // A log that works in the background may refuse later, as a rejected promise.
        const pending: unknown = host.log.error(message, context, error);
        if (pending instanceof Promise) pending.catch(toConsole);
      } catch (logFailure) {
        toConsole(logFailure);
      }
    }
    return json({ error: message, code: failure.code, ref: failure.ref }, { status: 500 });
  };

  // A notice is never worth failing a request for: a log that refuses one is
  // reported on the console and the request carries on. A host with no log
  // gets no notices; only failures fall back to the console.
  const noteFor = (request: Request): HandlerContext['note'] => (level, message, context = {}, error) => {
    if (!host.log) return;
    const refused = (logFailure: unknown): void => console.error('[@ordinatio/cms] the host log refused a notice', message, logFailure);
    try {
      const entry = { ...context, route: routeOf(request) };
      const pending: unknown = level === 'error' ? host.log.error(message, entry, error) : host.log[level](message, entry);
      if (pending instanceof Promise) pending.catch(refused);
    } catch (logFailure) {
      refused(logFailure);
    }
  };

  return async (request, params = {}) => {
    let userId: string | undefined;
    try {
      const answer: unknown = await host.authorize(request);
      const refuses = isResponse(answer);
      const grants = isAccess<Access>(answer);
      // Anything that is not clearly one or the other is treated as no grant.
      if (refuses === grants) {
        return fail(request, 'CMS_371', 'The CMS could not confirm who is asking', 'authorize() returned neither an access nor a Response');
      }
      if (refuses) return answer;
      const access = answer as Access;
      userId = access.userId;

      // Only `true` counts as on, so a host answering with nothing, or with
      // some other truthy value, cannot switch a feature on by accident.
      if (spec.feature && host.isEnabled && (await host.isEnabled(spec.feature, access)) !== true) {
        return featureDisabled(spec.feature);
      }

      if (spec.also && host.isEnabled && (await host.isEnabled(spec.also.feature, access)) !== true) {
        return spec.also.refusal();
      }

      if (spec.limit && host.limit) {
        const tooMany: unknown = await host.limit(access, spec.limit.bucket, spec.limit.kind);
        // Only an explicit null lets the request through: a limit that
        // forgot to return its refusal must not read as "allowed".
        if (tooMany !== null) {
          if (isResponse(tooMany)) return tooMany;
          throw new TypeError('limit() must return a Response or null');
        }
      }

      const changed = async (change: CmsContentChange): Promise<void> => {
        if (host.contentChanged) await host.contentChanged(access, change);
      };
      const enabled = async (feature: CmsFeature): Promise<boolean> => !host.isEnabled || (await host.isEnabled(feature, access)) === true;
      return await run({ request: withReadableBodyErrors(request), params, access, changed, enabled, note: noteFor(request) });
    } catch (error) {
      if (error instanceof UnreadableBody) {
        return json({ error: 'The request body must be valid JSON', code: 'INVALID_JSON', ref: refusalRef('INVALID_JSON') }, { status: 400 });
      }
      return fail(request, spec.failure.code, spec.failure.message, error, userId);
    }
  };
}
