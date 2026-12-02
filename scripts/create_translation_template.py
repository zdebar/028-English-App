import csv
from pathlib import Path


SCRIPTS_DIR = Path(__file__).resolve().parent
INPUT_PATH = SCRIPTS_DIR / "data" / "backup" / "all_vocabulary_cleaned.csv"
OUTPUT_PATH = SCRIPTS_DIR / "data" / "backup" / "all_vocabulary_translation_template.csv"
OUTPUT_COLUMNS = ("english", "czech", "czech_description")


def create_translation_template(input_path: Path, output_path: Path) -> int:
    """Copy English vocabulary into a CSV template with empty Czech columns."""
    with input_path.open("r", newline="", encoding="utf-8-sig") as input_file:
        reader = csv.DictReader(input_file)
        if reader.fieldnames is None:
            raise ValueError(f"Input CSV has no header: {input_path}")
        if "english" not in reader.fieldnames:
            raise ValueError(f"Input CSV must contain an 'english' column: {input_path}")

        output_path.parent.mkdir(parents=True, exist_ok=True)
        with output_path.open("w", newline="", encoding="utf-8-sig") as output_file:
            writer = csv.DictWriter(output_file, fieldnames=OUTPUT_COLUMNS)
            writer.writeheader()

            row_count = 0
            for row in reader:
                writer.writerow(
                    {
                        "english": row.get("english") or "",
                        "czech": "",
                        "czech_description": "",
                    }
                )
                row_count += 1

    return row_count


def main() -> None:
    row_count = create_translation_template(INPUT_PATH, OUTPUT_PATH)
    print(f"Created {OUTPUT_PATH} with {row_count} rows.")


if __name__ == "__main__":
    main()
