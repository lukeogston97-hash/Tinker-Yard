// Entry point. Checks the browser can run the game, then hands over to App.
// App is loaded dynamically so a failed download shows a message, not a blank page.
import { Loading } from './ui/Loading.js';

const loading = new Loading(/** @type {HTMLElement} */ (document.getElementById('loading')));
const root = /** @type {HTMLElement} */ (document.getElementById('app'));

function hasWebGL2() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

try {
  if (!hasWebGL2()) {
    loading.fail('3D graphics are switched off', 'Tinkeryard needs WebGL 2. Try the latest Chrome, Edge, Firefox or Safari, and check hardware acceleration is on.');
  } else {
    const { App } = await import('./app/App.js');
    const app = await App.start(root, loading);
    // ?debug in the address exposes the running game to the browser console.
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { tinkeryard: app });
  }
} catch (error) {
  console.error(error);
  loading.fail('The yard did not open', 'Something went wrong while loading. Check your connection and try again.');
}
