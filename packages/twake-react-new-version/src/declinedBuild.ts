const STORAGE_PREFIX = 'twake-new-version:declined:'

/** Where the browser keeps the build of `appName` declined last */
export const declinedKey = (appName: string): string => STORAGE_PREFIX + appName

/**
 * True when this browser declined `build` of `appName` (« Not now » in any
 * tab). False when the storage cannot be read: the build is offered again
 */
export const isDeclinedHere = (appName: string, build: string): boolean => {
  try {
    return window.localStorage.getItem(declinedKey(appName)) === build
  } catch {
    return false
  }
}

/**
 * Remembers in this browser that `build` of `appName` was declined, until
 * the next one
 */
export const rememberDeclined = (appName: string, build: string): void => {
  try {
    window.localStorage.setItem(declinedKey(appName), build)
  } catch {
    // A storage the browser refuses: the build may be offered again
  }
}
