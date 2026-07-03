import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import type { Response } from "express";

const CODE_BY_STATUS: Record<number, string> = {
  400: "VALIDATION",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  429: "RATE_LIMITED",
  500: "INTERNAL",
  501: "NOT_IMPLEMENTED",
};

/**
 * Normalizes every error to the API's envelope:
 *   { "error": { "code": "FORBIDDEN", "message": "..." } }
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = "INTERNAL";
    let message = "Internal server error";

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === "object" && body !== null && "error" in body) {
        // Already in envelope form (e.g., from zodBody).
        res.status(status).json(body);
        return;
      }
      code = CODE_BY_STATUS[status] ?? "ERROR";
      message =
        typeof body === "string"
          ? body
          : ((body as { message?: string | string[] }).message?.toString() ??
            exception.message);
    } else if (exception instanceof Error) {
      message =
        process.env.NODE_ENV === "production"
          ? "Internal server error"
          : exception.message;
    }

    res.status(status).json({ error: { code, message } });
  }
}
