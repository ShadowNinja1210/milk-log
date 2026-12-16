// /download/latest: sends the phone to the newest published APK.
// The numbers in app_releases decide which one is newest, so publishing from /admin is all it takes.
const SUPABASE_URL = 'https://fwmihskfqczbwmcfzbym.supabase.co';
const SUPABASE_KEY = 'sb_publishable_zd9aI4HyTceWlpEzczGwbg_c2N8Y37P'; // public key, read-only for published rows

const newer = (a, b) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
};

module.exports = async (req, res) => {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_releases?select=version&published=eq.true&limit=100`, {
      headers: { apikey: SUPABASE_KEY },
    });
    if (!r.ok) throw new Error('lookup failed');
    const rows = (await r.json()).filter((x) => /^\d+\.\d+\.\d+$/.test(x.version));
    if (!rows.length) throw new Error('no release');
    const v = rows.sort((a, b) => newer(b.version, a.version))[0].version;
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.redirect(302, `/download/${v}`);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, '/releases');
  }
};
