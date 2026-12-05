/**
 * arc's English, one export per message. A component names the messages it
 * says, so a page carries the words of the components it uses and no others.
 */

import type { ArcMessages } from "./messages.ts";

export const copy: ArcMessages["copy"] = "Copy";
export const copied: ArcMessages["copied"] = "Copied";
export const copyFailed: ArcMessages["copyFailed"] = "Could not copy";
export const inspectorItems: ArcMessages["inspectorItems"] = (count) =>
  count === 1 ? "1 item" : `${String(count)} items`;
export const inspectorFields: ArcMessages["inspectorFields"] = (count) =>
  count === 1 ? "1 field" : `${String(count)} fields`;
export const inspectorShowAll: ArcMessages["inspectorShowAll"] = (length) =>
  `Show all ${String(length)} characters`;
export const inspectorShowLess: ArcMessages["inspectorShowLess"] = "Show less";
export const inspectorCopyValue: ArcMessages["inspectorCopyValue"] = "Copy value";
export const inspectorCopyPath: ArcMessages["inspectorCopyPath"] = "Copy path";
export const schemaAddField: ArcMessages["schemaAddField"] = (field) => `Add ${field}`;
export const schemaRemoveField: ArcMessages["schemaRemoveField"] = (field) => `Remove ${field}`;
export const schemaNoItems: ArcMessages["schemaNoItems"] = "No items";
export const schemaItem: ArcMessages["schemaItem"] = (position) => `Item ${String(position)}`;
export const schemaMoveUp: ArcMessages["schemaMoveUp"] = (item) => `Move ${item} up`;
export const schemaMoveDown: ArcMessages["schemaMoveDown"] = (item) => `Move ${item} down`;
export const schemaRemove: ArcMessages["schemaRemove"] = (item) => `Remove ${item}`;
export const schemaAddItem: ArcMessages["schemaAddItem"] = "Add item";
export const copyCode: ArcMessages["copyCode"] = "Copy code";
export const terminal: ArcMessages["terminal"] = "Terminal";
export const codePhrases: ArcMessages["codePhrases"] = {};
export const templateTokens: ArcMessages["templateTokens"] = "Names";
export const secret: ArcMessages["secret"] = "Secret";
export const variable: ArcMessages["variable"] = "Variable";
export const unknownTokens: ArcMessages["unknownTokens"] = (names) =>
  names.length === 1
    ? `${names[0] ?? ""} is not defined here.`
    : `${names.join(", ")} are not defined here.`;
export const schemaRequired: ArcMessages["schemaRequired"] = "Required";
export const schemaDeprecated: ArcMessages["schemaDeprecated"] = "Deprecated";
export const schemaOneOf: ArcMessages["schemaOneOf"] = "One of";
export const schemaDefault: ArcMessages["schemaDefault"] = "Default";
export const schemaShowProperties: ArcMessages["schemaShowProperties"] = (count) =>
  count === 1 ? "Show 1 property" : `Show ${String(count)} properties`;
export const schemaShowShapes: ArcMessages["schemaShowShapes"] = (count) =>
  `Show its ${String(count)} shapes`;
export const schemaVariantsIntro: ArcMessages["schemaVariantsIntro"] = "And one of these shapes:";
export const schemaArrayOf: ArcMessages["schemaArrayOf"] = (item) => `array of ${item}`;
export const schemaTupleOf: ArcMessages["schemaTupleOf"] = (items, rest) =>
  `[${[...items, ...(rest === undefined ? [] : [`...${rest}`])].join(", ")}]`;
export const schemaMapOf: ArcMessages["schemaMapOf"] = (value) => `map of ${value}`;
export const schemaOrNull: ArcMessages["schemaOrNull"] = (type) => `${type} or null`;
export const schemaEither: ArcMessages["schemaEither"] = (types) => types.join(" or ");
export const schemaAny: ArcMessages["schemaAny"] = "any";
export const schemaOneOfSeveral: ArcMessages["schemaOneOfSeveral"] = "one of several";
export const schemaVariant: ArcMessages["schemaVariant"] = "Variant";
export const log: ArcMessages["log"] = "Log";
export const logLevels: ArcMessages["logLevels"] = "Levels";
export const logSearch: ArcMessages["logSearch"] = "Search the log";
export const logFollow: ArcMessages["logFollow"] = "Follow";
export const logJumpToLatest: ArcMessages["logJumpToLatest"] = "Jump to the latest";
export const copyLog: ArcMessages["copyLog"] = "Copy the log";
export const logError: ArcMessages["logError"] = "error";
export const logWarning: ArcMessages["logWarning"] = "warn";
export const logInfo: ArcMessages["logInfo"] = "info";
export const logLog: ArcMessages["logLog"] = "log";
export const logDebug: ArcMessages["logDebug"] = "debug";
export const logExpand: ArcMessages["logExpand"] = "Show formatted";
export const logCollapse: ArcMessages["logCollapse"] = "Hide formatted";
export const logLoading: ArcMessages["logLoading"] = "Loading the log…";
export const logEmpty: ArcMessages["logEmpty"] = "Nothing logged";
export const logNoMatches: ArcMessages["logNoMatches"] = "No lines match";
export const logMatches: ArcMessages["logMatches"] = (count) =>
  count === 1 ? "1 line matches" : `${String(count)} lines match`;
export const logClear: ArcMessages["logClear"] = "Clear the console";
export const logPreserve: ArcMessages["logPreserve"] = "Preserve log";
export const logTimestamps: ArcMessages["logTimestamps"] = "Timestamps";
export const logContext: ArcMessages["logContext"] = "Context";
export const logAllContexts: ArcMessages["logAllContexts"] = "All contexts";
export const logPrompt: ArcMessages["logPrompt"] = "Expression to run";
export const logInput: ArcMessages["logInput"] = "input";
export const logResult: ArcMessages["logResult"] = "result";
export const logRepeated: ArcMessages["logRepeated"] = (count) => `Repeated ${String(count)} times`;
export const logOpenLocation: ArcMessages["logOpenLocation"] = (location) => `Open ${location}`;
export const logShowStack: ArcMessages["logShowStack"] = "Show the stack";
export const logHideStack: ArcMessages["logHideStack"] = "Hide the stack";
export const logLibraryFrames: ArcMessages["logLibraryFrames"] = (count) =>
  count === 1 ? "1 library frame" : `${String(count)} library frames`;
export const logOpenValue: ArcMessages["logOpenValue"] = "Expand";
export const logCloseValue: ArcMessages["logCloseValue"] = "Collapse";
export const logIndex: ArcMessages["logIndex"] = "(index)";
export const repl: ArcMessages["repl"] = "Console";
export const replInput: ArcMessages["replInput"] = "Code to run";
export const replRun: ArcMessages["replRun"] = "Run";
export const replStop: ArcMessages["replStop"] = "Stop";
export const replClear: ArcMessages["replClear"] = "Clear";
export const replCopy: ArcMessages["replCopy"] = "Copy output";
export const replRunning: ArcMessages["replRunning"] = "Running";
export const replStopped: ArcMessages["replStopped"] = "Stopped";
export const replEmpty: ArcMessages["replEmpty"] = "Type code and press Enter to run it.";
export const replResult: ArcMessages["replResult"] = "Result";
export const replStdout: ArcMessages["replStdout"] = "Output";
export const replStderr: ArcMessages["replStderr"] = "Error output";
export const replError: ArcMessages["replError"] = "Error";
export const replInfo: ArcMessages["replInfo"] = "Note";
export const replEcho: ArcMessages["replEcho"] = "Ran";
export const closeTab: ArcMessages["closeTab"] = (label) => `Close ${label}`;
export const closeOtherTabs: ArcMessages["closeOtherTabs"] = "Close others";
export const closeTabsAfter: ArcMessages["closeTabsAfter"] = "Close the ones after";
export const closeAllTabs: ArcMessages["closeAllTabs"] = "Close all";
export const pinTab: ArcMessages["pinTab"] = "Pin";
export const unpinTab: ArcMessages["unpinTab"] = "Unpin";
export const pinnedTab: ArcMessages["pinnedTab"] = "Pinned";
export const previewTab: ArcMessages["previewTab"] = "Preview";
export const moveTabEarlier: ArcMessages["moveTabEarlier"] = "Move earlier";
export const moveTabLater: ArcMessages["moveTabLater"] = "Move later";
export const tabActions: ArcMessages["tabActions"] = "Tab actions";
export const tabMoved: ArcMessages["tabMoved"] = (label, position, count) =>
  `${label} moved to ${String(position)} of ${String(count)}`;
export const files: ArcMessages["files"] = "Files";
export const newFile: ArcMessages["newFile"] = "New file";
export const newFolder: ArcMessages["newFolder"] = "New folder";
export const newFileName: ArcMessages["newFileName"] = "File name";
export const newFolderName: ArcMessages["newFolderName"] = "Folder name";
export const renameItem: ArcMessages["renameItem"] = (label) => `Rename ${label}`;
export const rename: ArcMessages["rename"] = "Rename";
export const copyPath: ArcMessages["copyPath"] = "Copy path";
export const collapseFolders: ArcMessages["collapseFolders"] = "Collapse folders";
export const fileActions: ArcMessages["fileActions"] = "File actions";
export const noFiles: ArcMessages["noFiles"] = "No files yet";
export const deleteEntryHeading: ArcMessages["deleteEntryHeading"] = (name) => `Delete ${name}?`;
export const deleteFolderDescription: ArcMessages["deleteFolderDescription"] = (count) =>
  count === 0
    ? "The folder is empty."
    : count === 1
      ? "The 1 item in it is deleted with it."
      : `The ${String(count)} items in it are deleted with it.`;
export const deleteFileDescription: ArcMessages["deleteFileDescription"] =
  "Its content is deleted with it.";
export const nameTaken: ArcMessages["nameTaken"] = (name) =>
  `${name} is already here. Choose another name.`;
export const nameInvalid: ArcMessages["nameInvalid"] =
  "A name cannot be empty, a dot, or hold a slash.";
export const moveIntoItself: ArcMessages["moveIntoItself"] = "A folder cannot move into itself.";
export const original: ArcMessages["original"] = "Original";
export const modified: ArcMessages["modified"] = "Modified";
export const breadcrumb: ArcMessages["breadcrumb"] = "Breadcrumb";
export const showFullPath: ArcMessages["showFullPath"] = "Show the full path";
export const mainNavigation: ArcMessages["mainNavigation"] = "Main";
export const skipToContent: ArcMessages["skipToContent"] = "Skip to content";
export const commandMenu: ArcMessages["commandMenu"] = "Command menu";
export const commandMenuDescription: ArcMessages["commandMenuDescription"] =
  "Search for a page or an action.";
export const commandPlaceholder: ArcMessages["commandPlaceholder"] = "Type a command or search...";
export const noResults: ArcMessages["noResults"] = "No results found.";
export const recent: ArcMessages["recent"] = "Recent";
export const searching: ArcMessages["searching"] = "Searching…";
export const searchingIn: ArcMessages["searchingIn"] = (heading) => `Searching ${heading}`;
export const noMatchesIn: ArcMessages["noMatchesIn"] = (heading) => `No matches in ${heading}`;
export const searchFailed: ArcMessages["searchFailed"] = (heading) =>
  `${heading} could not be searched`;
export const showMoreIn: ArcMessages["showMoreIn"] = (heading) => `Show more ${heading}`;
export const resultCount: ArcMessages["resultCount"] = (count) =>
  count === 1 ? "1 result" : `${String(count)} results`;
const continue_: ArcMessages["continue"] = "Continue";
export const cancel: ArcMessages["cancel"] = "Cancel";
export const save: ArcMessages["save"] = "Save";
export const close: ArcMessages["close"] = "Close";
export const selectAll: ArcMessages["selectAll"] = "Select all";
export const selectRow: ArcMessages["selectRow"] = "Select";
export const loadingMore: ArcMessages["loadingMore"] = "Loading more";
export const previousPage: ArcMessages["previousPage"] = "Previous page";
export const nextPage: ArcMessages["nextPage"] = "Next page";
export const page: ArcMessages["page"] = (which, pages) =>
  `Page ${String(which)} of ${String(pages)}`;
export const pagination: ArcMessages["pagination"] = "Pages";
export const details: ArcMessages["details"] = "Details";
export const previousRecord: ArcMessages["previousRecord"] = "Previous";
export const nextRecord: ArcMessages["nextRecord"] = "Next";
export const recordPosition: ArcMessages["recordPosition"] = (position, count) =>
  `${String(position)} of ${String(count)}`;
export const backToList: ArcMessages["backToList"] = "Back to the list";
export const selectItemOf: ArcMessages["selectItemOf"] = (name) => `Select ${name}`;
export const resizeColumn: ArcMessages["resizeColumn"] = "Resize column";
export const nothingHere: ArcMessages["nothingHere"] = "Nothing here yet";
export const filters: ArcMessages["filters"] = "Filters";
export const clearFilters: ArcMessages["clearFilters"] = "Clear filters";
export const view: ArcMessages["view"] = "View";
export const columns: ArcMessages["columns"] = "Columns";
export const selected: ArcMessages["selected"] = (count) => `${String(count)} selected`;
export const clearSelection: ArcMessages["clearSelection"] = "Clear selection";
export const selection: ArcMessages["selection"] = "Selection";
export const actions: ArcMessages["actions"] = "Actions";
export const actionsFor: ArcMessages["actionsFor"] = (name) =>
  name === "" ? "Actions" : `Actions for ${name}`;
export const showing: ArcMessages["showing"] = (shown) => `Showing ${shown}`;
export const showingAll: ArcMessages["showingAll"] = (shown) => `Showing ${shown}, all loaded`;
export const showingOf: ArcMessages["showingOf"] = (shown, total) => `Showing ${shown} of ${total}`;
export const couldNotLoad: ArcMessages["couldNotLoad"] = (label) =>
  `Could not load ${label.toLocaleLowerCase("en")}`;
export const requestId: ArcMessages["requestId"] = (id) => `Request ID ${id}`;
export const tryAgain: ArcMessages["tryAgain"] = "Try again";
export const totals: ArcMessages["totals"] = "Totals";
export const bulkProgress: ArcMessages["bulkProgress"] = (settled, total) =>
  `${String(settled)} of ${String(total)} done`;
export const appliesTo: ArcMessages["appliesTo"] = (count, total) =>
  `applies to ${String(count)} of ${String(total)}`;
export const bulkPartial: ArcMessages["bulkPartial"] = (done, total, reason) =>
  `${String(done)} of ${String(total)} went through. ${reason}`;
export const retryFailed: ArcMessages["retryFailed"] = "Retry failed";
export const filtersApplied: ArcMessages["filtersApplied"] = (count) =>
  count === 1 ? "1 filter applied" : `${String(count)} filters applied`;
export const clearFilter: ArcMessages["clearFilter"] = "Clear filter";
export const searchOptions: ArcMessages["searchOptions"] = (label) =>
  `Search ${label.toLocaleLowerCase("en")}`;
export const anyTime: ArcMessages["anyTime"] = "Any time";
export const since: ArcMessages["since"] = (day) => `Since ${day}`;
export const until: ArcMessages["until"] = (day) => `Until ${day}`;
export const views: ArcMessages["views"] = "Views";
export const viewEdited: ArcMessages["viewEdited"] = (name) => `${name} (edited)`;
export const yourViews: ArcMessages["yourViews"] = "Your views";
export const sharedViews: ArcMessages["sharedViews"] = "Shared";
export const saveAsView: ArcMessages["saveAsView"] = "Save as a new view…";
export const updateView: ArcMessages["updateView"] = (name) => `Update ${name}`;
export const renameView: ArcMessages["renameView"] = "Rename or share…";
export const openOnView: ArcMessages["openOnView"] = "Open the list on it";
export const stopOpeningOnView: ArcMessages["stopOpeningOnView"] = "Stop opening on it";
export const opensByDefault: ArcMessages["opensByDefault"] = "Opens by default";
export const copyViewLink: ArcMessages["copyViewLink"] = "Copy link";
export const deleteView: ArcMessages["deleteView"] = "Delete view";
export const saveView: ArcMessages["saveView"] = "Save view";
export const changeView: ArcMessages["changeView"] = (name) => `Change ${name}`;
export const saveViewDescription: ArcMessages["saveViewDescription"] =
  "The list's filters, sort and columns as they are now, under a name.";
