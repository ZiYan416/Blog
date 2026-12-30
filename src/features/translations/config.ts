import "server-only"

export function translationsEnabled() {
  return process.env.READER_TRANSLATIONS_ENABLED === "true"
}

export function automaticTranslationsEnabled() {
  return translationsEnabled() && process.env.AZURE_TRANSLATOR_F0_ENABLED === "true" &&
    Boolean(process.env.AZURE_TRANSLATOR_KEY?.trim())
}
