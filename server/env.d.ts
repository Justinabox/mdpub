import type { ExecutionContext, R2Bucket } from '@cloudflare/workers-types'

declare global {
  interface Env {
    BUCKET: R2Bucket
    PUBLISH_TOKEN?: string
  }
}

declare module 'h3' {
  interface H3EventContext {
    cloudflare?: { env: Env, context: ExecutionContext }
  }
}