export const changeViewDescription: ArcMessages["changeViewDescription"] =
  "Its filters stay as they are; Update in the Views menu saves the list as it is set up now.";
export const viewName: ArcMessages["viewName"] = "Name";
export const viewNamePlaceholder: ArcMessages["viewNamePlaceholder"] = "Failing in production";
export const shareView: ArcMessages["shareView"] = "Share with everyone";
export const shareViewHint: ArcMessages["shareViewHint"] =
  "Everyone who sees this list sees it in their Views menu.";
export const openOnViewHint: ArcMessages["openOnViewHint"] =
  "The list opens on this view when its address names none.";
export const timeRange: ArcMessages["timeRange"] = "Time range";
export const lastHours: ArcMessages["lastHours"] = (hours) =>
  hours === 1 ? "Last hour" : `Last ${String(hours)} hours`;
export const customRange: ArcMessages["customRange"] = "Custom";
export const live: ArcMessages["live"] = "Live";
export const rangeFrom: ArcMessages["rangeFrom"] = "From";
export const rangeTo: ArcMessages["rangeTo"] = "To";
export const rangeOrder: ArcMessages["rangeOrder"] = "The end has to come after the start";
export const fromScope: ArcMessages["fromScope"] = (owner) => `From ${owner}`;
export const editIn: ArcMessages["editIn"] = "Read only here. Edit them in";
export const noneInScope: ArcMessages["noneInScope"] = "None.";
export const discardHeading: ArcMessages["discardHeading"] = "Discard unsaved changes?";
export const discardDescription: ArcMessages["discardDescription"] =
  "What you changed here has not been saved.";
export const discard: ArcMessages["discard"] = "Discard";
export const keepEditing: ArcMessages["keepEditing"] = "Keep editing";
export const savedWhenOnline: ArcMessages["savedWhenOnline"] = "Offline. Saves when you reconnect";
export const notSavedYet: ArcMessages["notSavedYet"] = "Not saved yet";
export const settingNotChanged: ArcMessages["settingNotChanged"] = "The setting was not changed";
export const alsoTurnedOn: ArcMessages["alsoTurnedOn"] = (features) =>
  `Also turned on: ${features}`;
export const alsoTurnedOff: ArcMessages["alsoTurnedOff"] = (features) =>
  `Also turned off: ${features}`;
export const needsFeature: ArcMessages["needsFeature"] = (features) => `Needs ${features}`;
export const recordNotLoaded: ArcMessages["recordNotLoaded"] = "This could not be loaded";
export const errorSummary: ArcMessages["errorSummary"] = "There is a problem";
export const errorSummaryItem: ArcMessages["errorSummaryItem"] = (label, message) =>
  message === "" ? label : `${label}: ${message}`;
export const unsavedChanges: ArcMessages["unsavedChanges"] = "Unsaved changes";
export const discardChanges: ArcMessages["discardChanges"] = "Discard changes";
export const calendarFeedLink: ArcMessages["calendarFeedLink"] = "Calendar link";
export const calendarFeedCopy: ArcMessages["calendarFeedCopy"] = "Copy the calendar link";
export const calendarFeedOpenIn: ArcMessages["calendarFeedOpenIn"] = "Add to a calendar";
export const calendarGoogle: ArcMessages["calendarGoogle"] = "Google Calendar";
export const calendarApple: ArcMessages["calendarApple"] = "Apple Calendar";
export const calendarOutlook: ArcMessages["calendarOutlook"] = "Outlook";
export const calendarFeedOnce: ArcMessages["calendarFeedOnce"] =
  "The link is shown this once. Anyone who has it sees this calendar, so keep it to yourself.";
export const calendarFeedMake: ArcMessages["calendarFeedMake"] = "Make a calendar link";
export const calendarFeedMade: ArcMessages["calendarFeedMade"] = "Link made";
export const calendarFeedLastRead: ArcMessages["calendarFeedLastRead"] = "Last read by a calendar";
export const calendarFeedNeverRead: ArcMessages["calendarFeedNeverRead"] = "Not yet";
export const calendarFeedDelay: ArcMessages["calendarFeedDelay"] =
  "Calendar apps check a subscription every few hours, so changes show up late.";
export const calendarReset: ArcMessages["calendarReset"] = "Make a new link";
export const calendarResetTitle: ArcMessages["calendarResetTitle"] = "Make a new calendar link?";
export const calendarResetDescription: ArcMessages["calendarResetDescription"] =
  "The current link stops working, and calendars subscribed to it stop updating.";
export const notificationKind: ArcMessages["notificationKind"] = "Notification";
export const preferenceAll: ArcMessages["preferenceAll"] = (group, channel) =>
  `All of ${group}: ${channel}`;
export const preferenceCell: ArcMessages["preferenceCell"] = (kind, channel) =>
  `${kind}: ${channel}`;
export const mixed: ArcMessages["mixed"] = "Mixed";
export const clockZone: ArcMessages["clockZone"] = "Time zone";
export const clockLocalZone: ArcMessages["clockLocalZone"] = "Your time zone";
export const clockUtcHint: ArcMessages["clockUtcHint"] = "One clock for everyone, as logs keep.";
export const clockHours: ArcMessages["clockHours"] = "Clock";
export const clockTwelve: ArcMessages["clockTwelve"] = "12-hour";
export const clockTwentyFour: ArcMessages["clockTwentyFour"] = "24-hour";
export const weekStart: ArcMessages["weekStart"] = "Week starts on";
export const weekStartLocale: ArcMessages["weekStartLocale"] = "As your language has it";
export const everyMinute: ArcMessages["everyMinute"] = "Every minute";
export const hourly: ArcMessages["hourly"] = "Hourly";
export const daily: ArcMessages["daily"] = "Daily";
export const weekly: ArcMessages["weekly"] = "Weekly";
export const everyInterval: ArcMessages["everyInterval"] = (span) => `Every ${span}`;
export const themeNotSaved: ArcMessages["themeNotSaved"] =
  "The theme was not saved to your account";
export const typeToConfirm: ArcMessages["typeToConfirm"] = (text) => `To confirm, type ${text}`;
export const checkingDependents: ArcMessages["checkingDependents"] = "Checking what depends on it…";
export const blockedTitle: ArcMessages["blockedTitle"] = "This can't be deleted yet";
export const blockedDescription: ArcMessages["blockedDescription"] =
  "These depend on it. Change or remove them first.";
export const dependsOnIt: ArcMessages["dependsOnIt"] = (count) =>
  count === 1 ? "1 item depends on it:" : `${String(count)} items depend on it:`;
export const andMore: ArcMessages["andMore"] = (count) => `and ${String(count)} more`;
export const dependentsFailed: ArcMessages["dependentsFailed"] =
  "What depends on it could not be checked";
export const loading: ArcMessages["loading"] = "Loading";
export const modalFailed: ArcMessages["modalFailed"] = "This could not be opened";
export const allDone: ArcMessages["allDone"] = "All done";
export const restrictedHeading: ArcMessages["restrictedHeading"] = "Nothing to show you";
export const askAnAdmin: ArcMessages["askAnAdmin"] = "Ask an admin for access.";
export const askForAccess: ArcMessages["askForAccess"] = (names) => `Ask ${names} for access.`;
export const noMatchesHeading: ArcMessages["noMatchesHeading"] = "No matches";
export const noMatchesDescription: ArcMessages["noMatchesDescription"] =
  "Nothing matches these filters. Clear them to see everything.";
export const nextSteps: ArcMessages["nextSteps"] = "Next steps";
export const statusHeading: ArcMessages["statusHeading"] = (kind) =>
  ({
    "not-found": "Nothing here",
    forbidden: "You can't open this page",
    gone: "This is gone",
    "signed-out": "Your session has ended",
    offline: "You're offline",
    unreachable: "Can't reach the server",
    failed: "This page failed to load",
  })[kind];
export const statusDescription: ArcMessages["statusDescription"] = (kind) =>
  ({
    "not-found": "The page does not exist, or you do not have access to it.",
    forbidden: "Your account does not have access to it. Ask an admin if you need it.",
    gone: "It was deleted or moved, and is no longer here.",
    "signed-out": "Sign in again to carry on where you were.",
    offline: "Check your connection. The page loads once it is back.",
    unreachable: "It may be restarting. Try again in a moment.",
    failed: "Something went wrong while showing this page.",
  })[kind];
export const goHome: ArcMessages["goHome"] = "Go home";
export const goBack: ArcMessages["goBack"] = "Go back";
export const errorDetails: ArcMessages["errorDetails"] = "Details";
export const none: ArcMessages["none"] = "None";
export const notSet: ArcMessages["notSet"] = "Not set";
export const noLimit: ArcMessages["noLimit"] = "No limit";
export const nobody: ArcMessages["nobody"] = "Nobody yet";
export const notRecorded: ArcMessages["notRecorded"] = "Not recorded";
export const notApplicable: ArcMessages["notApplicable"] = "Not applicable";
export const timeLeft: ArcMessages["timeLeft"] = (duration) => `${duration} left`;
export const timeUp: ArcMessages["timeUp"] = "Time is up";
export const sessionEndsIn: ArcMessages["sessionEndsIn"] = (time) => `Your session ends in ${time}`;
export const sessionIdle: ArcMessages["sessionIdle"] =
  "Nothing is using it. Keep it alive to carry on.";
export const sessionLimit: ArcMessages["sessionLimit"] =
  "It has reached its time limit. Extend it to carry on.";
export const keepAlive: ArcMessages["keepAlive"] = "Keep alive";
export const extendSession: ArcMessages["extendSession"] = "Extend";
export const sessionEnded: ArcMessages["sessionEnded"] = "Your session has ended";
export const restoreNamed: ArcMessages["restoreNamed"] = (name) => `Restore ${name}`;
export const archivedOn: ArcMessages["archivedOn"] = (by, date) =>
  by === undefined ? `Archived on ${date}.` : `Archived by ${by} on ${date}.`;
export const deletedOn: ArcMessages["deletedOn"] = (by, date) =>
  by === undefined ? `Deleted on ${date}.` : `Deleted by ${by} on ${date}.`;
export const archivedHint: ArcMessages["archivedHint"] =
  "Its history stays; nothing in it runs or changes.";
export const deletedHint: ArcMessages["deletedHint"] =
  "It does nothing while deleted. Restore it to use it again.";
export const purgedIn: ArcMessages["purgedIn"] = (time) => `It is removed for good ${time}.`;
export const reviewStage: ArcMessages["reviewStage"] = "Review state";
export const stageName: ArcMessages["stageName"] = (stage) =>
  ({ none: "Not started", draft: "Draft", review: "In review", completed: "Completed" })[stage];
export const startDocument: ArcMessages["startDocument"] = "Start";
export const documentLocked: ArcMessages["documentLocked"] =
  "Completed, so it cannot be changed. Set it back to draft or in review to edit it.";
export const publish: ArcMessages["publish"] = "Publish";
export const saveBeforePublishing: ArcMessages["saveBeforePublishing"] =
  "Save the changes before publishing.";
export const theme: ArcMessages["theme"] = "Theme";
export const light: ArcMessages["light"] = "Light";
export const dark: ArcMessages["dark"] = "Dark";
export const system: ArcMessages["system"] = "System";
export const showPassword: ArcMessages["showPassword"] = "Show password";
export const hidePassword: ArcMessages["hidePassword"] = "Hide password";
export const selectPlaceholder: ArcMessages["selectPlaceholder"] = "Select";
export const noMatches: ArcMessages["noMatches"] = "No matches";
export const searchTimeZones: ArcMessages["searchTimeZones"] = "Search time zones";
export const trend: ArcMessages["trend"] = (count, first, last, lowest, highest) =>
  `Trend over ${count} values, from ${first} to ${last}; lowest ${lowest}, highest ${highest}`;
export const remove: ArcMessages["remove"] = "Remove";
export const showAll: ArcMessages["showAll"] = (count) => `Show all (${String(count)})`;
export const showLess: ArcMessages["showLess"] = "Show less";
export const clearAll: ArcMessages["clearAll"] = "Clear all";
export const added: ArcMessages["added"] = (value) => `Added ${value}`;
export const duplicateTag: ArcMessages["duplicateTag"] = (tag) => `${tag} is already added`;
export const tooManyTags: ArcMessages["tooManyTags"] = (max) => `No more than ${String(max)}`;
export const chooseTime: ArcMessages["chooseTime"] = "Choose a time";
export const pickDates: ArcMessages["pickDates"] = "Pick dates";
export const chooseDates: ArcMessages["chooseDates"] = "Choose a range of dates";
export const presets: ArcMessages["presets"] = "Presets";
export const today: ArcMessages["today"] = "Today";
export const lastDays: ArcMessages["lastDays"] = (days) => `Last ${String(days)} days`;
export const colourArea: ArcMessages["colourArea"] = "Colour";
export const colourSwatches: ArcMessages["colourSwatches"] = "Colour swatches";
export const hex: ArcMessages["hex"] = "Hex";
export const pickFromScreen: ArcMessages["pickFromScreen"] = "Pick a colour from the screen";
export const pickColour: ArcMessages["pickColour"] = "Pick a colour";
export const country: ArcMessages["country"] = "Country";
export const invalidPhone: ArcMessages["invalidPhone"] = "Enter a phone number with its area code";
export const minimum: ArcMessages["minimum"] = "Minimum";
export const maximum: ArcMessages["maximum"] = "Maximum";
export const stars: ArcMessages["stars"] = (count) =>
  count === 1 ? "1 star" : `${String(count)} stars`;
export const rated: ArcMessages["rated"] = (value, max) => `Rated ${value} out of ${max}`;
export const dropZone: ArcMessages["dropZone"] = "Upload files";
export const dropFiles: ArcMessages["dropFiles"] = "Drop files here";
export const chooseFiles: ArcMessages["chooseFiles"] = "Choose files";
export const acceptedTypes: ArcMessages["acceptedTypes"] = (types) => `Accepts ${types}`;
export const maxFileSize: ArcMessages["maxFileSize"] = (size) => `Up to ${size} each`;
export const fileTypeNotAllowed: ArcMessages["fileTypeNotAllowed"] = (name) =>
  `${name} is not a type this accepts`;
export const fileTooLarge: ArcMessages["fileTooLarge"] = (name, size) =>
  `${name} is larger than ${size}`;
export const tooManyFiles: ArcMessages["tooManyFiles"] = (max) =>
  `No more than ${String(max)} files at once`;
