import 'expo-sqlite/localStorage/install';

// Whether friends see a new coffee on their map. The choice made on the last
// coffee carries over, so it is not asked again every time. On at first.
const MAP_SHARING_KEY = 'coffea.showOnMap';

export function mapSharingDefault(): boolean {
  try {
    return localStorage.getItem(MAP_SHARING_KEY) !== '0';
  } catch {
    return true;
  }
}

export function rememberMapSharing(value: boolean) {
  try {
    localStorage.setItem(MAP_SHARING_KEY, value ? '1' : '0');
  } catch {
    // Asked with the same default next time.
  }
}
