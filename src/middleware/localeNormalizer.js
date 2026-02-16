const SUPPORTED_LOCALES = ['en', 'ja', 'de', 'fr', 'es', 'zh', 'ko', 'pt', 'it', 'nl', 'ru', 'ar'];

function localeNormalizer(req, res, next) {
  const locale = req.params.locale;

  if (!locale) {
    return res.status(400).json({ error: 'Locale parameter is required' });
  }

  const normalizedLocale = locale.toLowerCase().trim();

  if (!SUPPORTED_LOCALES.includes(normalizedLocale)) {
    return res.status(400).json({
      error: `Unsupported locale: ${locale}. Supported locales: ${SUPPORTED_LOCALES.join(', ')}`
    });
  }

  req.locale = normalizedLocale;
  next();
}

module.exports = localeNormalizer;
