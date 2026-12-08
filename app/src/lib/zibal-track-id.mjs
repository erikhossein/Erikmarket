export function parseZibalTrackId(value) {
  if (typeof value !== "string" || !/^\\d+$/.test(value)) return null;
  const trackId = Number(value);
  return Number.isSafeInteger(trackId) && trackId > 0 ? trackId : null;
}
