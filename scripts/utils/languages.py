from dataclasses import dataclass


@dataclass(frozen=True)
class LanguageConfig:
    code: str
    translation_source_code: str
    pronunciation_language: str
    tts_language_code: str
    tts_voice_name: str


LANGUAGES = {
    "en": LanguageConfig(
        code="en",
        translation_source_code="en",
        pronunciation_language="en-us",
        tts_language_code="en-US",
        tts_voice_name="en-US-Neural2-F",
    ),
    "de": LanguageConfig(
        code="de",
        translation_source_code="de",
        pronunciation_language="de",
        tts_language_code="de-DE",
        tts_voice_name="de-DE-Neural2-G",
    ),
}
SUPPORTED_LANGUAGE_CODES = tuple(LANGUAGES)


def get_language_config(language_code: str) -> LanguageConfig:
    """Return settings for a supported target language."""
    normalized_code = language_code.strip().lower()
    try:
        return LANGUAGES[normalized_code]
    except KeyError as error:
        supported_languages = ", ".join(sorted(LANGUAGES))
        raise ValueError(
            f"Unsupported language '{language_code}'. Choose from: {supported_languages}."
        ) from error
