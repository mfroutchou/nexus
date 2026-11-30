/** Classification best-effort pour éviter d'afficher des utilitaires comme des jeux. */

/** Vrais jeux Microsoft : leur préfixe `Microsoft.` ne doit pas les faire exclure. */
const MICROSOFT_GAME = /^microsoft\.(minecraft|forza|halo|gears|flightsimulator|zootycoon|ageofempires|solitairecollection|asphalt|lego|disney|warhammer)/i;

/** Marques d'applications : recherchées en sous-chaîne (ex. `SpotifyAB.SpotifyMusic`). */
const NON_GAME_BRANDS = /spotify|netflix|youtube|instagram|tiktok|whatsapp|telegram|facebook|discord|dropbox|adobe|photoshop|illustrator|premiere|lightroom|skype|slack|amazon|ebay|paypal|twitch|onedrive|chrome|firefox|opera|brave/i;

const NON_GAME_PATTERNS: RegExp[] = [
  /\b(launcher|client|companion|overlay|setup|installer|uninstall|redistributable|redist|runtime|framework|sdk|toolkit|audio driver|graphics driver|display driver|service pack|patch|updater|update)\b/i,
  /\b(browser|chrome|firefox|edge|opera|brave|safari)\b/i,
  /\b(office|excel|word|powerpoint|outlook|onedrive|teams|skype|zoom|discord|slack|telegram|whatsapp|facebook|instagram|tiktok|spotify|netflix|youtube|amazon|ebay|paypal|twitch|dropbox)\b/i,
  /\b(adobe|acrobat|photoshop|illustrator|premiere|lightroom|autocad|itunes)\b/i,
  /\b(calculator|photos|maps|weather|news|finance|mail|calendar|clock|alarm|camera|recorder|notepad|terminal|powershell|regedit|control panel|settings|store|app installer|xbox|gaming services|game bar|game pass|microsoft store|windows)\b/i,
  /\b(hevc|av1|aac|webview|vclibs|ui\.xaml|\.net|media foundation|language pack|font|wallpaper|screensaver|theme|antivirus|security|defender|support assistant|diagnostic|health)\b/i,
  /\b(steam|epic games launcher|epic games store|gog galaxy|ubisoft connect|ea app|battle\.net|rockstar games launcher|rockstar social club)\b/i,
];

export function isKnownMicrosoftGame(name: string): boolean {
  return MICROSOFT_GAME.test(name.trim().toLowerCase());
}

/** Un nom est accepté comme jeu sauf s'il correspond à un motif d'application/utilitaire connu. */
export function isLikelyGameName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  if (NON_GAME_BRANDS.test(normalized)) return false;
  return !NON_GAME_PATTERNS.some((pattern) => pattern.test(normalized));
}
