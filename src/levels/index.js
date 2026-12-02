// Play order. Each level is one broken object, or a related set repaired together.
import consoleLevel from './console.js';
import cassetteLevel from './cassette.js';
import rcLevel from './rc.js';
import cameraLevel from './camera.js';
import recordLevel from './record.js';
import radioLevel from './radio.js';
import clockLevel from './clock.js';
import musicboxLevel from './musicbox.js';
import phoneLevel from './phone.js';
import arcadeLevel from './arcade.js';
import letterLevel from './letter.js';

export const LEVELS = [consoleLevel, cassetteLevel, rcLevel, cameraLevel, recordLevel, radioLevel, clockLevel, musicboxLevel, phoneLevel, arcadeLevel, letterLevel];
// the ending: an envelope that comes to the bench once every object above is repaired (see main.js)
