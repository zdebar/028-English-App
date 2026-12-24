"""Fill blank Czech translations in vocabulary CSV files."""

import argparse
import os
import re
import sys
from pathlib import Path

import pandas as pd

sys.path.append(str(Path(__file__).resolve().parent.parent))

from scripts.utils.languages import SUPPORTED_LANGUAGE_CODES, get_language_config


PREPARED_FILE_PATTERN = re.compile(r"_\d{8}(?:T\d{6}Z)?$")
TRANSLATION_ENDPOINT = "https://translation.googleapis.com/v3/projects/{project}/locations/global:translateText"
MAX_BATCH_ITEMS = 100
MAX_BATCH_CHARACTERS = 25000


def translate_texts(texts: list[str], source_language: str) -> list[str]:
    """Translate a list of texts to Czech with Google Cloud Translation v3."""
    if not texts:
        return []

    try:
        import google.auth
        from google.auth.transport.requests import AuthorizedSession
    except ImportError as error:
        raise RuntimeError(
            "Google Cloud Translation needs google-auth. Install it with "
            "'pip install google-auth requests'."
        ) from error

    credentials, discovered_project = google.auth.default(
        scopes=["https://www.googleapis.com/auth/cloud-translation"]
    )
    project_id = (
        os.getenv("GOOGLE_CLOUD_PROJECT")
        or os.getenv("GCLOUD_PROJECT")
        or discovered_project
    )
    if not project_id:
        raise RuntimeError(
            "Google Cloud project ID is missing. Set GOOGLE_CLOUD_PROJECT."
        )

    session = AuthorizedSession(credentials)
    endpoint = TRANSLATION_ENDPOINT.format(project=project_id)
    translated_texts: list[str] = []

    for batch in _split_batches(texts):
        response = session.post(
            endpoint,
            json={
                "contents": batch,
                "sourceLanguageCode": source_language,
                "targetLanguageCode": "cs",
                "mimeType": "text/plain",
            },
            timeout=60,
        )
        response.raise_for_status()
        translated = response.json().get("translations", [])
        if len(translated) != len(batch):
            raise RuntimeError(
                "Google Cloud Translation returned a different number of rows "
                "than it received."
            )
        translated_texts.extend(item.get("translatedText", "") for item in translated)

    return translated_texts


def translate_csv_file(
    file_path: Path,
    source_language: str,
    overwrite: bool = False,
) -> int:
    """Translate blank Czech cells and save the CSV after all requests succeed."""
    df = pd.read_csv(file_path, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    if "target_text" not in df.columns and "english" in df.columns:
        df = df.rename(columns={"english": "target_text"})
    if "target_text" not in df.columns:
        print(f"Skipping CSV without target_text or english column: {file_path}")
        return 0

    if "czech" not in df.columns:
        df["czech"] = ""
    if "czech_description" not in df.columns:
        df["czech_description"] = ""

    target_text = df["target_text"].astype(str).str.strip()
    czech_text = df["czech"].astype(str).str.strip()
    should_translate = target_text.ne("") & (overwrite | czech_text.eq(""))
    row_positions = df.index[should_translate].tolist()
    if not row_positions:
        print(f"No untranslated rows: {file_path}")
        return 0

    source_texts = [target_text.loc[position] for position in row_positions]
    unique_texts = list(dict.fromkeys(source_texts))
    unique_translations = translate_texts(unique_texts, source_language)
    translation_by_text = dict(zip(unique_texts, unique_translations, strict=True))
    for position, source in zip(row_positions, source_texts, strict=True):
        df.at[position, "czech"] = translation_by_text[source]

    temporary_path = file_path.with_name(f"{file_path.stem}.tmp{file_path.suffix}")
    df.to_csv(temporary_path, index=False, encoding="utf-8-sig")
    temporary_path.replace(file_path)
    print(f"Translated {len(row_positions)} rows: {file_path}")
    return len(row_positions)


def get_source_csv_files(data_dir: Path) -> list[Path]:
    """Return source CSVs and skip timestamped preparation outputs."""
    if not data_dir.exists():
        return []
    return [
        path
        for path in sorted(data_dir.iterdir())
        if path.is_file()
        and path.suffix.lower() == ".csv"
        and not PREPARED_FILE_PATTERN.search(path.stem)
    ]


def _split_batches(texts: list[str]) -> list[list[str]]:
    batches: list[list[str]] = []
    current_batch: list[str] = []
    current_characters = 0

    for text in texts:
        if len(text) > MAX_BATCH_CHARACTERS:
            raise ValueError(
                f"A single target text is longer than {MAX_BATCH_CHARACTERS} characters."
            )
        if current_batch and (
            len(current_batch) >= MAX_BATCH_ITEMS
            or current_characters + len(text) > MAX_BATCH_CHARACTERS
        ):
            batches.append(current_batch)
            current_batch = []
            current_characters = 0
        current_batch.append(text)
        current_characters += len(text)

    if current_batch:
        batches.append(current_batch)
    return batches


def main() -> None:
    try:
        from dotenv import load_dotenv

        load_dotenv()
    except ImportError:
        pass

    parser = argparse.ArgumentParser(
        description="Translate blank Czech cells in CSVs with Google Cloud Translation."
    )
    parser.add_argument(
        "--language",
        choices=SUPPORTED_LANGUAGE_CODES,
        required=True,
    )
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=Path(__file__).resolve().parent / "data" / "prepare",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Translate rows even when the Czech cell already has text.",
    )
    args = parser.parse_args()
    language = get_language_config(args.language)

    files = get_source_csv_files(args.data_dir)
    if not files:
        print(f"No source CSV files found in: {args.data_dir}")
        return

    for file_path in files:
        translate_csv_file(
            file_path,
            source_language=language.translation_source_code,
            overwrite=args.overwrite,
        )


if __name__ == "__main__":
    main()
