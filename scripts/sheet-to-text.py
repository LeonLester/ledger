#!/usr/bin/env python3
"""Turn a coach's workbook into plain text a local LLM can read.

    python3 scripts/sheet-to-text.py client.xlsx > client.txt

What a plain CSV export loses, and this keeps:
  - merged cells (a week title over six columns) are filled into every cell they cover
  - formula results, not formulas (a cell that says =B4+1 shows its value)
  - links behind cell text (a video link on the exercise name)
  - cell comments (coaches put cues and rules there)
  - hidden sheets, rows and columns are marked, not dropped
Each sheet becomes a block of rows written as `A1 | B1 | C1`, with the row number first so the model can point at it.
"""
import sys
from openpyxl import load_workbook


def show(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).replace("\n", " / ").replace("|", "/").strip()


def main(path):
    # two passes: values (formula results) and formulas (to flag cells that are computed)
    wb = load_workbook(path, data_only=True)
    wf = load_workbook(path, data_only=False)
    for ws in wb.worksheets:
        wsf = wf[ws.title]
        hidden = ws.sheet_state != "visible"
        print(f"=== SHEET: {ws.title}{' (HIDDEN)' if hidden else ''} | {ws.max_row} rows x {ws.max_column} columns ===")
        merged = {}
        for rng in ws.merged_cells.ranges:
            top = ws.cell(rng.min_row, rng.min_col).value
            for r in range(rng.min_row, rng.max_row + 1):
                for c in range(rng.min_col, rng.max_col + 1):
                    merged[(r, c)] = top
        hidden_cols = {k for k, d in ws.column_dimensions.items() if d.hidden}
        notes = []
        for row in ws.iter_rows():
            cells = []
            for cell in row:
                v = merged.get((cell.row, cell.column), cell.value)
                t = show(v)
                if cell.hyperlink and cell.hyperlink.target:
                    t += f" <{cell.hyperlink.target}>"
                if cell.comment:
                    notes.append(f"{cell.coordinate}: {show(cell.comment.text)}")
                f = wsf[cell.coordinate].value
                if isinstance(f, str) and f.startswith("="):
                    t += " (formula)" if t else f"{f} (formula, no saved result: open and save the file in Excel first)"
                cells.append(t)
            while cells and not cells[-1]:
                cells.pop()
            if not cells:
                continue
            flag = " (HIDDEN ROW)" if ws.row_dimensions[row[0].row].hidden else ""
            print(f"{row[0].row}{flag} | " + " | ".join(cells))
        if hidden_cols:
            print(f"(hidden columns: {', '.join(sorted(hidden_cols))})")
        for n in notes:
            print(f"NOTE {n}")
        print()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: sheet-to-text.py workbook.xlsx")
    main(sys.argv[1])
