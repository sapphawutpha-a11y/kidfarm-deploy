/* Cloudflare Pages Function entry: all /api/* routes. Logic lives in cloud/api.js (unit-tested in Node). */
import { handle } from '../../cloud/api.js';
export const onRequest = ctx => handle(ctx.request, ctx.env);
