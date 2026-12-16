// Reads app.json and removes duplicate Android intent filters. Without this, `expo config` lists the
// invite-link filter twice and EAS Update refuses to publish ("must NOT have duplicate items").
module.exports = ({ config }) => {
  const seen = new Set();
  const intentFilters = (config.android?.intentFilters ?? []).filter((f) => {
    const key = JSON.stringify(f);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...config, android: { ...config.android, intentFilters } };
};
