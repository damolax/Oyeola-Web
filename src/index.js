const ORIGIN = "https://say-marvel-one.vercel.app";

export default {
  async fetch(request) {
    const incomingUrl = new URL(request.url);
    const originUrl = new URL(incomingUrl.pathname + incomingUrl.search, ORIGIN);

    // Forward the original request to the existing Vercel deployment.
    // This keeps Vercel API routes, redirects, headers, and serverless functions working.
    const upstreamRequest = new Request(originUrl, request);
    return fetch(upstreamRequest);
  }
};
