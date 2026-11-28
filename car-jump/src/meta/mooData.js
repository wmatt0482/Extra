// The Moo Era's data registry (v4.3): the four Moo tracks (src/data/mooTracks.js) and the Rocket Cow (src/data/mooRides.js).
// Unlike the Sky Era (loaded at boot with a dynamic import, because it is gated and arrived later) the Moo Era is open to everyone, so
// these are plain static imports: always there, no gate, no loading state. src/meta/skyData.js folds them into the shared registry
// (carById / trackById / allTracks / allCars), so a Moo id is known to the save, the economy, the garage, the track screen and the results.
import { MOO_TRACKS } from '../data/mooTracks.js';
import { MOO_RIDES } from '../data/mooRides.js';

const trackIndex = Object.fromEntries(MOO_TRACKS.map((t) => [t.id, t]));
const rideIndex = Object.fromEntries(MOO_RIDES.map((c) => [c.id, c]));

export const mooTracks = () => MOO_TRACKS;
export const mooRides = () => MOO_RIDES;
export const mooTrackById = (id) => trackIndex[id] || null;
export const mooRideById = (id) => rideIndex[id] || null;
export const isMooTrack = (id) => !!trackIndex[id];
export const isMooRide = (id) => !!rideIndex[id];
/** The first Moo track has no unlockedBy: it is open for everyone from the start. */
export const mooFirstTrackIds = () => MOO_TRACKS.filter((t) => !t.unlockedBy).map((t) => t.id);
/** Free rides granted once to every player (price 0): the Rocket Cow. */
export const mooFreeRideIds = () => MOO_RIDES.filter((c) => c.price === 0).map((c) => c.id);