export const uploads: ArcMessages["uploads"] = "Uploads";
export const queued: ArcMessages["queued"] = "Waiting";
export const uploading: ArcMessages["uploading"] = "Uploading";
export const uploadDone: ArcMessages["uploadDone"] = "Uploaded";
export const cancelled: ArcMessages["cancelled"] = "Cancelled";
export const uploaded: ArcMessages["uploaded"] = (name) => `${name} uploaded`;
export const uploadFailed: ArcMessages["uploadFailed"] = (name) => `${name} could not be uploaded`;
export const uploadingFile: ArcMessages["uploadingFile"] = (name) => `Uploading ${name}`;
export const retryUpload: ArcMessages["retryUpload"] = (name) => `Retry ${name}`;
export const cancelUpload: ArcMessages["cancelUpload"] = (name) => `Cancel ${name}`;
export const removeFile: ArcMessages["removeFile"] = (name) => `Remove ${name}`;
export const moreOptions: ArcMessages["moreOptions"] = "More options";
export const moreActions: ArcMessages["moreActions"] = "More actions";
export const dismiss: ArcMessages["dismiss"] = "Dismiss";
export const stepOf: ArcMessages["stepOf"] = (step, total) => `${step} of ${total}`;
export const skipTour: ArcMessages["skipTour"] = "Skip tour";
export const back: ArcMessages["back"] = "Back";
export const next: ArcMessages["next"] = "Next";
export const done: ArcMessages["done"] = "Done";
export const opensInNewTab: ArcMessages["opensInNewTab"] = "opens in a new tab";
export const showMore: ArcMessages["showMore"] = "Show more";
export const moreTabs: ArcMessages["moreTabs"] = "More";
export const scrollBackward: ArcMessages["scrollBackward"] = "Scroll back";
export const scrollForward: ArcMessages["scrollForward"] = "Scroll forward";
export const completed: ArcMessages["completed"] = "Completed";
export const hasErrors: ArcMessages["hasErrors"] = "Has errors";
export const optional: ArcMessages["optional"] = "Optional";
export const firstPage: ArcMessages["firstPage"] = "First page";
export const lastPage: ArcMessages["lastPage"] = "Last page";
export const goToPage: ArcMessages["goToPage"] = (which) => `Page ${String(which)}`;
export const pageRange: ArcMessages["pageRange"] = (from, to, total) => `${from}–${to} of ${total}`;
export const pageSize: ArcMessages["pageSize"] = "Rows per page";
export const onThisPage: ArcMessages["onThisPage"] = "On this page";
export const loadMore: ArcMessages["loadMore"] = "Load more";
export const moreCount: ArcMessages["moreCount"] = (count) => `${String(count)} more`;
export const newItem: ArcMessages["newItem"] = "New";
export const newCount: ArcMessages["newCount"] = (count) => `${count} new`;
export const online: ArcMessages["online"] = "Online";
export const away: ArcMessages["away"] = "Away";
export const doNotDisturb: ArcMessages["doNotDisturb"] = "Do not disturb";
export const offline: ArcMessages["offline"] = "Offline";
export const imageUnavailable: ArcMessages["imageUnavailable"] = "Image unavailable";
export const imageViewer: ArcMessages["imageViewer"] = "Image viewer";
export const previousImage: ArcMessages["previousImage"] = "Previous image";
export const nextImage: ArcMessages["nextImage"] = "Next image";
export const imageOf: ArcMessages["imageOf"] = (index, total) => `Image ${index} of ${total}`;
export const zoomIn: ArcMessages["zoomIn"] = "Zoom in";
export const zoomOut: ArcMessages["zoomOut"] = "Zoom out";
export const slideOf: ArcMessages["slideOf"] = (index, total) => `Slide ${index} of ${total}`;
export const chooseSlide: ArcMessages["chooseSlide"] = "Choose a slide";
export const pause: ArcMessages["pause"] = "Pause";
export const play: ArcMessages["play"] = "Play";
export const showDataTable: ArcMessages["showDataTable"] = "Show data table";
export const hideDataTable: ArcMessages["hideDataTable"] = "Hide data table";
export const chartValue: ArcMessages["chartValue"] = "Value";
export const chartCategory: ArcMessages["chartCategory"] = "Category";
export const chartStage: ArcMessages["chartStage"] = "Stage";
export const chartShare: ArcMessages["chartShare"] = "Share";
export const chartLess: ArcMessages["chartLess"] = "Less";
export const chartMore: ArcMessages["chartMore"] = "More";
export const shareOfFirst: ArcMessages["shareOfFirst"] = (share) => `${share} of the first stage`;
export const comments: ArcMessages["comments"] = "Comments";
export const comment: ArcMessages["comment"] = "Comment";
export const newComment: ArcMessages["newComment"] = "New comment";
export const commentPlaceholder: ArcMessages["commentPlaceholder"] = "Add a comment, @ to mention";
export const reply: ArcMessages["reply"] = "Reply";
export const replyPlaceholder: ArcMessages["replyPlaceholder"] = "Reply, @ to mention";
export const editComment: ArcMessages["editComment"] = "Edit comment";
export const edit: ArcMessages["edit"] = "Edit";
const delete_: ArcMessages["delete"] = "Delete";
export const edited: ArcMessages["edited"] = "(edited)";
export const sending: ArcMessages["sending"] = "Sending…";
export const sendFailed: ArcMessages["sendFailed"] = "Not sent";
export const editFailed: ArcMessages["editFailed"] = "The change was not saved";
export const deleteFailed: ArcMessages["deleteFailed"] = "It could not be deleted";
export const retry: ArcMessages["retry"] = "Retry";
export const you: ArcMessages["you"] = "You";
export const commentActions: ArcMessages["commentActions"] = (author) =>
  `Actions for ${author}'s comment`;
export const deleteCommentHeading: ArcMessages["deleteCommentHeading"] = "Delete the comment?";
export const deleteCommentDescription: ArcMessages["deleteCommentDescription"] =
  "It is removed for everyone, and cannot be brought back.";
export const reactions: ArcMessages["reactions"] = "Reactions";
export const addReaction: ArcMessages["addReaction"] = "Add a reaction";
export const reactedWith: ArcMessages["reactedWith"] = (emoji, count, who) =>
  `${emoji}, ${count === 1 ? "1 reaction" : `${String(count)} reactions`}${who === undefined ? "" : ` from ${who}`}`;
export const mentionSuggestions: ArcMessages["mentionSuggestions"] = "People to mention";
export const threadBy: ArcMessages["threadBy"] = (author) => `Thread by ${author}`;
export const threadOn: ArcMessages["threadOn"] = (anchor) => `On “${anchor}”`;
export const showAnchor: ArcMessages["showAnchor"] = (anchor) => `Show “${anchor}”`;
export const detachedAnchor: ArcMessages["detachedAnchor"] = "What this was on has changed";
export const resolve: ArcMessages["resolve"] = "Resolve";
export const reopen: ArcMessages["reopen"] = "Reopen";
export const resolved: ArcMessages["resolved"] = "Resolved";
export const openThreads: ArcMessages["openThreads"] = "Open";
export const resolvedThreads: ArcMessages["resolvedThreads"] = "Resolved";
export const allThreads: ArcMessages["allThreads"] = "All";
export const noComments: ArcMessages["noComments"] = "No comments yet";
export const mediaControls: ArcMessages["mediaControls"] = "Media controls";
export const seek: ArcMessages["seek"] = "Seek";
export const timeOf: ArcMessages["timeOf"] = (time, total) => `${time} of ${total}`;
export const mute: ArcMessages["mute"] = "Mute";
export const unmute: ArcMessages["unmute"] = "Unmute";
export const volume: ArcMessages["volume"] = "Volume";
export const chapters: ArcMessages["chapters"] = "Chapters";
export const chapterNow: ArcMessages["chapterNow"] = (title) => `Chapter: ${title}`;
export const playbackSpeed: ArcMessages["playbackSpeed"] = "Playback speed";
export const normalSpeed: ArcMessages["normalSpeed"] = "Normal";
export const captions: ArcMessages["captions"] = "Captions";
export const captionsOff: ArcMessages["captionsOff"] = "Off";
export const transcript: ArcMessages["transcript"] = "Transcript";
export const pictureInPicture: ArcMessages["pictureInPicture"] = "Picture in picture";
export const exitPictureInPicture: ArcMessages["exitPictureInPicture"] = "Exit picture in picture";
export const fullscreen: ArcMessages["fullscreen"] = "Full screen";
export const exitFullscreen: ArcMessages["exitFullscreen"] = "Exit full screen";
export const recordAudio: ArcMessages["recordAudio"] = "Record audio";
export const recordVideo: ArcMessages["recordVideo"] = "Record video";
export const microphone: ArcMessages["microphone"] = "microphone";
export const camera: ArcMessages["camera"] = "camera";
export const recorderIntro: ArcMessages["recorderIntro"] = (device) =>
  `Recording uses your ${device}. Nothing is kept until you use it.`;
export const turnOn: ArcMessages["turnOn"] = (device) => `Turn on the ${device}`;
export const permissionDenied: ArcMessages["permissionDenied"] = (device) =>
  `The ${device} is blocked`;
export const permissionHelp: ArcMessages["permissionHelp"] = (device) =>
  `Allow the ${device} for this site in the browser's address bar or settings, then try again.`;
export const deviceMissing: ArcMessages["deviceMissing"] = (device) => `No ${device} was found`;
export const recordingUnsupported: ArcMessages["recordingUnsupported"] =
  "This browser cannot record here";
export const chooseDevice: ArcMessages["chooseDevice"] = (device) => `Choose a ${device}`;
export const cameraPreview: ArcMessages["cameraPreview"] = "Camera preview";
export const startRecording: ArcMessages["startRecording"] = "Record";
export const stopRecording: ArcMessages["stopRecording"] = "Stop";
export const recordingStarted: ArcMessages["recordingStarted"] = "Recording";
export const recordedFor: ArcMessages["recordedFor"] = (duration) => `Recorded ${duration}`;
export const recordingPreview: ArcMessages["recordingPreview"] = "Recording";
export const recordAgain: ArcMessages["recordAgain"] = "Record again";
export const useRecording: ArcMessages["useRecording"] = "Use recording";
export const attachFailed: ArcMessages["attachFailed"] =
  "The recording could not be used. Try again.";
export const versionHistory: ArcMessages["versionHistory"] = "Version history";
export const versions: ArcMessages["versions"] = "Versions";
export const currentVersion: ArcMessages["currentVersion"] = "Current";
export const previousVersion: ArcMessages["previousVersion"] = "The version before";
export const preview: ArcMessages["preview"] = "Preview";
export const compare: ArcMessages["compare"] = "Compare";
export const compareWith: ArcMessages["compareWith"] = "Compare with";
export const restore: ArcMessages["restore"] = "Restore";
export const restoreHeading: ArcMessages["restoreHeading"] = (version) => `Restore ${version}?`;
export const restoreDescription: ArcMessages["restoreDescription"] =
  "It becomes the current version. The current one stays in the history.";
export const restoreFailed: ArcMessages["restoreFailed"] =
  "The version could not be restored. Try again.";
export const noVersions: ArcMessages["noVersions"] = "No versions yet";
export const nothingToCompare: ArcMessages["nothingToCompare"] =
  "There is nothing to compare it with.";
export const or: ArcMessages["or"] = "or";
export const signIn: ArcMessages["signIn"] = "Sign in";
export const signUp: ArcMessages["signUp"] = "Create an account";
export const email: ArcMessages["email"] = "Email";
export const password: ArcMessages["password"] = "Password";
export const fullName: ArcMessages["fullName"] = "Full name";
export const rememberMe: ArcMessages["rememberMe"] = "Remember me";
export const forgotPassword: ArcMessages["forgotPassword"] = "Forgot password?";
export const emailInvalid: ArcMessages["emailInvalid"] = "Enter an email address";
export const passwordRequired: ArcMessages["passwordRequired"] = "Enter your password";
export const nameRequired: ArcMessages["nameRequired"] = "Enter your name";
export const passwordWeak: ArcMessages["passwordWeak"] = "The password does not meet every rule";
export const passwordsDiffer: ArcMessages["passwordsDiffer"] = "The passwords do not match";
export const confirmPassword: ArcMessages["confirmPassword"] = "Confirm password";
export const termsRequired: ArcMessages["termsRequired"] = "Agree to continue";
export const emailMeLink: ArcMessages["emailMeLink"] = "Email me a link";
export const usePassword: ArcMessages["usePassword"] = "Use a password";
export const sendLink: ArcMessages["sendLink"] = "Send link";
export const linkFailed: ArcMessages["linkFailed"] = "The link could not be sent. Try again.";
export const checkInbox: ArcMessages["checkInbox"] = "Check your inbox";
export const linkSent: ArcMessages["linkSent"] = (address) =>
  `We sent a sign-in link to ${address}.`;
export const confirmSent: ArcMessages["confirmSent"] = (address) =>
  `We sent a link to ${address} to confirm the address.`;
export const resetSent: ArcMessages["resetSent"] = (address) =>
  `If ${address} has an account, we sent it a link to choose a new password.`;
export const signInWithPasskey: ArcMessages["signInWithPasskey"] = "Sign in with a passkey";
export const passkeyFailed: ArcMessages["passkeyFailed"] =
  "The passkey did not work. Try again or use another way.";
export const forgotPasswordHeading: ArcMessages["forgotPasswordHeading"] = "Reset your password";
export const forgotPasswordDescription: ArcMessages["forgotPasswordDescription"] =
  "Enter your email and we will send you a link to choose a new password.";
export const sendResetLink: ArcMessages["sendResetLink"] = "Send reset link";
export const resetPassword: ArcMessages["resetPassword"] = "Choose a new password";
export const newPassword: ArcMessages["newPassword"] = "New password";
export const setPassword: ArcMessages["setPassword"] = "Set password";
export const passwordChanged: ArcMessages["passwordChanged"] = "Your password is changed";
export const passwordLength: ArcMessages["passwordLength"] = (count) =>
  `At least ${String(count)} characters`;
export const passwordLetter: ArcMessages["passwordLetter"] = "A letter";
export const passwordDigit: ArcMessages["passwordDigit"] = "A number";
export const passwordStrength: ArcMessages["passwordStrength"] = "Password strength";
export const passwordRules: ArcMessages["passwordRules"] = "Password rules";
export const strengthNone: ArcMessages["strengthNone"] = "None";
export const strengthWeak: ArcMessages["strengthWeak"] = "Weak";
export const strengthFair: ArcMessages["strengthFair"] = "Fair";
export const strengthGood: ArcMessages["strengthGood"] = "Good";
export const strengthStrong: ArcMessages["strengthStrong"] = "Strong";
export const met: ArcMessages["met"] = "met";
export const notMet: ArcMessages["notMet"] = "not met";
export const twoFactorHeading: ArcMessages["twoFactorHeading"] = "Two-step verification";
export const twoFactorDescription: ArcMessages["twoFactorDescription"] =
  "Enter the code from your authenticator app.";
export const recoveryDescription: ArcMessages["recoveryDescription"] =
  "Enter one of the recovery codes you saved.";
export const verificationCode: ArcMessages["verificationCode"] = "Verification code";
export const recoveryCode: ArcMessages["recoveryCode"] = "Recovery code";
export const verify: ArcMessages["verify"] = "Verify";
export const useRecoveryCode: ArcMessages["useRecoveryCode"] = "Use a recovery code";
export const useCode: ArcMessages["useCode"] = "Use a verification code";
export const resendCode: ArcMessages["resendCode"] = "Send a new code";
export const codeResent: ArcMessages["codeResent"] = "A new code is on its way.";
export const usePasskeyInstead: ArcMessages["usePasskeyInstead"] = "Use a passkey instead";
export const somethingWentWrong: ArcMessages["somethingWentWrong"] =
  "Something went wrong. Try again.";
export const recoveryCodes: ArcMessages["recoveryCodes"] = "Recovery codes";
export const recoveryCodesDescription: ArcMessages["recoveryCodesDescription"] =
  "Each code signs you in once if you lose your device. Keep them somewhere safe.";
export const copyCodes: ArcMessages["copyCodes"] = "Copy codes";
export const download: ArcMessages["download"] = "Download";
export const savedCodes: ArcMessages["savedCodes"] = "I have saved these codes";
export const passkeyHeading: ArcMessages["passkeyHeading"] = "Use your passkey";
export const passkeyDescription: ArcMessages["passkeyDescription"] =
  "Confirm it is you with your fingerprint, face or screen lock.";
export const usePasskey: ArcMessages["usePasskey"] = "Use passkey";
export const useAnotherWay: ArcMessages["useAnotherWay"] = "Use another way";
export const notifications: ArcMessages["notifications"] = "Notifications";
export const notificationsUnread: ArcMessages["notificationsUnread"] = (count) =>
  `Notifications, ${String(count)} unread`;
export const allNotifications: ArcMessages["allNotifications"] = "All";
export const unreadNotifications: ArcMessages["unreadNotifications"] = "Unread";
export const markAllRead: ArcMessages["markAllRead"] = "Mark all as read";
export const markRead: ArcMessages["markRead"] = "Mark as read";
export const markUnread: ArcMessages["markUnread"] = "Mark as unread";
export const unread: ArcMessages["unread"] = "Unread";
export const unreadItem: ArcMessages["unreadItem"] = (title) => `Unread: ${title}`;
export const noNotifications: ArcMessages["noNotifications"] = "No notifications yet";
export const allCaughtUp: ArcMessages["allCaughtUp"] = "You're all caught up";
export const yesterday: ArcMessages["yesterday"] = "Yesterday";
export const other: ArcMessages["other"] = "Other";
export const viewAll: ArcMessages["viewAll"] = "View all";
export const notificationSettings: ArcMessages["notificationSettings"] = "Notification settings";
export const showMoreResults: ArcMessages["showMoreResults"] = "Show more results";
export const searchFailedPlain: ArcMessages["searchFailedPlain"] =
  "The search did not work. Try again.";
export const createOption: ArcMessages["createOption"] = (text) => `Create “${text}”`;
export const showSuggestions: ArcMessages["showSuggestions"] = "Show suggestions";
export const chosenItems: ArcMessages["chosenItems"] = (label) =>
  `Chosen ${label.toLocaleLowerCase()}`;
