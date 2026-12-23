// Walkable Trenton prototype settings.
// mapsKey: Google Maps Demo Key for the 3D map. It is visible to anyone who opens the site,
// so restrict it in Google Cloud Console to the prototype's web address. No billing is attached.
window.WT_CONFIG = {
  mapsKey: 'AIzaSyC2FcwlXUK6XQ21s2AgGWVU51p7ijGzmfI',
  // Set to true once the key has billing: Street View then opens inside the app and Back to 3D follows where you walked.
  streetView: false,
  // On-foot Walk mode is hidden until it is ready (Overview, Fly and Tour stay).
  walk: false,
  // Optional Maps Embed API key (older in-app Street View frame). Leave empty when streetView is true.
  embedKey: ''
};

if(window.WT_CONFIG&&WT_CONFIG.walk===false)document.addEventListener('DOMContentLoaded',()=>document.body.classList.add('nowalk'));
