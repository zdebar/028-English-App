# Content preparation scripts

The Python scripts under **scripts/** prepare vocabulary CSV files and audio. They do not import rows into Supabase. Run commands from the repository root.

The shared scripts currently support English (`en`) and German (`de`). Their settings live in **scripts/utils/languages.py** so another language can be added there without copying the workflow scripts.

## Vocabulary workflow

1. If the source file has no Czech translations, extract the target text into a new CSV. The output has `target_text,czech,czech_description`, with the last two columns empty:

   ```sh
   python scripts/00_extract_target_text.py source.csv scripts/data/prepare/05_words.csv
   ```

   The source column defaults to `target_text`, then `english`. Use `--source-column` to select another header.

2. Fill empty Czech cells with Google Cloud Translation. Use `--language en` for English source text or `--language de` for German:

   ```sh
   python scripts/00_translate.py --language de
   ```

   The script reads source CSVs in **scripts/data/prepare/** and preserves existing translations. It requires Google Application Default Credentials and the Cloud Translation API enabled for the project. Set `GOOGLE_CLOUD_PROJECT` if the project ID cannot be discovered from credentials. Pass `--overwrite` to replace existing Czech text.

3. Prepare the CSV and generate IPA with eSpeak NG:

   ```sh
   python scripts/01_prepare_data.py --language de
   ```

   It writes a timestamped copy beside each source file. Review or edit the pronunciation values before generating audio. The default language is English, so the existing command `python scripts/01_prepare_data.py` still works.

4. Generate audio from `target_text`:

   ```sh
   python scripts/02_generate_audio.py --language de
   ```

   Pass `--ipa` to synthesize from the `pronunciation` column. Audio files are saved under **scripts/data/prepare/audio/de/** or **audio/en/**, and the CSV's `audio` column is updated. The default language is English.

5. Optionally run **python scripts/trim_audio.py**. It reads audio from **scripts/data/prepare/audio/** and writes trimmed copies to **scripts/data/prepare/audio_trim/** without replacing the originals.

The existing **python scripts/mark_words.py** command can read `target_text` now, but its tracker files still hold the English vocabulary list. Use it only with English data until language-specific tracker files are added.

The translation and preparation scripts skip timestamped outputs. The audio script processes only timestamped files for the selected language. Older timestamped outputs without a language suffix are treated as English.

Use `--data-dir` with scripts `00_translate.py`, `01_prepare_data.py`, and `02_generate_audio.py` to work in a separate folder. Keep source files for one language together in each folder when preparing mixed language data.

## CSV fields

The common target text field is `target_text`. The preparation script also accepts legacy English CSVs with an `english` column and converts it to `target_text`. Supported fields include `id`, `target_text`, `czech`, `czech_description`, `pronunciation`, `audio`, `sort_order`, `note_id`, and `is_vocabulary`. Missing supported columns are added. The leading digits in the filename determine `lesson_id`; `sort_order` is regenerated starting at `lesson_id times 1000`. The vocabulary flag defaults to true when missing.

These are preparation-file fields, not a complete database import format. Topic, grammar, sound, and pronunciation memberships are represented by groups and their link tables in Supabase. The scripts do not create those relations.

## Translation template

The older template command remains available:

```sh
python scripts/create_translation_template.py --input source.csv --output translated.csv
```

It also writes the common `target_text,czech,czech_description` format and accepts either `target_text` or legacy `english` by default.

## Other scripts and requirements

- **scripts/mark_words.py** updates the working vocabulary tracker files under **scripts/data/tracker/**.
- **scripts/convert_grammar.py** converts grammar-note HTML in a CSV to the app's grammar-pair markup.
- **scripts/utils/** contains shared preparation, language, pronunciation, and audio helpers.
- **scripts/tests/** contains Python tests for selected script utilities.

Word preparation uses pandas and eSpeak NG. Translation uses `google-auth` and `requests`. Audio uses Google Cloud Text-to-Speech. FFmpeg is optional for audio trimming.

For the current database model and import boundaries, see [../DATA_GUIDE.md](../DATA_GUIDE.md).