export const settings: ArcMessages["settings"] = "Settings";
export const allSettings: ArcMessages["allSettings"] = "All settings";
export const saved: ArcMessages["saved"] = "Saved";
export const dangerZone: ArcMessages["dangerZone"] = "Danger zone";
export const closePanel: ArcMessages["closePanel"] = (panel) => `Close ${panel}`;
export const resizePanel: ArcMessages["resizePanel"] = "Resize the panel";
export const panelWithCount: ArcMessages["panelWithCount"] = (panel, count) =>
  `${panel}, ${String(count)}`;
export const steps: ArcMessages["steps"] = "Steps";
export const stepAnnounce: ArcMessages["stepAnnounce"] = (step, total, label) =>
  `Step ${step} of ${total}: ${label}`;
export const notGiven: ArcMessages["notGiven"] = "Not given";
export const editStep: ArcMessages["editStep"] = (label) => `Edit ${label}`;
export const skip: ArcMessages["skip"] = "Skip";
export const finish: ArcMessages["finish"] = "Finish";
export const chooseImage: ArcMessages["chooseImage"] = "Choose an image";
export const changeImage: ArcMessages["changeImage"] = "Change";
export const removeImage: ArcMessages["removeImage"] = "Remove";
export const chooseFromLibrary: ArcMessages["chooseFromLibrary"] = "Choose from library";
export const cropImage: ArcMessages["cropImage"] = "Crop the image";
export const cropArea: ArcMessages["cropArea"] = "Crop area";
export const cropHelp: ArcMessages["cropHelp"] =
  "Drag the image or use the arrow keys to move it, and + and − to zoom.";
export const zoom: ArcMessages["zoom"] = "Zoom";
export const aspectRatio: ArcMessages["aspectRatio"] = "Aspect ratio";
export const noCards: ArcMessages["noCards"] = "No cards";
export const cardCount: ArcMessages["cardCount"] = (count) =>
  count === 1 ? "1 card" : `${String(count)} cards`;
export const cardCountOfLimit: ArcMessages["cardCountOfLimit"] = (count, limit) =>
  `${String(count)} of ${String(limit)} cards`;
export const overLimit: ArcMessages["overLimit"] = "over its limit";
export const collapseColumn: ArcMessages["collapseColumn"] = (column) => `Collapse ${column}`;
export const expandColumn: ArcMessages["expandColumn"] = (column) => `Expand ${column}`;
export const addCard: ArcMessages["addCard"] = "Add card";
export const toColumn: ArcMessages["toColumn"] = (column) => ` to ${column}`;
export const addAnEmail: ArcMessages["addAnEmail"] = "Add at least one email address";
export const invalidEmail: ArcMessages["invalidEmail"] = (address) =>
  `${address} is not an email address`;
export const inviteMembers: ArcMessages["inviteMembers"] = "Invite members";
export const emailAddresses: ArcMessages["emailAddresses"] = "Email addresses";
export const emailsHint: ArcMessages["emailsHint"] =
  "Separate addresses with commas or spaces, or paste a list.";
export const role: ArcMessages["role"] = "Role";
export const sendInvites: ArcMessages["sendInvites"] = "Send invites";
export const pendingInvites: ArcMessages["pendingInvites"] = "Pending invitations";
export const noPendingInvites: ArcMessages["noPendingInvites"] = "No pending invitations";
export const invitedBy: ArcMessages["invitedBy"] = (name) => `invited by ${name}`;
export const inviteExpired: ArcMessages["inviteExpired"] = "Expired";
export const sent: ArcMessages["sent"] = "Sent";
export const resend: ArcMessages["resend"] = "Resend";
export const resendTo: ArcMessages["resendTo"] = (address) => `Resend the invitation to ${address}`;
export const revoke: ArcMessages["revoke"] = "Revoke";
export const revokeFor: ArcMessages["revokeFor"] = (address) =>
  `Revoke the invitation to ${address}`;
export const revokeInviteHeading: ArcMessages["revokeInviteHeading"] = (address) =>
  `Revoke the invitation to ${address}?`;
export const revokeInviteDescription: ArcMessages["revokeInviteDescription"] =
  "The link in it stops working.";
export const actionFailed: ArcMessages["actionFailed"] = "That did not work. Try again.";
export const inviteLinks: ArcMessages["inviteLinks"] = "Invite links";
export const noInviteLinks: ArcMessages["noInviteLinks"] = "No invite links";
export const createInviteLink: ArcMessages["createInviteLink"] = "Create link";
export const maxUses: ArcMessages["maxUses"] = "Uses";
export const expires: ArcMessages["expires"] = "Expires";
export const expiresLabel: ArcMessages["expiresLabel"] = "Expires";
export const never: ArcMessages["never"] = "Never";
export const neverExpires: ArcMessages["neverExpires"] = "Never expires";
export const inDays: ArcMessages["inDays"] = (days) =>
  days === 1 ? "In 1 day" : `In ${String(days)} days`;
export const usesCount: ArcMessages["usesCount"] = (uses) =>
  uses === 1 ? "1 use" : `${String(uses)} uses`;
export const usesOf: ArcMessages["usesOf"] = (uses, max) =>
  `${String(uses)} of ${String(max)} uses`;
export const copyLink: ArcMessages["copyLink"] = "Copy link";
export const deactivate: ArcMessages["deactivate"] = "Deactivate";
export const deactivateLink: ArcMessages["deactivateLink"] = (url) => `Deactivate ${url}`;
export const deactivateLinkHeading: ArcMessages["deactivateLinkHeading"] = "Deactivate the link?";
export const deactivateLinkDescription: ArcMessages["deactivateLinkDescription"] =
  "Anyone who has it can no longer join with it.";
export const notANumber: ArcMessages["notANumber"] = "Enter a number";
export const cellsCopied: ArcMessages["cellsCopied"] = (count) =>
  count === 1 ? "Copied 1 cell" : `Copied ${String(count)} cells`;
export const cellsPasted: ArcMessages["cellsPasted"] = (count) =>
  count === 1 ? "Pasted 1 cell" : `Pasted ${String(count)} cells`;
export const groupOf: ArcMessages["groupOf"] = (value, count) => `${value}, ${String(count)} rows`;
export const total: ArcMessages["total"] = "Total";
export const addRow: ArcMessages["addRow"] = "Add row";
export const statusUntil: ArcMessages["statusUntil"] = (time) => `until ${time}`;
export const isTyping: ArcMessages["isTyping"] = (who, count) =>
  count === 1 ? `${who} is typing` : `${who} are typing`;
export const othersCount: ArcMessages["othersCount"] = (count) =>
  count === 1 ? "1 other" : `${String(count)} others`;
export const messageList: ArcMessages["messageList"] = "Messages";
export const newMessagesMarker: ArcMessages["newMessagesMarker"] = "New";
export const jumpToLatest: ArcMessages["jumpToLatest"] = "Jump to latest";
export const newMessagesCount: ArcMessages["newMessagesCount"] = (count) =>
  count === 1 ? "1 new message" : `${String(count)} new messages`;
export const loadingOlder: ArcMessages["loadingOlder"] = "Loading earlier messages";
export const newMessageFrom: ArcMessages["newMessageFrom"] = (name, text) => `${name}: ${text}`;
export const conversationStart: ArcMessages["conversationStart"] =
  "This is the start of the conversation";
export const noMessages: ArcMessages["noMessages"] = "No messages yet";
export const messageActions: ArcMessages["messageActions"] = (author) => `Message from ${author}`;
export const replyInThread: ArcMessages["replyInThread"] = "Reply in thread";
export const editMessage: ArcMessages["editMessage"] = "Edit message";
export const deleteMessage: ArcMessages["deleteMessage"] = "Delete message";
export const deleteMessageHeading: ArcMessages["deleteMessageHeading"] = "Delete this message?";
export const deleteMessageDescription: ArcMessages["deleteMessageDescription"] =
  "It is removed for everyone in the conversation.";
export const pinMessage: ArcMessages["pinMessage"] = "Pin to conversation";
export const unpinMessage: ArcMessages["unpinMessage"] = "Unpin from conversation";
export const pinned: ArcMessages["pinned"] = "Pinned";
export const replyCount: ArcMessages["replyCount"] = (count) =>
  count === 1 ? "1 reply" : `${String(count)} replies`;
export const lastReply: ArcMessages["lastReply"] = "Last reply";
export const notSent: ArcMessages["notSent"] = "Not sent";
export const attachments: ArcMessages["attachments"] = "Attachments";
export const downloadFile: ArcMessages["downloadFile"] = (name) => `Download ${name}`;
export const openImage: ArcMessages["openImage"] = (name) => `Open ${name}`;
export const messageWithAttachments: ArcMessages["messageWithAttachments"] = (count) =>
  count === 1 ? "1 attachment" : `${String(count)} attachments`;
export const emojiPicker: ArcMessages["emojiPicker"] = "Choose an emoji";
export const searchEmoji: ArcMessages["searchEmoji"] = "Search emoji";
export const recentlyUsed: ArcMessages["recentlyUsed"] = "Recently used";
export const skinTone: ArcMessages["skinTone"] = "Skin tone";
export const skinToneName: ArcMessages["skinToneName"] = (tone) =>
  ["Default", "Light", "Medium-light", "Medium", "Medium-dark", "Dark"][tone] ?? "Default";
export const emojiGroup: ArcMessages["emojiGroup"] = (key) =>
  ({
    "smileys-emotion": "Smileys & emotion",
    "people-body": "People & body",
    "animals-nature": "Animals & nature",
    "food-drink": "Food & drink",
    "travel-places": "Travel & places",
    activities: "Activities",
    objects: "Objects",
    symbols: "Symbols",
    flags: "Flags",
  })[key] ?? key;
export const emojiCategories: ArcMessages["emojiCategories"] = "Emoji categories";
export const noEmojiFound: ArcMessages["noEmojiFound"] = "No emoji found";
export const loadingEmoji: ArcMessages["loadingEmoji"] = "Loading emoji";
export const thread: ArcMessages["thread"] = "Thread";
export const conversations: ArcMessages["conversations"] = "Conversations";
export const unreadCount: ArcMessages["unreadCount"] = (count) => `${String(count)} unread`;
export const mentionCount: ArcMessages["mentionCount"] = (count) =>
  count === 1 ? "1 mention" : `${String(count)} mentions`;
export const muted: ArcMessages["muted"] = "Muted";
export const draft: ArcMessages["draft"] = "Draft";
export const privateConversation: ArcMessages["privateConversation"] = "Private";
export const call: ArcMessages["call"] = "Call";
export const participants: ArcMessages["participants"] = (count) =>
  count === 1 ? "1 participant" : `${String(count)} participants`;
export const microphoneOff: ArcMessages["microphoneOff"] = "Microphone off";
export const cameraOff: ArcMessages["cameraOff"] = "Camera off";
export const speaking: ArcMessages["speaking"] = "Speaking";
export const presenting: ArcMessages["presenting"] = (name) => `${name} is presenting`;
export const turnOffCamera: ArcMessages["turnOffCamera"] = "Turn off camera";
export const turnOnCamera: ArcMessages["turnOnCamera"] = "Turn on camera";
export const shareScreen: ArcMessages["shareScreen"] = "Share screen";
export const stopSharing: ArcMessages["stopSharing"] = "Stop sharing";
export const leaveCall: ArcMessages["leaveCall"] = "Leave call";
export const devices: ArcMessages["devices"] = "Devices";
export const speaker: ArcMessages["speaker"] = "Speaker";
export const callControls: ArcMessages["callControls"] = "Call controls";
export const incomingCall: ArcMessages["incomingCall"] = (name) => `${name} is calling`;
export const incomingVideoCall: ArcMessages["incomingVideoCall"] = "Incoming video call";
export const incomingVoiceCall: ArcMessages["incomingVoiceCall"] = "Incoming voice call";
export const accept: ArcMessages["accept"] = "Accept";
export const decline: ArcMessages["decline"] = "Decline";
export const callInProgress: ArcMessages["callInProgress"] = "Call in progress";
export const joinCall: ArcMessages["joinCall"] = "Join";
export const returnToCall: ArcMessages["returnToCall"] = "Return to call";
export const poorConnection: ArcMessages["poorConnection"] = "Poor connection";
export const participantActions: ArcMessages["participantActions"] = (name) => `${name}: more`;
export const pinParticipant: ArcMessages["pinParticipant"] = "Pin";
export const unpinParticipant: ArcMessages["unpinParticipant"] = "Unpin";
export const muteForMe: ArcMessages["muteForMe"] = "Mute for me";
export const unmuteForMe: ArcMessages["unmuteForMe"] = "Unmute for me";
export const enterFullScreen: ArcMessages["enterFullScreen"] = "Full screen";
export const exitFullScreen: ArcMessages["exitFullScreen"] = "Exit full screen";
export const callWindow: ArcMessages["callWindow"] = "Call window";
export const moveCallWindow: ArcMessages["moveCallWindow"] =
  "Move the call window: drag it, or use the arrow keys";
export const assistant: ArcMessages["assistant"] = "Assistant";
export const messageAssistant: ArcMessages["messageAssistant"] = "Message the assistant";
export const send: ArcMessages["send"] = "Send";
export const stopGenerating: ArcMessages["stopGenerating"] = "Stop";
export const regenerate: ArcMessages["regenerate"] = "Regenerate";
export const approve: ArcMessages["approve"] = "Approve";
export const reject: ArcMessages["reject"] = "Reject";
export const toolState: ArcMessages["toolState"] = (name, state) =>
  ({
    running: `Running ${name}`,
    done: `Ran ${name}`,
    error: `${name} failed`,
    "awaiting-approval": `${name} needs your approval`,
    approved: `${name} approved`,
    rejected: `${name} rejected`,
  })[state] ?? name;
export const toolInput: ArcMessages["toolInput"] = "Input";
export const toolOutput: ArcMessages["toolOutput"] = "Result";
export const sources: ArcMessages["sources"] = "Sources";
export const suggestions: ArcMessages["suggestions"] = "Suggestions";
export const generating: ArcMessages["generating"] = "Writing a reply";
export const stoppedGenerating: ArcMessages["stoppedGenerating"] = "Stopped";
export const replyFailed: ArcMessages["replyFailed"] = "The reply could not be finished";
export const editor: ArcMessages["editor"] = "Editor";
export const formatting: ArcMessages["formatting"] = "Formatting";
export const textStyle: ArcMessages["textStyle"] = "Text style";
export const paragraph: ArcMessages["paragraph"] = "Text";
export const headingLevel: ArcMessages["headingLevel"] = (level) => `Heading ${String(level)}`;
export const quote: ArcMessages["quote"] = "Quote";
export const codeBlock: ArcMessages["codeBlock"] = "Code block";
export const bulletList: ArcMessages["bulletList"] = "Bulleted list";
export const numberedList: ArcMessages["numberedList"] = "Numbered list";
export const checkList: ArcMessages["checkList"] = "Checklist";
export const bold: ArcMessages["bold"] = "Bold";
export const italic: ArcMessages["italic"] = "Italic";
export const underline: ArcMessages["underline"] = "Underline";
export const strikethrough: ArcMessages["strikethrough"] = "Strikethrough";
export const inlineCode: ArcMessages["inlineCode"] = "Code";
export const link: ArcMessages["link"] = "Link";
export const alignment: ArcMessages["alignment"] = "Alignment";
export const alignStart: ArcMessages["alignStart"] = "Align to the start";
export const alignCenter: ArcMessages["alignCenter"] = "Centre";
export const alignEnd: ArcMessages["alignEnd"] = "Align to the end";
export const justify: ArcMessages["justify"] = "Justify";
export const indent: ArcMessages["indent"] = "Indent";
export const outdent: ArcMessages["outdent"] = "Outdent";
export const undo: ArcMessages["undo"] = "Undo";
export const redo: ArcMessages["redo"] = "Redo";
export const insert: ArcMessages["insert"] = "Insert";
export const linkAddress: ArcMessages["linkAddress"] = "Link address";
export const linkPlaceholder: ArcMessages["linkPlaceholder"] = "https://example.com";
export const invalidLink: ArcMessages["invalidLink"] =
  "Enter a web address, an email address or a path";
export const editLink: ArcMessages["editLink"] = "Edit link";
export const removeLink: ArcMessages["removeLink"] = "Remove link";
export const openLink: ArcMessages["openLink"] = "Open link";
export const apply: ArcMessages["apply"] = "Apply";
export const charactersLeft: ArcMessages["charactersLeft"] = (count) =>
  count === 1 ? "1 character left" : `${String(count)} characters left`;
