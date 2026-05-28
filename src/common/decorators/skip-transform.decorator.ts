import { SetMetadata } from '@nestjs/common';

export const SKIP_TRANSFORM_KEY = 'skip-transform';

/**
 * Opt-out of the global TransformInterceptor envelope.
 *
 * Use on endpoints that return non-JSON payloads (raw HTML, files,
 * binary streams) where wrapping in `{ success, data: "<html>...</html>" }`
 * would break clients that expect raw bytes.
 */
export const SkipTransform = (): MethodDecorator =>
  SetMetadata(SKIP_TRANSFORM_KEY, true);
