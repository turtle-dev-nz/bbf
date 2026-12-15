/**
 * ONE-OFF: records the 16 donations that arrived between 18 Nov and 15 Dec 2026, while a bug made
 * every webhook fail. Delete this file from the Apps Script project once it has been run.
 *
 * Add it as a new file next to raiselyDonationSpreadsheet.js (it uses that file's functions), then
 * run from the editor. It doesn't need deploying.
 *   1. previewMissedDonations   changes nothing; logs what would be added
 *   2. recoverMissedDonations   adds the rows to DonationList and updates the total
 *   3. addPastSupporters        fills the Supporters tab with every past donor and message
 *
 * Steps 1 and 2 read amounts and dates from the payloads saved in the ErrorLog tab. Safe to run twice: donations
 * already in DonationList are skipped.
 */
const MISSED_EVENT_UUIDS = [
  "65a3c8a0-e2d5-11f1-9cee-71593429b056",
  "57e41160-e47f-11f1-9058-f3b4a65da3f8",
  "c2c54b40-e919-11f1-899d-95c2b30652aa",
  "1e570c00-e951-11f1-ba86-5fec19a85cfc",
  "e4fc35f0-ea0b-11f1-ba86-5fec19a85cfc",
  "25b01640-ed11-11f1-ba86-5fec19a85cfc",
  "8ea1ef70-edca-11f1-8b4c-dbe59b5c1a41",
  "14faded0-ee91-11f1-94ca-7bb0e944c83b",
  "5eb92ae0-f28d-11f1-ad5a-25247c58fbe0",
  "41977600-f48c-11f1-afed-116a8812b9ae",
  "6df92e80-f4de-11f1-abbe-3fdc50ec21e5",
  "a2a0f600-f4e2-11f1-b398-f9e97fe4cc43",
  "4b69f380-f511-11f1-b398-f9e97fe4cc43",
  "5e938a90-f537-11f1-b398-f9e97fe4cc43",
  "292616c0-f5af-11f1-b398-f9e97fe4cc43",
  "beb3e270-f853-11f1-94a5-f5e9c8b7913e",
];
const MISSED_TOTAL_CENTS = 156300; // $1,563.00: the gap between Raisely and the site on 15 Dec 2026

function previewMissedDonations() {
  runMissedDonations(false);
}

function recoverMissedDonations() {
  runMissedDonations(true);
}

function runMissedDonations(apply) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const events = findMissedEvents();

    // Check everything before writing anything.
    let expected = 0;
    MISSED_EVENT_UUIDS.forEach(function (uuid) {
      const event = events[uuid];
      if (!event) throw new Error("Not found in ErrorLog: " + uuid + ". Nothing was changed.");
      const cents = event.data.campaignDisplayTotal;
      if (event.type !== "donation.succeeded" || event.data.mode !== "LIVE" || !Number.isInteger(cents) || cents <= 0) {
        throw new Error("Unexpected payload for " + uuid + ". Nothing was changed.");
      }
      expected += cents;
    });
    if (expected !== MISSED_TOTAL_CENTS) {
      throw new Error("Payloads add up to " + expected + ", not " + MISSED_TOTAL_CENTS + ". Nothing was changed.");
    }

    const sheet = getSheet();
    const properties = PropertiesService.getScriptProperties();
    const before = Number(properties.getProperty(TOTAL_PROPERTY) || 0);
    let total = before;
    const rows = [];

    MISSED_EVENT_UUIDS.forEach(function (uuid) {
      const donation = events[uuid].data;
      const recorded =
        eventAlreadyProcessed(sheet, uuid) || getDonationHistory(sheet, donation.uuid).netDelta !== 0;
      if (recorded) {
        console.log("Skipping, already recorded: " + uuid);
        return;
      }
      const cents = donation.campaignDisplayTotal;
      total += cents;
      rows.push([uuid, donation.uuid, "donation.succeeded", cents, total, new Date(donation.createdAt)]);
      console.log((apply ? "Adding " : "Would add ") + uuid + ": $" + (cents / 100).toFixed(2));
    });

    if (apply && rows.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 6).setValues(rows);
      properties.setProperty(TOTAL_PROPERTY, String(total));
    }

    console.log(
      (apply ? "DONE. Added " : "PREVIEW, nothing changed. Would add ") +
        rows.length +
        " donations. Total: $" +
        (before / 100).toFixed(2) +
        " -> $" +
        (total / 100).toFixed(2),
    );
  } finally {
    lock.releaseLock();
  }
}

/** The missed events by event UUID, read from the payload saved in each ErrorLog row. */
function findMissedEvents() {
  const found = {};
  SpreadsheetApp.openById(SPREADSHEET_ID)
    .getSheetByName(ERROR_SHEET_NAME)
    .getDataRange()
    .getValues()
    .forEach(function (row) {
      const match = String(row[4]).match(/payload: (\{.*\})/);
      if (!match) return;
      let event;
      try {
        event = JSON.parse(match[1]).data;
      } catch (err) {
        return;
      }
      if (event && event.data && MISSED_EVENT_UUIDS.indexOf(event.uuid) !== -1) found[event.uuid] = event;
    });
  return found;
}

/**
 * Fills the Supporters tab from Raisely's public donations feed, which goes back to the first
 * donation and includes full messages. It needs no API key and never shows surnames.
 *
 * Every added row starts with Hidden = TRUE: it counts straight away, but its name and message stay
 * off the site until you set Hidden to FALSE. Donations already in the tab are skipped. Never
 * changes the total.
 */
function addPastSupporters() {
  const url = "https://api.raisely.com/v3/donations?campaign=sams-big-brain-run&sort=createdAt&order=asc&limit=100";
  const donations = [];
  let total = 1;
  while (donations.length < total) {
    const page = JSON.parse(UrlFetchApp.fetch(url + "&offset=" + donations.length).getContentText());
    if (!page.data || page.data.length === 0) break;
    total = page.pagination.total;
    page.data.forEach(function (donation) {
      donations.push(donation);
    });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const sheet = getSupportersSheet();
    const known = {};
    sheet
      .getDataRange()
      .getValues()
      .slice(1)
      .forEach(function (row) {
        known[String(row[0])] = true;
      });

    const live = donations.filter(function (donation) {
      return donation.mode === "LIVE" && donation.status === "OK";
    });
    const rows = live
      .filter(function (donation) {
        return !known[donation.uuid];
      })
      .map(function (donation) {
        return [
          donation.uuid,
          asPlainText(displayNameFor(donation)),
          asPlainText(cleanMessage(donation.message)),
          donation.createdAt,
          true,
          false,
        ];
      });

    if (rows.length > 0) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 6).setValues(rows);
    CacheService.getScriptCache().remove(FEED_CACHE_KEY);

    const cents = live.reduce(function (sum, donation) {
      return sum + donation.campaignDisplayTotal;
    }, 0);
    console.log("DONE. Added " + rows.length + " supporters.");
    console.log("Raisely has " + live.length + " donations totalling $" + (cents / 100).toFixed(2));
  } finally {
    lock.releaseLock();
  }
}
