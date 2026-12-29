// The part of lib/install a SERVER component may import (app/layout.tsx).

export const INSTALL_KEY = "__eveInstall";
export const INSTALL_EVENT = "eve-install";

/** Runs in <head>. A browser that can install Eve says so ONCE per page (`beforeinstallprompt`), often
 *  before React is up: the offer is kept here for the button that uses it (./use-install.ts). Preventing
 *  the default is what keeps Chrome's own banner off the page. Plain ES5, and it must not throw. */
export const INSTALL_SCRIPT = `(function(){try{
function say(e){window.${INSTALL_KEY}=e;window.dispatchEvent(new Event("${INSTALL_EVENT}"))}
window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();say(e)});
window.addEventListener("appinstalled",function(){say(null)});
}catch(e){}})();`;
