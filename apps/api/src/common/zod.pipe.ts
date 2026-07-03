import { BadRequestException } from "@nestjs/common";
import type { ZodTypeAny, z } from "zod";

/**
 * Validate a request body against a shared zod schema, returning the typed
 * DTO or a 400 with a VALIDATION error code in the standard envelope.
 * Generic over the schema (not the value) so `.default()`/`.coerce` schemas
 * infer their OUTPUT type — defaults applied, no spurious optionals.
 */
export function zodBody<S extends ZodTypeAny>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    throw new BadRequestException({
      error: { code: "VALIDATION", message: detail },
    });
  }
  return result.data;
}