export const charactersOver: ArcMessages["charactersOver"] = (count) =>
  count === 1 ? "1 character too many" : `${String(count)} characters too many`;
export const characterCount: ArcMessages["characterCount"] = (count, max) =>
  `${String(count)} of ${String(max)} characters`;
export const table: ArcMessages["table"] = "Table";
export const chooseTableSize: ArcMessages["chooseTableSize"] = "Table size";
export const imageDetails: ArcMessages["imageDetails"] = "Alt text and caption";
export const altText: ArcMessages["altText"] = "Alt text";
export const altTextHint: ArcMessages["altTextHint"] =
  "What the picture shows, for someone who cannot see it";
export const blockPlaceholder: ArcMessages["blockPlaceholder"] = "Write, or press / for blocks";
export const tableSize: ArcMessages["tableSize"] = (rows, columnCount) =>
  `${String(rows)} by ${String(columnCount)} table`;
export const tableActions: ArcMessages["tableActions"] = "Table actions";
export const insertRowBefore: ArcMessages["insertRowBefore"] = "Insert row above";
export const insertRowAfter: ArcMessages["insertRowAfter"] = "Insert row below";
export const insertColumnBefore: ArcMessages["insertColumnBefore"] = "Insert column before";
export const insertColumnAfter: ArcMessages["insertColumnAfter"] = "Insert column after";
export const deleteRow: ArcMessages["deleteRow"] = "Delete row";
export const deleteColumn: ArcMessages["deleteColumn"] = "Delete column";
export const deleteTable: ArcMessages["deleteTable"] = "Delete table";
export const headerRow: ArcMessages["headerRow"] = "Header row";
export const image: ArcMessages["image"] = "Image";
export const imageAlt: ArcMessages["imageAlt"] = "Alternative text";
export const imageCaption: ArcMessages["imageCaption"] = "Caption";
export const embed: ArcMessages["embed"] = "Embed";
export const embedAddress: ArcMessages["embedAddress"] = "Address to embed";
export const embedNotSupported: ArcMessages["embedNotSupported"] =
  "That address cannot be embedded";
export const divider: ArcMessages["divider"] = "Divider";
export const uploadImage: ArcMessages["uploadImage"] = "Upload an image";
export const mentions: ArcMessages["mentions"] = "Mentions";
export const blocks: ArcMessages["blocks"] = "Blocks";
export const noMatchingBlocks: ArcMessages["noMatchingBlocks"] = "No matching blocks";
export const emojiSuggestions: ArcMessages["emojiSuggestions"] = "Emoji";
export const blockActions: ArcMessages["blockActions"] = "Block actions";
export const dragBlock: ArcMessages["dragBlock"] = "Drag to move, or press for actions";
export const moveUp: ArcMessages["moveUp"] = "Move up";
export const moveDown: ArcMessages["moveDown"] = "Move down";
export const duplicate: ArcMessages["duplicate"] = "Duplicate";
export const turnInto: ArcMessages["turnInto"] = "Turn into";
export const insertBlock: ArcMessages["insertBlock"] = "Insert a block";
export const searchBlocks: ArcMessages["searchBlocks"] = "Search blocks";
export const blockMoved: ArcMessages["blockMoved"] = (position, count) =>
  `Moved to ${String(position)} of ${String(count)}`;
export const basicBlocks: ArcMessages["basicBlocks"] = "Basic";
export const mediaBlocks: ArcMessages["mediaBlocks"] = "Media";
export const message: ArcMessages["message"] = "Message";
export const sendMessage: ArcMessages["sendMessage"] = "Send message";
export const newLineHint: ArcMessages["newLineHint"] = "Shift+Enter for a new line";
export const attachFiles: ArcMessages["attachFiles"] = "Attach files";
export const scheduleSend: ArcMessages["scheduleSend"] = "Schedule send";
export const saveChanges: ArcMessages["saveChanges"] = "Save changes";
export const editingMessage: ArcMessages["editingMessage"] = "Editing message";
export const remoteCursor: ArcMessages["remoteCursor"] = (name) => `${name}'s cursor`;
export const saving: ArcMessages["saving"] = "Saving…";
export const saveFailed: ArcMessages["saveFailed"] = "Not saved";
export const layoutBlocks: ArcMessages["layoutBlocks"] = "Layout";
export const callout: ArcMessages["callout"] = "Callout";
export const calloutTone: ArcMessages["calloutTone"] = "Tone";
export const calloutToneName: ArcMessages["calloutToneName"] = (tone) =>
  ({
    neutral: "Neutral",
    info: "Information",
    success: "Success",
    warning: "Warning",
    danger: "Danger",
  })[tone];
export const twoColumns: ArcMessages["twoColumns"] = "2 columns";
export const threeColumns: ArcMessages["threeColumns"] = "3 columns";
export const columnLayout: ArcMessages["columnLayout"] = "Columns";
export const columnLayoutName: ArcMessages["columnLayoutName"] = (shares) => shares.join(" : ");
export const toggle: ArcMessages["toggle"] = "Toggle";
export const toggleTitle: ArcMessages["toggleTitle"] = "Toggle heading";
export const toggleExpanded: ArcMessages["toggleExpanded"] = "Expanded";
export const toggleCollapsed: ArcMessages["toggleCollapsed"] = "Collapsed";
export const panelLayout: ArcMessages["panelLayout"] = "Show as";
export const panelLayoutName: ArcMessages["panelLayoutName"] = (layout) =>
  ({
    tabs: "Tabs",
    steps: "Steps",
    timeline: "Timeline",
    cards: "Flip cards",
    choices: "Choices",
  })[layout];
export const panelLayoutHint: ArcMessages["panelLayoutHint"] = (layout) =>
  ({
    tabs: "Parts a reader opens one at a time",
    steps: "A process, step by numbered step",
    timeline: "Events in the order they happened",
    cards: "Cards a reader turns over, a title on the front",
    choices: "Paths a reader chooses between",
  })[layout];
export const panelTitle: ArcMessages["panelTitle"] = (layout) =>
  ({
    tabs: "Tab name",
    steps: "Step",
    timeline: "Date or event",
    cards: "Front of the card",
    choices: "A choice the reader can make",
  })[layout];
export const addPanel: ArcMessages["addPanel"] = (layout) =>
  ({
    tabs: "Add a tab",
    steps: "Add a step",
    timeline: "Add an event",
    cards: "Add a card",
    choices: "Add a choice",
  })[layout];
export const turnCardOver: ArcMessages["turnCardOver"] = "Turn over";
export const turnCardBack: ArcMessages["turnCardBack"] = "Turn back";
export const chooseAgain: ArcMessages["chooseAgain"] = "Choose again";
export const chosenPath: ArcMessages["chosenPath"] = "What happens next";
export const sharedBlock: ArcMessages["sharedBlock"] = "Shared block";
export const sharedBlockHint: ArcMessages["sharedBlockHint"] =
  "A block kept once and shown wherever it is used";
export const editSharedBlock: ArcMessages["editSharedBlock"] = "Edit everywhere";
export const copySharedBlockHere: ArcMessages["copySharedBlockHere"] = "Copy here";
export const keepAsSharedBlock: ArcMessages["keepAsSharedBlock"] = "Keep as a shared block";
export const pageBreak: ArcMessages["pageBreak"] = "Page break";
export const footnote: ArcMessages["footnote"] = "Footnote";
export const footnotes: ArcMessages["footnotes"] = "Footnotes";
export const addFootnote: ArcMessages["addFootnote"] = "Add a footnote";
export const footnoteHint: ArcMessages["footnoteHint"] = "What the note says";
export const removeFootnote: ArcMessages["removeFootnote"] = "Remove footnote";
export const footnoteReference: ArcMessages["footnoteReference"] = (number) => `Footnote ${number}`;
export const backToReference: ArcMessages["backToReference"] = (number) =>
  `Back to footnote ${number} in the text`;
export const findAndReplace: ArcMessages["findAndReplace"] = "Find and replace";
export const findText: ArcMessages["findText"] = "Find";
export const replaceWith: ArcMessages["replaceWith"] = "Replace with";
export const previousMatch: ArcMessages["previousMatch"] = "Previous match";
export const nextMatch: ArcMessages["nextMatch"] = "Next match";
export const matchCase: ArcMessages["matchCase"] = "Match case";
export const wholeWords: ArcMessages["wholeWords"] = "Whole words";
export const matchCount: ArcMessages["matchCount"] = (current, count) =>
  `${String(current)} of ${String(count)}`;
export const replaceOne: ArcMessages["replaceOne"] = "Replace";
export const replaceAll: ArcMessages["replaceAll"] = "Replace all";
export const wordCount: ArcMessages["wordCount"] = (count) =>
  count === 1 ? "1 word" : `${String(count)} words`;
export const readingTime: ArcMessages["readingTime"] = (minutes) => `${String(minutes)} min read`;
export const outline: ArcMessages["outline"] = "Outline";
export const outlineEmpty: ArcMessages["outlineEmpty"] = "No headings yet";
export const focusMode: ArcMessages["focusMode"] = "Focus mode";
export const leaveFocusMode: ArcMessages["leaveFocusMode"] = "Leave focus mode";
export const wordDocument: ArcMessages["wordDocument"] = "Word document";
export const readingWordDocument: ArcMessages["readingWordDocument"] = "Reading the Word document…";
export const wordDocumentRead: ArcMessages["wordDocumentRead"] = "Imported";
export const wordPicturesSkipped: ArcMessages["wordPicturesSkipped"] = (count) =>
  count === 1
    ? "Imported; 1 picture was left out"
    : `Imported; ${String(count)} pictures were left out`;
export const wordDocumentFailed: ArcMessages["wordDocumentFailed"] =
  "The Word document could not be read";
export const textTracks: ArcMessages["textTracks"] = "Captions, description and transcript";
export const audioDescription: ArcMessages["audioDescription"] = "Audio description";
export const captionsHint: ArcMessages["captionsHint"] =
  "Each line shows from its start to its end. A new line starts where the player is.";
export const addCaptionLine: ArcMessages["addCaptionLine"] = "Add a line";
export const captionStart: ArcMessages["captionStart"] = (line) => `Start of line ${String(line)}`;
export const captionEnd: ArcMessages["captionEnd"] = (line) => `End of line ${String(line)}`;
export const captionText: ArcMessages["captionText"] = (line) => `Words of line ${String(line)}`;
export const removeCaptionLine: ArcMessages["removeCaptionLine"] = (line) =>
  `Remove line ${String(line)}`;
export const captionsLanguage: ArcMessages["captionsLanguage"] = "Language";
export const captionsEmpty: ArcMessages["captionsEmpty"] =
  "No lines yet. Play the recording and add a line where the words start.";
export const uploadCaptions: ArcMessages["uploadCaptions"] = "Upload WebVTT";
export const saveCaptions: ArcMessages["saveCaptions"] = "Save captions";
export const captionsTimeProblem: ArcMessages["captionsTimeProblem"] =
  "Each line needs a start and an end, the end after the start";
export const captionsSaveFailed: ArcMessages["captionsSaveFailed"] =
  "The captions could not be saved";
export const draftCaptions: ArcMessages["draftCaptions"] = "Draft from speech";
export const draftWaiting: ArcMessages["draftWaiting"] = "Waiting to draft…";
export const drafting: ArcMessages["drafting"] = (percent) => `Drafting… ${String(percent)}%`;
export const useDraft: ArcMessages["useDraft"] = "Use the draft";
export const draftNote: ArcMessages["draftNote"] =
  "A draft from speech: check each line against the recording before saving.";
export const draftFailed: ArcMessages["draftFailed"] = "The draft could not be made";
export const descriptionsHelp: ArcMessages["descriptionsHelp"] =
  "Each line is a time and what the picture shows from then.";
export const descriptionAddAt: ArcMessages["descriptionAddAt"] = (time) => `Add at ${time}`;
export const descriptionsHint: ArcMessages["descriptionsHint"] = "0:05 A map of the river appears";
export const descriptionsSkipped: ArcMessages["descriptionsSkipped"] = (count) =>
  count === 1
    ? "1 line has no time and is left out"
    : `${String(count)} lines have no time and are left out`;
export const transcriptHint: ArcMessages["transcriptHint"] =
  "Everything the recording says, written out";
export const imageSize: ArcMessages["imageSize"] = "Size";
export const imageSizeName: ArcMessages["imageSizeName"] = (size) =>
  ({ small: "Small", medium: "Medium", large: "Large", full: "Full width" })[size];
export const imageDecorative: ArcMessages["imageDecorative"] =
  "Decorative only: screen readers skip it";
export const imageAltMissing: ArcMessages["imageAltMissing"] =
  "Add alt text, or mark the picture decorative";
export const imageCredit: ArcMessages["imageCredit"] = "Credit";
export const imageCreditAuthor: ArcMessages["imageCreditAuthor"] = "Made by";
export const imageCreditLicence: ArcMessages["imageCreditLicence"] = "Licence";
export const imageCreditSource: ArcMessages["imageCreditSource"] = "Page it came from";
export const imageCreditAllRights: ArcMessages["imageCreditAllRights"] = "All rights reserved";
export const imageCreditPublicDomain: ArcMessages["imageCreditPublicDomain"] = "Public domain";
export const imageFocus: ArcMessages["imageFocus"] = "Focus point";
export const imageFocusHint: ArcMessages["imageFocusHint"] =
  "Press on what matters, or move the dot with the arrow keys; a crop keeps it in view";
export const imageFocusAt: ArcMessages["imageFocusAt"] = (x, y) =>
  `Focus point, ${String(x)}% across and ${String(y)}% down`;
export const pictureLabels: ArcMessages["pictureLabels"] = "Labels";
export const addPictureLabel: ArcMessages["addPictureLabel"] = "Add label";
export const pictureLabel: ArcMessages["pictureLabel"] = (number) => `Label ${number}`;
export const movePictureLabel: ArcMessages["movePictureLabel"] = (number) => `Move label ${number}`;
export const pictureLabelTitle: ArcMessages["pictureLabelTitle"] = (number) =>
  `Label ${number} name`;
export const pictureLabelTitlePlaceholder: ArcMessages["pictureLabelTitlePlaceholder"] =
  "What is here";
export const pictureLabelText: ArcMessages["pictureLabelText"] = (number) =>
  `Label ${number} description`;
export const pictureLabelTextPlaceholder: ArcMessages["pictureLabelTextPlaceholder"] =
  "More about it";
export const removePictureLabel: ArcMessages["removePictureLabel"] = (number) =>
  `Remove label ${number}`;
export const gallery: ArcMessages["gallery"] = "Gallery";
export const galleryAdd: ArcMessages["galleryAdd"] = "Add pictures";
export const galleryEmpty: ArcMessages["galleryEmpty"] = "No pictures yet";
export const editGallery: ArcMessages["editGallery"] = "Edit gallery";
export const galleryOrderHint: ArcMessages["galleryOrderHint"] =
  "Drag a picture to a new place, or press Alt with an arrow key";
export const pictureOf: ArcMessages["pictureOf"] = (number, count) =>
  `Picture ${number} of ${count}`;
export const pictureEarlier: ArcMessages["pictureEarlier"] = "Earlier";
export const pictureLater: ArcMessages["pictureLater"] = "Later";
export const removePicture: ArcMessages["removePicture"] = "Remove picture";
export const pictureAltMissing: ArcMessages["pictureAltMissing"] = "No alt text yet";
export const compareBefore: ArcMessages["compareBefore"] = "Before";
export const compareAfter: ArcMessages["compareAfter"] = "After";
export const compareSlider: ArcMessages["compareSlider"] = "Slide between before and after";
export const compareShown: ArcMessages["compareShown"] = (before, percent) =>
  `${before} ${String(percent)}%`;
export const compareChoose: ArcMessages["compareChoose"] = (side) =>
  `Choose the ${side.toLowerCase()} picture`;
