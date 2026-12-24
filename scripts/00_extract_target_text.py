"""Create a translation-ready CSV from one source CSV."""

import argparse
import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent.parent))

from scripts.create_translation_template import create_translation_template


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Copy target text into a CSV with empty Czech translation fields."
    )
    parser.add_argument("input", type=Path, help="Source CSV file")
    parser.add_argument("output", type=Path, help="Translation-ready output CSV")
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


if __name__ == "__main__":
    main()
