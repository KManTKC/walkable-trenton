// Atlas settings. Safe to publish: nothing here is secret.
window.ATLAS_CONFIG = {
  // Error monitoring (optional). Paste the "DSN" from a free Sentry account (sentry.io, Developer plan).
  // Empty means errors are only kept in the problem log on each device (Health check shows it).
  sentryDsn: '',
  // Mapbox public token (starts with pk.) for the property map. Kept out of this public repo (GitHub blocks it);
  // the Lovable copy has it. Public tokens are meant to sit in web pages;
  // limit it to Atlas's web addresses in the Mapbox account (Tokens → URL restrictions).
  mapboxToken: '',
  // Where "Ask Trenton Forward" requests go: the person's own email app opens with the request filled in.
  helpEmail: 'atlas@trentonforward.org'
};