export const editComparison: ArcMessages["editComparison"] = "Edit comparison";
export const fileBlock: ArcMessages["fileBlock"] = "File";
export const fileCaption: ArcMessages["fileCaption"] = "Caption";
export const fileNoPreview: ArcMessages["fileNoPreview"] = "This file cannot be shown here.";
export const openFile: ArcMessages["openFile"] = (name) => `Open ${name}`;
export const viewFile: ArcMessages["viewFile"] = "View";
export const copyFileLink: ArcMessages["copyFileLink"] = "Copy link";
export const newFileVersion: ArcMessages["newFileVersion"] = "Upload a new version";
export const fileDisplay: ArcMessages["fileDisplay"] = "Show as";
export const fileShowCard: ArcMessages["fileShowCard"] = "A card";
export const fileShowPages: ArcMessages["fileShowPages"] = "A card and its pages";
export const recording: ArcMessages["recording"] = "Video or audio";
export const video: ArcMessages["video"] = "Video";
export const audio: ArcMessages["audio"] = "Audio";
export const markers: ArcMessages["markers"] = "Chapters";
export const addMarker: ArcMessages["addMarker"] = "Mark this moment";
export const markersNone: ArcMessages["markersNone"] =
  "Play the video and mark where each part starts; a named moment is a chapter.";
export const markerTime: ArcMessages["markerTime"] = (time) => `Moment at ${time}`;
export const markerName: ArcMessages["markerName"] = (time) => `Name of the moment at ${time}`;
export const markerNamePlaceholder: ArcMessages["markerNamePlaceholder"] = "What starts here";
export const markerToNow: ArcMessages["markerToNow"] = "Move to where the player is";
export const removeMarker: ArcMessages["removeMarker"] = (time) => `Remove the moment at ${time}`;
export const embedLoad: ArcMessages["embedLoad"] = (site) => `Load from ${site}`;
export const embedPrivacy: ArcMessages["embedPrivacy"] = (site) =>
  `${site} sees that you opened it, and may keep cookies.`;
export const openOn: ArcMessages["openOn"] = (site) => `Open on ${site}`;
export const uploadTooLarge: ArcMessages["uploadTooLarge"] = (name) =>
  `${name} is too large to upload`;
export const uploadWrongType: ArcMessages["uploadWrongType"] = (name) =>
  `${name} is not a kind of file that can be uploaded here`;
export const uploadEmpty: ArcMessages["uploadEmpty"] = (name) => `${name} is empty`;
export const uploadInfected: ArcMessages["uploadInfected"] = (name) =>
  `${name} was refused: it may hold a virus`;
export const uploadMismatch: ArcMessages["uploadMismatch"] = (name) =>
  `${name} is not the kind of file its name says`;
export const uploadUnchecked: ArcMessages["uploadUnchecked"] = (name) =>
  `${name} could not be checked for viruses; try again later`;
export const uploadNoRoom: ArcMessages["uploadNoRoom"] = (name) =>
  `There is no room left for ${name}`;
export const mediaLibrary: ArcMessages["mediaLibrary"] = "From the library";
export const pictureSearch: ArcMessages["pictureSearch"] = "Find a picture";
export const pictureSearchWords: ArcMessages["pictureSearchWords"] = "What it shows";
export const picturesFound: ArcMessages["picturesFound"] = (count) =>
  count === 1 ? "1 picture found" : `${String(count)} pictures found`;
export const noPicturesFound: ArcMessages["noPicturesFound"] = "No pictures found";
export const keepInLibrary: ArcMessages["keepInLibrary"] = "Keep in the library";
export const keptInLibrary: ArcMessages["keptInLibrary"] = "Kept in the library";
export const keepInLibraryFailed: ArcMessages["keepInLibraryFailed"] =
  "The picture could not be kept in the library";
export const commonsFailed: ArcMessages["commonsFailed"] = "That picture could not be brought in";
export const compareBlock: ArcMessages["compareBlock"] = "Before and after";
export const cut: ArcMessages["cut"] = "Cut";
export const paste: ArcMessages["paste"] = "Paste";
export const pasteAsText: ArcMessages["pasteAsText"] = "Paste as plain text";
export const superscript: ArcMessages["superscript"] = "Superscript";
export const subscript: ArcMessages["subscript"] = "Subscript";
export const textColour: ArcMessages["textColour"] = "Text colour";
export const highlight: ArcMessages["highlight"] = "Highlight";
export const defaultColour: ArcMessages["defaultColour"] = "Default";
export const colourName: ArcMessages["colourName"] = (colour) =>
  ({
    gray: "Grey",
    brown: "Brown",
    orange: "Orange",
    yellow: "Yellow",
    green: "Green",
    blue: "Blue",
    purple: "Purple",
    pink: "Pink",
    red: "Red",
  })[colour];
export const textSize: ArcMessages["textSize"] = "Text size";
export const textSizeName: ArcMessages["textSizeName"] = (size) =>
  ({ small: "Small", normal: "Normal", large: "Large", huge: "Huge" })[size];
export const clearFormatting: ArcMessages["clearFormatting"] = "Clear formatting";
export const documentInvalid: ArcMessages["documentInvalid"] =
  "This document cannot be saved as it is";
export const markdown: ArcMessages["markdown"] = "Markdown";
export const markdownHint: ArcMessages["markdownHint"] =
  "The document as Markdown: copy it out, or change it and replace the document.";
export const replaceFromMarkdown: ArcMessages["replaceFromMarkdown"] = "Replace the document";
export const blockToolbar: ArcMessages["blockToolbar"] = "Block";
export const blockGroups: ArcMessages["blockGroups"] = "Groups";
export const tableRow: ArcMessages["tableRow"] = (row) => `Row ${String(row)}`;
export const tableColumn: ArcMessages["tableColumn"] = (column) => `Column ${String(column)}`;
export const dragTableLine: ArcMessages["dragTableLine"] = "Drag to move, or press for actions";
export const moveRowUp: ArcMessages["moveRowUp"] = "Move row up";
export const moveRowDown: ArcMessages["moveRowDown"] = "Move row down";
export const moveColumnBefore: ArcMessages["moveColumnBefore"] = "Move column before";
export const moveColumnAfter: ArcMessages["moveColumnAfter"] = "Move column after";
export const headerColumn: ArcMessages["headerColumn"] = "Header column";
export const mergeCells: ArcMessages["mergeCells"] = "Merge cells";
export const splitCell: ArcMessages["splitCell"] = "Split cell";
export const cellColour: ArcMessages["cellColour"] = "Cell colour";
export const cellAlignment: ArcMessages["cellAlignment"] = "Text alignment";
export const verticalAlignment: ArcMessages["verticalAlignment"] = "Vertical alignment";
export const alignTop: ArcMessages["alignTop"] = "Top";
export const alignMiddle: ArcMessages["alignMiddle"] = "Middle";
export const alignBottom: ArcMessages["alignBottom"] = "Bottom";
export const stripedRows: ArcMessages["stripedRows"] = "Striped rows";
export const lineAbove: ArcMessages["lineAbove"] = "Add a line above";
export const lineBelow: ArcMessages["lineBelow"] = "Add a line below";
export const tableMoved: ArcMessages["tableMoved"] = (kind, position, count) =>
  `${kind === "row" ? "Row" : "Column"} moved to ${String(position)} of ${String(count)}`;
export const codeLanguage: ArcMessages["codeLanguage"] = "Language";
export const plainText: ArcMessages["plainText"] = "Plain text";
export const identifierUpperSnake: ArcMessages["identifierUpperSnake"] =
  "Capital letters, digits and underscores; anything else becomes an underscore.";
export const identifierSnake: ArcMessages["identifierSnake"] =
  "Lowercase letters, digits and underscores; anything else becomes an underscore.";
export const identifierKebab: ArcMessages["identifierKebab"] =
  "Lowercase letters, digits and dashes; anything else becomes a dash.";
export const identifierFilename: ArcMessages["identifierFilename"] =
  "Letters, digits, dots, dashes and underscores; anything else becomes a dash.";
export const slugAt: ArcMessages["slugAt"] = (address) => `Its address is ${address}.`;
export const change: ArcMessages["change"] = "Change";
export const slugChecking: ArcMessages["slugChecking"] = "Checking the address…";
export const slugFree: ArcMessages["slugFree"] = (slug) => `${slug} is free.`;
export const slugTaken: ArcMessages["slugTaken"] = (slug) => `${slug} is taken. Try another.`;
export const slugCheckFailed: ArcMessages["slugCheckFailed"] =
  "Could not check the address. It is checked again when you save.";
export const noSuggestions: ArcMessages["noSuggestions"] =
  "Nothing in use matches. What you type is used as it is.";
export const couldNotSave: ArcMessages["couldNotSave"] = "Could not save. Try again.";
export const noneChosen: ArcMessages["noneChosen"] = "None chosen";
export const pickAtLeastOne: ArcMessages["pickAtLeastOne"] = "Pick at least one.";
export const search: ArcMessages["search"] = "Search";
export const add: ArcMessages["add"] = "Add";
export const hiddenOptions: ArcMessages["hiddenOptions"] = (count) =>
  count === 1 ? "Also 1 more you cannot see." : `Also ${String(count)} more you cannot see.`;
export const fillBothOrNeither: ArcMessages["fillBothOrNeither"] =
  "Fill in both, or leave both empty.";
export const lowContrast: ArcMessages["lowContrast"] = (against, ratio, least) =>
  `Against ${against} this reads at ${ratio}:1, under the ${least}:1 text needs.`;
export const holdsAnError: ArcMessages["holdsAnError"] = "Holds an error";
export const rowOf: ArcMessages["rowOf"] = (position) => `Row ${String(position)}`;
export const rowAdded: ArcMessages["rowAdded"] = (row) => `${row} added`;
export const rowRemoved: ArcMessages["rowRemoved"] = (row) => `${row} removed`;
export const rowMoved: ArcMessages["rowMoved"] = (row, position, count) =>
  `${row} moved to ${String(position)} of ${String(count)}`;
export const moveRowUpOf: ArcMessages["moveRowUpOf"] = (row) => `Move ${row} up`;
export const moveRowDownOf: ArcMessages["moveRowDownOf"] = (row) => `Move ${row} down`;
export const removeRowOf: ArcMessages["removeRowOf"] = (row) => `Remove ${row}`;
export const duplicateRowOf: ArcMessages["duplicateRowOf"] = (row) => `Duplicate ${row}`;
export const rowDuplicated: ArcMessages["rowDuplicated"] = (row) => `${row} duplicated`;
export const eventKinds: ArcMessages["eventKinds"] = "Show only";
export const noMatchingEvents: ArcMessages["noMatchingEvents"] = "No events of the kinds chosen.";
export const keyEvent: ArcMessages["keyEvent"] = "Key event";
export const markKeyEvent: ArcMessages["markKeyEvent"] = "Mark as a key event";
export const unmarkKeyEvent: ArcMessages["unmarkKeyEvent"] = "Key event; unmark it";
export const changedFrom: ArcMessages["changedFrom"] = "changed from";
export const changedTo: ArcMessages["changedTo"] = "to";
export const changeActor: ArcMessages["changeActor"] = "Who";
export const changeDate: ArcMessages["changeDate"] = "When";
export const noChanges: ArcMessages["noChanges"] = "Nothing has changed yet.";
export const changeLog: ArcMessages["changeLog"] = "Changes";
export const checklistDone: ArcMessages["checklistDone"] = (finished, count) =>
  `${String(finished)} of ${String(count)} done`;
export const addChecklistItem: ArcMessages["addChecklistItem"] = "Add an item";
export const checklistItem: ArcMessages["checklistItem"] = "Item";
export const emptyChecklistItem: ArcMessages["emptyChecklistItem"] =
  "Write something, or remove the item.";
export const memberLeft: ArcMessages["memberLeft"] = "Someone who left";
export const addMember: ArcMessages["addMember"] = "Add a member";
export const noMembers: ArcMessages["noMembers"] = "No members yet.";
export const allResults: ArcMessages["allResults"] = "All";
export const resultsFor: ArcMessages["resultsFor"] = (query) => `Results for “${query}”`;
export const noResultsFor: ArcMessages["noResultsFor"] = (query) => `Nothing matches “${query}”.`;
export const showAllOf: ArcMessages["showAllOf"] = (count, kind) =>
  `Show all ${String(count)} ${kind}`;
export const addStep: ArcMessages["addStep"] = "Add step";
export const stepNumbered: ArcMessages["stepNumbered"] = (position) => `Step ${String(position)}`;
export const showDetailsOf: ArcMessages["showDetailsOf"] = (row) => `Details of ${row}`;
export const clearDate: ArcMessages["clearDate"] = "No date";
export const editRecordOf: ArcMessages["editRecordOf"] = (record) => `Edit ${record}`;
export const addRecord: ArcMessages["addRecord"] = "Add";
export const records: ArcMessages["records"] = "Records";
export const addressCountry: ArcMessages["addressCountry"] = "Country or region";
export const addressLine1: ArcMessages["addressLine1"] = "Street address";
export const addressLine2: ArcMessages["addressLine2"] = "Apartment, suite or building";
export const addressCity: ArcMessages["addressCity"] = "City";
export const addressRegion: ArcMessages["addressRegion"] = (kind) =>
  (
    {
      state: "State",
      province: "Province",
      county: "County",
      prefecture: "Prefecture",
      emirate: "Emirate",
      governorate: "Governorate",
    } as Readonly<Record<string, string>>
  )[kind] ?? "Region";
export const addressPostal: ArcMessages["addressPostal"] = (kind) =>
  ({ zip: "ZIP code", postcode: "Postcode", pin: "PIN code" } as Readonly<Record<string, string>>)[
    kind
  ] ?? "Postal code";
export const uploadsPending: ArcMessages["uploadsPending"] =
  "Wait for the files to finish uploading.";
export const attachedFiles: ArcMessages["attachedFiles"] = "Attached files";
export const showValue: ArcMessages["showValue"] = "Show the value";
export const hideValue: ArcMessages["hideValue"] = "Hide the value";
export const severalLines: ArcMessages["severalLines"] =
  "Several lines, such as a private key or a certificate";
export const typeSecret: ArcMessages["typeSecret"] = "Type the secret.";
export const typeSecretAgain: ArcMessages["typeSecretAgain"] =
  "Type it again. A stored secret goes only where it was given.";
export const typeItAgain: ArcMessages["typeItAgain"] = "Type it again";
export const storedSecretPlaceholder: ArcMessages["storedSecretPlaceholder"] =
  "Stored. Leave blank to keep it.";
export const storedSecretEnding: ArcMessages["storedSecretEnding"] = (hint) =>
  `Stored, ending in ${hint}. Leave blank to keep it.`;
export const storedSecretMoved: ArcMessages["storedSecretMoved"] =
  "Where it is sent has changed, and a stored secret goes only where it was given: type it again.";
export const storedSecretSince: ArcMessages["storedSecretSince"] = (hint, from) =>
  `One ending in ${hint} has been in use since ${from}.`;
export const storedSecretKept: ArcMessages["storedSecretKept"] =
  "It is stored and never shown. Leave this blank to keep it, or type a new one to replace it.";
export const forgottenOnSave: ArcMessages["forgottenOnSave"] = "It is forgotten once you save.";
export const keepIt: ArcMessages["keepIt"] = "Keep it";
export const forgetIt: ArcMessages["forgetIt"] = "Forget it";
export const chooseSecret: ArcMessages["chooseSecret"] = "Choose a secret";
export const secretNotFound: ArcMessages["secretNotFound"] = (name) =>
  `No stored secret is named ${name}.`;
export const missingSecret: ArcMessages["missingSecret"] = (name) => `${name} (not found)`;
export const notASecretReference: ArcMessages["notASecretReference"] =
  "Not a reference to a stored secret";
export const copyOf: ArcMessages["copyOf"] = (name) => `Copy ${name}`;
export const chooseAFile: ArcMessages["chooseAFile"] = "Choose a file";
export const orPasteIt: ArcMessages["orPasteIt"] = "Or paste it above, or drop a file on it.";
export const readFromFile: ArcMessages["readFromFile"] = (name, size) =>
  `Read from ${name}, ${size}`;
export const hiddenValue: ArcMessages["hiddenValue"] = "Hidden";
export const showNamed: ArcMessages["showNamed"] = (name) => `Show ${name}`;
export const hideNamed: ArcMessages["hideNamed"] = (name) => `Hide ${name}`;
export const couldNotReveal: ArcMessages["couldNotReveal"] = "Could not show it. Try again.";
export const newSecretHeading: ArcMessages["newSecretHeading"] = "Copy your new secret";
export const shownOnce: ArcMessages["shownOnce"] = "Copy it now. It is not shown again.";
export const copySecret: ArcMessages["copySecret"] = "Copy the secret";
export const worksUntil: ArcMessages["worksUntil"] = (moment) => `It works until ${moment}.`;
export const storedItSafely: ArcMessages["storedItSafely"] = "I have stored it somewhere safe";
export const secretWord: ArcMessages["secretWord"] = "Secret";
export const redacted: ArcMessages["redacted"] = "redacted";
export const scopeOutsideRole: ArcMessages["scopeOutsideRole"] =
  "Your role here does not include this.";
