/**
 * Pages advanced-mode worker.
 *
 * Everything under /media/ is proxied to the GitHub release and re-served with
 * video headers. GitHub sends release assets as
 *   Content-Type: application/octet-stream
 *   Content-Disposition: attachment
 * which Chrome tolerates but iOS Safari refuses inside a <video>.
 *
 * Add ?dl=1 to force a download instead of inline playback.
 * All other requests fall through to the static site.
 */

const ASSET_BASE = "https://github.com/emboong/ched-xi-christmas-2026/releases/download/v1/";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/media/")) {
      return proxyVideo(request, url);
    }

    return env.ASSETS.fetch(request);
  }
};

async function proxyVideo(request, url) {
  const file = decodeURIComponent(url.pathname.slice("/media/".length));

  if (!file || file.includes("..") || file.includes("/")) {
    return new Response("Not found", { status: 404 });
  }

  const upstreamHeaders = new Headers();
  const range = request.headers.get("Range");
  if (range) upstreamHeaders.set("Range", range);

  let upstream;
  try {
    upstream = await fetch(ASSET_BASE + encodeURIComponent(file), {
      method: request.method === "HEAD" ? "HEAD" : "GET",
      headers: upstreamHeaders,
      redirect: "follow"
    });
  } catch (err) {
    return new Response("Upstream fetch failed", { status: 502 });
  }

  if (upstream.status === 404) return new Response("Not found", { status: 404 });

  const headers = new Headers(upstream.headers);
  headers.delete("content-disposition");
  headers.delete("content-encoding");
  headers.delete("set-cookie");
  headers.delete("vary");

  headers.set("Content-Type", "video/mp4");
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set(
    "Content-Disposition",
    (url.searchParams.has("dl") ? "attachment" : "inline") + '; filename="' + file + '"'
  );

  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers
  });
}
