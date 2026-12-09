// Whether this tab has already watched the account sheet's tour. Per-tab UI memory, not studio data
// (CLAUDE.md: what stays in the browser's storage): moving from /login to /forgot should not replay
// ten seconds of drawing. sessionStorage, so a new visit plays it again. Storage can throw (a
// private window, a blocked origin): then the tour simply plays.
const KEY = "eve.account-sheet.seen";

export function sheetSeen(): boolean {
  try {
    return window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function markSheetSeen(): void {
  try {
    window.sessionStorage.setItem(KEY, "1");
  } catch {
    // The tour plays again next time; nothing else depends on it.
  }
}