export const credentialCapture: ArcMessages["credentialCapture"] = "Save the captured value";
export const credentialExisting: ArcMessages["credentialExisting"] = "Use a stored secret";
export const credentialNew: ArcMessages["credentialNew"] = "Type a value";
export const credentialSourceOf: ArcMessages["credentialSourceOf"] = (name) =>
  `Where ${name} comes from`;
export const credentialSecretOf: ArcMessages["credentialSecretOf"] = (name) =>
  `The secret ${name} reads`;
export const credentialValueOf: ArcMessages["credentialValueOf"] = (name) => `The value of ${name}`;
export const credentialScopeOf: ArcMessages["credentialScopeOf"] = (name) =>
  `Where ${name} is saved`;
export const chooseSecretFor: ArcMessages["chooseSecretFor"] = (name) =>
  `Choose the secret ${name} reads.`;
export const typeValueOf: ArcMessages["typeValueOf"] = (name) => `Type the value of ${name}.`;
export const credentialsUnbound: ArcMessages["credentialsUnbound"] =
  "Choose where each secret comes from.";
export const everywhere: ArcMessages["everywhere"] = "Everywhere";
export const onlyIn: ArcMessages["onlyIn"] = (scope) => `${scope} only`;
export const readsSecret: ArcMessages["readsSecret"] = (secretName) => `Reads ${secretName}`;
export const credentialCaptured: ArcMessages["credentialCaptured"] = "Saved from what was captured";
export const credentialTyped: ArcMessages["credentialTyped"] = "Typed here";
export const sessions: ArcMessages["sessions"] = "Sessions";
export const sessionClient: ArcMessages["sessionClient"] = "Signed in on";
export const sessionWhere: ArcMessages["sessionWhere"] = "Where";
export const sessionActive: ArcMessages["sessionActive"] = "Last active";
export const thisDevice: ArcMessages["thisDevice"] = "This device";
export const unknownPlace: ArcMessages["unknownPlace"] = "Unknown";
export const noSessions: ArcMessages["noSessions"] = "Not signed in anywhere";
export const signOut: ArcMessages["signOut"] = "Sign out";
export const signedOut: ArcMessages["signedOut"] = "Signed out";
export const signOutOthers: ArcMessages["signOutOthers"] = "Sign out everywhere else";
export const signOutOthersHeading: ArcMessages["signOutOthersHeading"] =
  "Sign out everywhere else?";
export const signOutOthersDescription: ArcMessages["signOutOthersDescription"] = (count) =>
  count === 1
    ? "The other session ends at once, and whoever is using it signs in again."
    : `The ${String(count)} other sessions end at once, and whoever is using them signs in again.`;
export const connectedApps: ArcMessages["connectedApps"] = "Connected applications";
export const noConnectedApps: ArcMessages["noConnectedApps"] = "No applications connected";
export const appColumn: ArcMessages["appColumn"] = "Application";
export const appState: ArcMessages["appState"] = "Status";
export const appConnected: ArcMessages["appConnected"] = "Connected";
export const appBlocked: ArcMessages["appBlocked"] = "Blocked";
export const connectedBy: ArcMessages["connectedBy"] = "Connected by";
export const appAccess: ArcMessages["appAccess"] = "Access";
export const scopesOf: ArcMessages["scopesOf"] = (name) => `What ${name} may do`;
export const lastUsed: ArcMessages["lastUsed"] = "Last used";
export const connectedAt: ArcMessages["connectedAt"] = "Connected";
export const disconnect: ArcMessages["disconnect"] = "Disconnect";
export const disconnectHeading: ArcMessages["disconnectHeading"] = (name) => `Disconnect ${name}?`;
export const disconnectDescription: ArcMessages["disconnectDescription"] =
  "It stops working at once, and has to ask again to reconnect.";
export const appsMayConnect: ArcMessages["appsMayConnect"] = "Applications may connect";
export const connectAt: ArcMessages["connectAt"] = "Connect at";
export const copyAddress: ArcMessages["copyAddress"] = "Copy the address";
export const apiKeys: ArcMessages["apiKeys"] = "API keys";
export const noApiKeys: ArcMessages["noApiKeys"] = "No API keys yet";
export const noApiKeysDescription: ArcMessages["noApiKeysDescription"] =
  "A key lets a script, a CI job or an agent call the API with what you give it.";
export const keyName: ArcMessages["keyName"] = "Name";
export const keyColumn: ArcMessages["keyColumn"] = "Key";
export const keyCount: ArcMessages["keyCount"] = (count) =>
  count === 1 ? "1 key" : `${String(count)} keys`;
export const everyScope: ArcMessages["everyScope"] = "Every scope";
export const scopes: ArcMessages["scopes"] = "Scopes";
export const expired: ArcMessages["expired"] = "Expired";
export const createKey: ArcMessages["createKey"] = "Create key";
export const createKeyHeading: ArcMessages["createKeyHeading"] = "Create an API key";
export const createKeyDescription: ArcMessages["createKeyDescription"] =
  "It acts with what you give it until it expires or you revoke it.";
export const copyNewKey: ArcMessages["copyNewKey"] = "Copy your new key";
export const copyTheKey: ArcMessages["copyTheKey"] = "Copy the key";
export const defaultKeyName: ArcMessages["defaultKeyName"] = "default";
export const nameTheKey: ArcMessages["nameTheKey"] = "Name the key after what uses it.";
export const expiresHint: ArcMessages["expiresHint"] =
  "Make a new key before then: an expired key stops working.";
export const neverExpiresHint: ArcMessages["neverExpiresHint"] =
  "It works until revoked. Prefer an expiry for a key kept in CI.";
export const revokeKey: ArcMessages["revokeKey"] = "Revoke key";
export const revokeKeyHeading: ArcMessages["revokeKeyHeading"] = (name) => `Revoke ${name}?`;
export const revokeKeyDescription: ArcMessages["revokeKeyDescription"] =
  "Anything using it stops working at once.";
export const testConnection: ArcMessages["testConnection"] = "Test the connection";
export const test: ArcMessages["test"] = "Test";
export const probeHint: ArcMessages["probeHint"] =
  "Optional: something to read as well as connecting.";
export const testingConnection: ArcMessages["testingConnection"] = "Testing…";
export const connectionWorked: ArcMessages["connectionWorked"] = "It worked.";
export const connectionFailed: ArcMessages["connectionFailed"] = "It failed.";
export const connectionTestFailed: ArcMessages["connectionTestFailed"] =
  "Could not run the test. Try again.";
export const amountOf: ArcMessages["amountOf"] = (amount, limit) => `${amount} of ${limit}`;
export const amountNoLimit: ArcMessages["amountNoLimit"] = (amount) => `${amount}, no limit`;
export const usageNear: ArcMessages["usageNear"] = "Near the limit";
export const usageAt: ArcMessages["usageAt"] = "At the limit";
export const usageOver: ArcMessages["usageOver"] = "Over the limit";
export const segmentsOf: ArcMessages["segmentsOf"] = (segments, count) =>
  `${segments.join(", ")}; ${count} in all`;
export const tallyProgress: ArcMessages["tallyProgress"] = (settled, count) =>
  `${settled} of ${count} finished`;
export const tallyDone: ArcMessages["tallyDone"] = (count) => `All ${count} finished`;
export const connection: ArcMessages["connection"] = "Connection";
export const signalExcellent: ArcMessages["signalExcellent"] = "Excellent";
export const signalGood: ArcMessages["signalGood"] = "Good";
export const signalFair: ArcMessages["signalFair"] = "Fair";
export const signalPoor: ArcMessages["signalPoor"] = "Poor";
export const signalUnknown: ArcMessages["signalUnknown"] = "Unknown";
export const ratingGood: ArcMessages["ratingGood"] = "Good";
export const ratingFair: ArcMessages["ratingFair"] = "Needs improvement";
export const ratingPoor: ArcMessages["ratingPoor"] = "Poor";
export const uptimeUp: ArcMessages["uptimeUp"] = "Operational";
export const uptimeDegraded: ArcMessages["uptimeDegraded"] = "Partial outage";
export const uptimeDown: ArcMessages["uptimeDown"] = "Outage";
export const uptimeNone: ArcMessages["uptimeNone"] = "No data";
export const uptimeShare: ArcMessages["uptimeShare"] = (share) => `${share} uptime`;
export const stageDone: ArcMessages["stageDone"] = ", completed";
export const legendShown: ArcMessages["legendShown"] = (label, shown, count) =>
  `${label}: ${shown} of ${count}`;
export const showEvery: ArcMessages["showEvery"] = "Show all";
export const chartSeries: ArcMessages["chartSeries"] = "Series";
export const chartNotes: ArcMessages["chartNotes"] = "Notes on the chart";
export const pointStatus: ArcMessages["pointStatus"] = "Status";
export const personMissing: ArcMessages["personMissing"] = "This person could not be found.";
export const contactDetails: ArcMessages["contactDetails"] = "Contact details";
export const localTime: ArcMessages["localTime"] = "Local time";
export const timeIn: ArcMessages["timeIn"] = (time, zone) => `${time}, ${zone}`;
export const about: ArcMessages["about"] = "About";
export const removePreview: ArcMessages["removePreview"] = "Remove preview";
export const blankTemplate: ArcMessages["blankTemplate"] = "Start blank";
export const blankTemplateDescription: ArcMessages["blankTemplateDescription"] =
  "An empty one, to fill in yourself.";
export const templateCategories: ArcMessages["templateCategories"] = "Categories";
export const allTemplates: ArcMessages["allTemplates"] = "All";
export const noTemplates: ArcMessages["noTemplates"] = "No templates here yet.";
export const templatePreview: ArcMessages["templatePreview"] = "Chosen template";
export const chooseTemplate: ArcMessages["chooseTemplate"] =
  "Choose a template to see what it holds.";
export const useTemplate: ArcMessages["useTemplate"] = "Use this template";
export const nameTheTemplate: ArcMessages["nameTheTemplate"] =
  "Name the template so others can find it.";
export const saveAsTemplate: ArcMessages["saveAsTemplate"] = "Save as a template";
export const saveTemplate: ArcMessages["saveTemplate"] = "Save template";
export const templateName: ArcMessages["templateName"] = "Name";
export const templateDescription: ArcMessages["templateDescription"] = "What it is for";
export const templateCategory: ArcMessages["templateCategory"] = "Category";
export const noCategory: ArcMessages["noCategory"] = "No category";
export const startFrom: ArcMessages["startFrom"] = "Start from";
export const setStatus: ArcMessages["setStatus"] = "Set a status";
export const statusText: ArcMessages["statusText"] = "Status";
export const statusPlaceholder: ArcMessages["statusPlaceholder"] = "What are you up to?";
export const statusEmoji: ArcMessages["statusEmoji"] = "Choose an emoji for your status";
export const statusSuggestions: ArcMessages["statusSuggestions"] = "Suggestions";
export const statusNeedsSomething: ArcMessages["statusNeedsSomething"] =
  "Add an emoji or a few words.";
export const clearStatus: ArcMessages["clearStatus"] = "Clear status";
export const clearAfter: ArcMessages["clearAfter"] = "Clear after";
export const clearNever: ArcMessages["clearNever"] = "Don't clear";
export const clearIn30Minutes: ArcMessages["clearIn30Minutes"] = "30 minutes";
export const clearIn1Hour: ArcMessages["clearIn1Hour"] = "1 hour";
export const clearIn4Hours: ArcMessages["clearIn4Hours"] = "4 hours";
export const clearToday: ArcMessages["clearToday"] = "Today";
export const clearThisWeek: ArcMessages["clearThisWeek"] = "This week";
export const problems: ArcMessages["problems"] = "Problems";
export const problemSeverities: ArcMessages["problemSeverities"] = "Severities";
export const problemsSearch: ArcMessages["problemsSearch"] = "Filter problems";
export const problemsLoading: ArcMessages["problemsLoading"] = "Checking...";
export const problemsEmpty: ArcMessages["problemsEmpty"] = "No problems";
export const problemsNoMatches: ArcMessages["problemsNoMatches"] = "No problems match";
export const problemsMatch: ArcMessages["problemsMatch"] = (count) =>
  count === 1 ? "1 problem matches" : `${String(count)} problems match`;
export const problemCount: ArcMessages["problemCount"] = (count) =>
  count === 1 ? "1 problem" : `${String(count)} problems`;
export const severityError: ArcMessages["severityError"] = "Error";
export const severityWarning: ArcMessages["severityWarning"] = "Warning";
export const severityInfo: ArcMessages["severityInfo"] = "Info";
export const severityHint: ArcMessages["severityHint"] = "Hint";
export const statusBar: ArcMessages["statusBar"] = "Status bar";
export const problemsSummary: ArcMessages["problemsSummary"] = (errors, warnings) =>
  `${errors === 1 ? "1 error" : `${String(errors)} errors`}, ${
    warnings === 1 ? "1 warning" : `${String(warnings)} warnings`
  }`;
export const showProblems: ArcMessages["showProblems"] = (summary) => `${summary}. Show problems`;
export const cursorPosition: ArcMessages["cursorPosition"] = (line, column) =>
  `Ln ${String(line)}, Col ${String(column)}`;
export const cursorSelected: ArcMessages["cursorSelected"] = (count) =>
  `(${String(count)} selected)`;
export const changeLanguage: ArcMessages["changeLanguage"] = (language) =>
  `${language}. Change language`;
export const languageServer: ArcMessages["languageServer"] = "Language server";
export const editorCommands: ArcMessages["editorCommands"] = "Editor";
export const formatDocument: ArcMessages["formatDocument"] = "Format document";
export const renameSymbol: ArcMessages["renameSymbol"] = "Rename symbol";
export const goToDefinition: ArcMessages["goToDefinition"] = "Go to definition";
export const peekReferences: ArcMessages["peekReferences"] = "Peek references";
export const goToSymbolInFile: ArcMessages["goToSymbolInFile"] = "Go to symbol in file";
export const languageServerStarting: ArcMessages["languageServerStarting"] = (name) =>
  `Starting ${name}`;
export const languageServerStopped: ArcMessages["languageServerStopped"] = (name) =>
  `${name} stopped`;
export const sideBar: ArcMessages["sideBar"] = "Side bar";
export const workbenchPanel: ArcMessages["workbenchPanel"] = "Panel";
export const workbenchCommands: ArcMessages["workbenchCommands"] = "View";
export const showPart: ArcMessages["showPart"] = (label) => `Show ${label}`;
export const toggleSideBar: ArcMessages["toggleSideBar"] = "Toggle side bar";
export const togglePanel: ArcMessages["togglePanel"] = "Toggle panel";
export const togglePart: ArcMessages["togglePart"] = (label) => `Toggle ${label}`;
export const maximisePanel: ArcMessages["maximisePanel"] = "Maximise panel";
export const restorePanel: ArcMessages["restorePanel"] = "Restore panel";
export const hidePanel: ArcMessages["hidePanel"] = "Close panel";
export const focusNextPart: ArcMessages["focusNextPart"] = "Focus next part";
export const focusPreviousPart: ArcMessages["focusPreviousPart"] = "Focus previous part";
export const commandPalette: ArcMessages["commandPalette"] = "Search commands";
export const testResults: ArcMessages["testResults"] = "Test results";
export const testResult: ArcMessages["testResult"] = "Test result";
export const testStatuses: ArcMessages["testStatuses"] = "Statuses";
export const testPassed: ArcMessages["testPassed"] = "Passed";
export const testFailed: ArcMessages["testFailed"] = "Failed";
export const testSkipped: ArcMessages["testSkipped"] = "Skipped";
export const testRunning: ArcMessages["testRunning"] = "Running";
export const testQueued: ArcMessages["testQueued"] = "Queued";
export const runAllTests: ArcMessages["runAllTests"] = "Run all";
export const rerunFailedTests: ArcMessages["rerunFailedTests"] = "Rerun failed";
export const stopTests: ArcMessages["stopTests"] = "Stop";
export const runTest: ArcMessages["runTest"] = (name) => `Run ${name}`;
export const rerunTest: ArcMessages["rerunTest"] = (name) => `Rerun ${name}`;
export const testsTook: ArcMessages["testsTook"] = (duration) => `Took ${duration}`;
export const testsLoading: ArcMessages["testsLoading"] = "Finding tests...";
export const testsEmpty: ArcMessages["testsEmpty"] = "No tests yet";
export const testsNoMatches: ArcMessages["testsNoMatches"] = "No tests match";
export const testChoose: ArcMessages["testChoose"] = "Choose a test to see its result.";
export const testExpected: ArcMessages["testExpected"] = "Expected";
export const testActual: ArcMessages["testActual"] = "Received";
export const goToSource: ArcMessages["goToSource"] = "Go to source";
export const resultsFilter: ArcMessages["resultsFilter"] = "Filter";
export const resultsStatuses: ArcMessages["resultsStatuses"] = "Show";
export const resultsGroupBy: ArcMessages["resultsGroupBy"] = "Group by";
export const resultsGroupNone: ArcMessages["resultsGroupNone"] = "None";
export const resultsGroupFile: ArcMessages["resultsGroupFile"] = "File";
export const resultsLoading: ArcMessages["resultsLoading"] = "Loading...";
export const resultsEmpty: ArcMessages["resultsEmpty"] = "No results";
export const resultsNoMatches: ArcMessages["resultsNoMatches"] = "No results match";
export const resultsMatch: ArcMessages["resultsMatch"] = (count) =>
  count === 1 ? "1 result matches" : `${String(count)} results match`;
