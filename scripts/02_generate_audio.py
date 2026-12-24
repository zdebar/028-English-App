"""Generate language-specific audio for prepared vocabulary CSV files.

Audio is synthesized from ``target_text`` (or legacy ``english``). Pass
``--ipa`` to use the ``pronunciation`` column. Use ``--language`` to select the
language settings and audio subfolder.
"""

import argparse
import asyncio
import os
import re
import sys

import pandas as pd

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from scripts.utils.audio import (
    generate_audio_with_google_cloud,
    generate_audio_with_google_cloud_from_ipa,
)
from scripts.utils.languages import SUPPORTED_LANGUAGE_CODES, get_language_config


PREPARED_FILE_PATTERN = re.compile(r"_\d{8}(?:T\d{6}Z)?$")
LANGUAGE_PREPARED_FILE_PATTERN = re.compile(r"_(en|de)_\d{8}(?:T\d{6}Z)?$")


async def generate_audio_for_csv(
    file_path: str,
    audio_folder: str,
    language_code: str = "en",
    use_ipa: bool = False,
) -> None:
    """Generate audio in the selected mode and save filenames to the CSV."""
    language = get_language_config(language_code)
    df = pd.read_csv(file_path, skipinitialspace=True)
    text_column = "target_text" if "target_text" in df.columns else "english"
    required_columns = {text_column}
    if use_ipa:
        required_columns.add("pronunciation")

    missing_columns = required_columns.difference(df.columns)
    if missing_columns:
        print(
            f"Skipping CSV without required columns {sorted(missing_columns)}: "
            f"{file_path}"
        )
        return

    if use_ipa:
        df = await generate_audio_with_google_cloud_from_ipa(
            df,
            audio_folder,
            language_code=language.tts_language_code,
            overwrite_existing=True,
            voice_name=language.tts_voice_name,
            text_column=text_column,
        )
    else:
        df = await generate_audio_with_google_cloud(
            df,
            audio_folder,
            language_code=language.tts_language_code,
            voice_name=language.tts_voice_name,
            text_column=text_column,
        )

    df.to_csv(file_path, index=False)
    print(f"Audio names added and saved: {file_path}")


async def generate_audio_in_folder(
    data_dir: str,
    audio_folder: str,
    language_code: str = "en",
    use_ipa: bool = False,
) -> None:
    """Generate audio for timestamped CSVs produced by 01_prepare_data.py."""
    prepared_files = get_prepared_csv_files(data_dir, language_code=language_code)
    if not prepared_files:
        print(f"No prepared CSV files found in: {data_dir}")
        return

    os.makedirs(audio_folder, exist_ok=True)
    for file_path in prepared_files:
        await generate_audio_for_csv(
            file_path,
            audio_folder,
            language_code=language_code,
            use_ipa=use_ipa,
        )


def get_prepared_csv_files(data_dir: str, language_code: str = "en") -> list[str]:
    prepared_files = []
    for entry in sorted(os.listdir(data_dir)):
        file_path = os.path.join(data_dir, entry)
        if not os.path.isfile(file_path) or not entry.lower().endswith(".csv"):
            continue
        file_stem = os.path.splitext(entry)[0]
        language_match = LANGUAGE_PREPARED_FILE_PATTERN.search(file_stem)
        if language_match:
            if language_match.group(1) == language_code:
                prepared_files.append(file_path)
            continue
        if language_code == "en" and PREPARED_FILE_PATTERN.search(file_stem):
            prepared_files.append(file_path)
    return prepared_files


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate vocabulary audio.")
    parser.add_argument(
        "--ipa",
        action="store_true",
        help="Generate audio from the pronunciation IPA column instead of target text.",
    )
    parser.add_argument(
        "--language",
        choices=SUPPORTED_LANGUAGE_CODES,
        default="en",
    )
    parser.add_argument(
        "--data-dir",
        default=os.path.join(os.path.dirname(__file__), "data", "prepare"),
    )
    args = parser.parse_args()

    get_language_config(args.language)
    data_dir = args.data_dir
    audio_folder = os.path.join(data_dir, "audio", args.language)
    os.makedirs(data_dir, exist_ok=True)
    asyncio.run(
        generate_audio_in_folder(
            data_dir,
            audio_folder,
            language_code=args.language,
            use_ipa=args.ipa,
        )
    )


if __name__ == "__main__":
    main()
