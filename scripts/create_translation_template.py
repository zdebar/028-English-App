import argparse
import csv
from pathlib import Path


SCRIPTS_DIR = Path(__file__).resolve().parent
INPUT_PATH = SCRIPTS_DIR / "data" / "backup" / "all_vocabulary_cleaned.csv"
OUTPUT_PATH = SCRIPTS_DIR / "data" / "backup" / "all_vocabulary_translation_template.csv"
OUTPUT_COLUMNS = ("target_text", "czech", "czech_description")


def create_translation_template(
    input_path: Path,
    output_path: Path,
    source_column: str | None = None,
) -> int:
    """Copy target words into a CSV template with empty Czech columns."""
    with input_path.open("r", newline="", encoding="utf-8-sig") as input_file:
        reader = csv.DictReader(input_file)
        if reader.fieldnames is None:
            raise ValueError(f"Input CSV has no header: {input_path}")
        selected_source_column = source_column or _find_source_column(reader.fieldnames)
        if selected_source_column not in reader.fieldnames:
            raise ValueError(
                f"Input CSV must contain a '{selected_source_column}' column: {input_path}"
            )

        output_path.parent.mkdir(parents=True, exist_ok=True)
        with output_path.open("w", newline="", encoding="utf-8-sig") as output_file:
            writer = csv.DictWriter(output_file, fieldnames=OUTPUT_COLUMNS)
            writer.writeheader()

            row_count = 0
            for row in reader:
                writer.writerow(
                    {
                        "target_text": row.get(selected_source_column) or "",
                        "czech": "",
                        "czech_description": "",
                    }
                )
                row_count += 1

    return row_count


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create a CSV template with target_text and empty Czech columns."
    )
    parser.add_argument("--input", type=Path, default=INPUT_PATH)
    parser.add_argument("--output", type=Path, default=OUTPUT_PATH)
    parser.add_argument(
        "--source-column",
        help="Source column name (defaults to target_text, then english)",
    )
    args = parser.parse_args()
    row_count = create_translation_template(
        args.input,
        args.output,
        source_column=args.source_column,
    )
    print(f"Created {args.output} with {row_count} rows.")


def _find_source_column(fieldnames: list[str]) -> str:
    for candidate in ("target_text", "english"):
        if candidate in fieldnames:
            return candidate
    raise ValueError("Input CSV must contain a 'target_text' or 'english' column.")


if __name__ == "__main__":
    main()