export const resultsChoose: ArcMessages["resultsChoose"] = "Choose a row to see it here.";
export const resultPlace: ArcMessages["resultPlace"] = (document, position) =>
  `${document}, ${position}`;
export const coverage: ArcMessages["coverage"] = "Coverage";
export const coverageNone: ArcMessages["coverageNone"] = "none";
export const coverageOf: ArcMessages["coverageOf"] = (name, hit, all) =>
  `Coverage of ${name}: ${String(hit)} of ${String(all)}`;
export const findingFlow: ArcMessages["findingFlow"] = "Flow";
export const findingFix: ArcMessages["findingFix"] = "Fix";
export const share: ArcMessages["share"] = "Share";
export const shareDescription: ArcMessages["shareDescription"] =
  "Anyone with the link opens this as it is now.";
export const shareFailed: ArcMessages["shareFailed"] = "This could not be put in a link.";
export const sharePreparing: ArcMessages["sharePreparing"] = "Making the link...";
export const shareLink: ArcMessages["shareLink"] = "Link";
export const shareSize: ArcMessages["shareSize"] = (characters, before, compressed) =>
  `${characters} characters: ${before} of state, compressed to ${compressed}`;
export const shareTooLong: ArcMessages["shareTooLong"] =
  "A link this long may be cut short by some chats and mail apps.";
export const checks: ArcMessages["checks"] = "Checks";
export const checkVerdicts: ArcMessages["checkVerdicts"] = "Verdicts";
export const checksSearch: ArcMessages["checksSearch"] = "Filter checks";
export const checksLoading: ArcMessages["checksLoading"] = "Checking...";
export const checksEmpty: ArcMessages["checksEmpty"] = "No checks yet";
export const checksNoMatches: ArcMessages["checksNoMatches"] = "No checks match";
export const checksMatch: ArcMessages["checksMatch"] = (count) =>
  count === 1 ? "1 check matches" : `${String(count)} checks match`;
export const verdictProved: ArcMessages["verdictProved"] = "Proved";
export const verdictFalsified: ArcMessages["verdictFalsified"] = "Falsified";
export const verdictUnknown: ArcMessages["verdictUnknown"] = "Unknown";
export const verdictError: ArcMessages["verdictError"] = "Error";
export const verdictTimeout: ArcMessages["verdictTimeout"] = "Timed out";
export const counterexample: ArcMessages["counterexample"] = "Counterexample";
export const counterexampleOf: ArcMessages["counterexampleOf"] = (name) =>
  `Counterexample to ${name}`;

export { continue_ as continue, delete_ as delete };

export const replSuggestions: ArcMessages["replSuggestions"] = "Suggestions";
export const replCommands: ArcMessages["replCommands"] = "Commands";
export const replHelpSummary: ArcMessages["replHelpSummary"] =
  "List the commands, or show how to use one";
export const replClearSummary: ArcMessages["replClearSummary"] = "Clear the transcript";
export const replUnknownCommand: ArcMessages["replUnknownCommand"] = (name) =>
  `Unknown command ${name}. :help lists the commands.`;
export const replUsage: ArcMessages["replUsage"] = (usage) => `Usage: ${usage}`;
export const replStarters: ArcMessages["replStarters"] = "Try one";
export const runLog: ArcMessages["runLog"] = "Runs";
export const runLogEmpty: ArcMessages["runLogEmpty"] = "Nothing has run yet.";
export const runLogNoMatches: ArcMessages["runLogNoMatches"] = "No run matches the filter.";
export const runLogFilter: ArcMessages["runLogFilter"] = "Filter runs";
export const runLogRerun: ArcMessages["runLogRerun"] = "Run again";
export const runLogClear: ArcMessages["runLogClear"] = "Clear runs";
export const runLogTime: ArcMessages["runLogTime"] = "Time";
export const runLogStatus: ArcMessages["runLogStatus"] = "Status";
export const runLogKind: ArcMessages["runLogKind"] = "Kind";
export const runLogTitle: ArcMessages["runLogTitle"] = "Ran";
export const runLogScope: ArcMessages["runLogScope"] = "Where";
export const runLogReference: ArcMessages["runLogReference"] = "Reference";
export const runLogDetail: ArcMessages["runLogDetail"] = "Run detail";
export const runLogPick: ArcMessages["runLogPick"] = "Choose a run to see what it did.";
export const runPassed: ArcMessages["runPassed"] = "Succeeded";
export const runFailed: ArcMessages["runFailed"] = "Failed";
export const runRunning: ArcMessages["runRunning"] = "Running";
export const runPending: ArcMessages["runPending"] = "Pending";
export const runLogCount: ArcMessages["runLogCount"] = (shown, all) =>
  shown === all ? `${String(all)} runs` : `${String(shown)} of ${String(all)} runs`;
export const trace: ArcMessages["trace"] = "Trace";
export const traceEmpty: ArcMessages["traceEmpty"] = "No steps.";
export const inspectorBytes: ArcMessages["inspectorBytes"] = (count) =>
  count === 1 ? "1 byte" : `${String(count)} bytes`;
export const inspectorDecoded: ArcMessages["inspectorDecoded"] = "decoded";
export const inspectorAdded: ArcMessages["inspectorAdded"] = "Added";
export const inspectorRemoved: ArcMessages["inspectorRemoved"] = "Removed";
export const inspectorChanged: ArcMessages["inspectorChanged"] = "Changed";
export const inspectorWas: ArcMessages["inspectorWas"] = (value) => `was ${value}`;
export const inspectorLoading: ArcMessages["inspectorLoading"] = "Reading";
export const inspectorGone: ArcMessages["inspectorGone"] = "No longer available";
export const searchFiles: ArcMessages["searchFiles"] = "Search";
export const replaceFiles: ArcMessages["replaceFiles"] = "Replace";
export const toggleReplace: ArcMessages["toggleReplace"] = "Toggle replace";
export const matchWholeWord: ArcMessages["matchWholeWord"] = "Match whole word";
export const useRegularExpression: ArcMessages["useRegularExpression"] = "Use regular expression";
export const replaceInFile: ArcMessages["replaceInFile"] = "Replace all in this file";
export const dismissMatch: ArcMessages["dismissMatch"] = "Dismiss";
export const searchSummary: ArcMessages["searchSummary"] = (results, fileCount) =>
  `${results === 1 ? "1 result" : `${String(results)} results`} in ${fileCount === 1 ? "1 file" : `${String(fileCount)} files`}`;
export const searchCapped: ArcMessages["searchCapped"] = (limit) =>
  `The first ${String(limit)} results. Narrow the search to see the rest.`;
export const searchNothing: ArcMessages["searchNothing"] = "No results found.";
export const searchStart: ArcMessages["searchStart"] = "Type to search every file.";
export const searchInvalid: ArcMessages["searchInvalid"] = "Not a valid regular expression";
export const collapseAll: ArcMessages["collapseAll"] = "Collapse all";
export const expandAll: ArcMessages["expandAll"] = "Expand all";
export const clearSearch: ArcMessages["clearSearch"] = "Clear search results";
export const replacedCount: ArcMessages["replacedCount"] = (results, fileCount) =>
  `Replaced ${results === 1 ? "1 result" : `${String(results)} results`} in ${fileCount === 1 ? "1 file" : `${String(fileCount)} files`}`;
export const pickerFilter: ArcMessages["pickerFilter"] = "Filter";
export const pickerNothing: ArcMessages["pickerNothing"] = "Nothing matches.";
export const pickerCurrent: ArcMessages["pickerCurrent"] = "Current";
export const invokeRead: ArcMessages["invokeRead"] = "Read";
export const invokeWrite: ArcMessages["invokeWrite"] = "Write";
export const invokeConstructor: ArcMessages["invokeConstructor"] = "Constructor";
export const invokeOptions: ArcMessages["invokeOptions"] = (param) => `Options for ${param}`;
export const invokeWriteAs: ArcMessages["invokeWriteAs"] = (label) => `Write as ${label}`;
export const invokeBuild: ArcMessages["invokeBuild"] = "Build from its type";
export const invokeFill: ArcMessages["invokeFill"] = (source) => `Fill with ${source}`;
export const invokeInferred: ArcMessages["invokeInferred"] = (type) => `${type}, inferred`;
export const invokeAny: ArcMessages["invokeAny"] = "any";
export const invokeWholeNumber: ArcMessages["invokeWholeNumber"] = "Write a whole number";
export const invokeNumber: ArcMessages["invokeNumber"] = "Write a number such as 1.5";
export const invokeTime: ArcMessages["invokeTime"] = "Write a time such as 2024-01-01T00:00:00Z";
export const invokeAtLeast: ArcMessages["invokeAtLeast"] = (bound) => `Write ${bound} or more`;
export const invokeAtMost: ArcMessages["invokeAtMost"] = (bound) => `Write ${bound} or less`;
export const invokeAbove: ArcMessages["invokeAbove"] = (bound) => `Write more than ${bound}`;
export const invokeBelow: ArcMessages["invokeBelow"] = (bound) => `Write less than ${bound}`;
export const invokeShortest: ArcMessages["invokeShortest"] = (characters) =>
  `Write at least ${characters === 1 ? "1 character" : `${String(characters)} characters`}`;
export const invokeLongest: ArcMessages["invokeLongest"] = (characters) =>
  `Write at most ${characters === 1 ? "1 character" : `${String(characters)} characters`}`;
export const invokePattern: ArcMessages["invokePattern"] = (pattern) =>
  `Write text that matches ${pattern}`;
export const invokeFewestItems: ArcMessages["invokeFewestItems"] = (items) =>
  `Add at least ${items === 1 ? "1 item" : `${String(items)} items`}`;
export const invokeMostItems: ArcMessages["invokeMostItems"] = (items) =>
  `Keep at most ${items === 1 ? "1 item" : `${String(items)} items`}`;
export const invokeOtherModes: ArcMessages["invokeOtherModes"] = "Other ways to run it";
export const invokeFailed: ArcMessages["invokeFailed"] = (title) => `${title}: failed`;
export const invokeShowEntry: ArcMessages["invokeShowEntry"] = "Show in the run log";
export const invokeResult: ArcMessages["invokeResult"] = "Result";
export const catalogRefresh: ArcMessages["catalogRefresh"] = "Refresh";
export const catalogSearch: ArcMessages["catalogSearch"] = "Find by name";
export const catalogScopes: ArcMessages["catalogScopes"] = "Where to look";
export const catalogLoading: ArcMessages["catalogLoading"] = "Reading…";
export const catalogFailed: ArcMessages["catalogFailed"] = "It did not load";
export const catalogEmpty: ArcMessages["catalogEmpty"] = "Nothing here yet";
export const catalogNoMatches: ArcMessages["catalogNoMatches"] = "Nothing has that name";
export const symbolOverview: ArcMessages["symbolOverview"] = "Overview";
export const symbolPinned: ArcMessages["symbolPinned"] = "Kept in view";
export const symbolChoose: ArcMessages["symbolChoose"] = "Choose one from the list.";
export const approvalRefused: ArcMessages["approvalRefused"] = "Refused";
export const approvalDetails: ArcMessages["approvalDetails"] = "Details";
export const walletConnect: ArcMessages["walletConnect"] = "Connect wallet";
export const walletConnectHeading: ArcMessages["walletConnectHeading"] = "Connect a wallet";
export const walletConnecting: ArcMessages["walletConnecting"] = "Connecting…";
export const walletConnected: ArcMessages["walletConnected"] = "Connected";
export const walletRecent: ArcMessages["walletRecent"] = "Recent";
export const walletMore: ArcMessages["walletMore"] = "More wallets";
export const walletGet: ArcMessages["walletGet"] = "Get";
export const walletNotInstalled: ArcMessages["walletNotInstalled"] = "Not installed";
export const walletSearching: ArcMessages["walletSearching"] = "Looking for wallets…";
export const walletNone: ArcMessages["walletNone"] = "No wallets found";
export const walletNoneDetail: ArcMessages["walletNoneDetail"] =
  "Install a wallet, then come back to connect it.";
export const walletOpening: ArcMessages["walletOpening"] = (name) => `Opening ${name}…`;
export const walletConfirm: ArcMessages["walletConfirm"] = (name) =>
  `Confirm the connection in ${name}.`;
export const walletScan: ArcMessages["walletScan"] = (name) => `Scan with ${name}`;
export const walletScanDetail: ArcMessages["walletScanDetail"] = (name) =>
  `Open ${name} on your phone and scan this code.`;
export const walletCopyLink: ArcMessages["walletCopyLink"] = "Copy link";
export const walletOpenApp: ArcMessages["walletOpenApp"] = (name) => `Open ${name}`;
export const walletWaiting: ArcMessages["walletWaiting"] = (name) => `Waiting for ${name}…`;
export const walletFailed: ArcMessages["walletFailed"] = (name) => `Could not connect to ${name}`;
export const walletRejected: ArcMessages["walletRejected"] = "Request cancelled";
export const walletRejectedDetail: ArcMessages["walletRejectedDetail"] = (name) =>
  `The request was declined in ${name}.`;
export const walletWrongNetworkIn: ArcMessages["walletWrongNetworkIn"] = (name) =>
  `Wrong network in ${name}`;
export const walletLocked: ArcMessages["walletLocked"] = (name) => `${name} is locked`;
export const walletLockedDetail: ArcMessages["walletLockedDetail"] = (name) =>
  `Unlock ${name}, then try again.`;
export const walletTryAgain: ArcMessages["walletTryAgain"] = "Try again";
export const walletUse: ArcMessages["walletUse"] = (name) => `Use ${name}`;
export const walletChooseAccount: ArcMessages["walletChooseAccount"] = "Choose an account";
export const walletNewAccount: ArcMessages["walletNewAccount"] = "New account";
export const walletCopyAddress: ArcMessages["walletCopyAddress"] = "Copy address";
export const walletAccountLabel: ArcMessages["walletAccountLabel"] = (name) => `Wallet: ${name}`;
export const walletWrongNetwork: ArcMessages["walletWrongNetwork"] = "Wrong network";
export const walletNetworkMismatch: ArcMessages["walletNetworkMismatch"] = (wallet, has, wants) =>
  `${wallet} is on ${has}. This app uses ${wants}: switch networks in the wallet.`;
export const walletBalance: ArcMessages["walletBalance"] = "Balance";
export const walletAssets: ArcMessages["walletAssets"] = "Assets";
export const walletAddresses: ArcMessages["walletAddresses"] = "Addresses";
export const walletAccounts: ArcMessages["walletAccounts"] = "Accounts";
export const walletSwitch: ArcMessages["walletSwitch"] = "Switch wallet";
export const walletDisconnect: ArcMessages["walletDisconnect"] = "Disconnect";
export const walletShowBalances: ArcMessages["walletShowBalances"] = "Show balances";
export const walletHideBalances: ArcMessages["walletHideBalances"] = "Hide balances";
export const walletExplorer: ArcMessages["walletExplorer"] = "View in explorer";
export const walletRefresh: ArcMessages["walletRefresh"] = "Refresh";
