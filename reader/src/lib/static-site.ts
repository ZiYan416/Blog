import snapshot from './reader-snapshot'
import { createSite } from './site'

// Only local previews and explicit static exports load a filesystem snapshot.
export const staticSite = () => createSite(snapshot())
