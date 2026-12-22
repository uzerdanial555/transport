// GET -> {'wind-direction', 'wind-speed', 'pm25'}: NEA's latest readings for all of Singapore, as data.gov.sg gives them, or null for one that failed.
// data.gov.sg allows 6 requests in 10 seconds from one connection, so Vercel keeps one copy for everybody instead of every phone asking.
// Public data with nothing personal in it, so it needs no passcode.
const FEEDS = ['wind-direction', 'wind-speed', 'pm25'];
const read = async feed => {
  try {
    const res = await fetch('https://api-open.data.gov.sg/v2/real-time/api/' + feed, { signal: AbortSignal.timeout(6000) });
    const body = res.ok ? await res.json() : null;
    return body?.data ? body : null;
  } catch { return null; }
};

export async function GET() {
  const got = await Promise.all(FEEDS.map(read)), all = got.every(Boolean);
  return Response.json(Object.fromEntries(FEEDS.map((f, i) => [f, got[i]])), { headers: {
    'Cache-Control': 'no-store',
    'CDN-Cache-Control': all ? 'public, max-age=300, stale-while-revalidate=600' : 'public, max-age=20',
  } });
}
