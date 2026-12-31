import glob
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

SRC = glob.glob('【45】RAZ所有级别单词_详细版*.xlsx')[0]
DST = '【45】RAZ所有级别单词_精简版.xlsx'

wb = openpyxl.load_workbook(SRC)
out = openpyxl.Workbook()
out.remove(out.active)

thin = Side(style='thin')
border = Border(left=thin, right=thin, top=thin, bottom=thin)
title_font = Font(name='宋体', size=15, bold=True)
title_fill = PatternFill('solid', fgColor='F1F1F1')
head_font = Font(name='宋体', size=12, bold=True)
head_fill = PatternFill('solid', fgColor='D7E4BC')
data_font = Font(name='宋体', size=11)
center = Alignment(horizontal='center', vertical='center', wrap_text=True)
left = Alignment(horizontal='left', vertical='center', wrap_text=True)

def clean_meaning(val):
    """Remove 【...】 textbook-source lines from 课本释义."""
    if not isinstance(val, str):
        return None
    kept = []
    for line in val.split('\n'):
        s = line.strip()
        if not s.startswith('【'):
            kept.append(s)
    result = '\n'.join(kept).strip()
    return result if result else None


def fallback_from_dict(val):
    """Most common sense: first sense of the first POS line of 词典释义."""
    if not isinstance(val, str):
        return None
    first_line = val.split('\n')[0].strip()
    first_sense = first_line.split('；')[0].strip().rstrip('；。，;,. ')
    return first_sense or None

stats_removed = 0
cells_emptied = 0
bad_bracket_lines = []

for name in wb.sheetnames:
    src = wb[name]
    ws = out.create_sheet(name)

    # --- title row ---
    title = src.cell(row=1, column=1).value
    ws.merge_cells('A1:D1')
    for col in range(1, 5):
        c = ws.cell(row=1, column=col, value=title if col == 1 else None)
        c.font = title_font
        c.fill = title_fill
        c.alignment = center
        c.border = border
    ws.row_dimensions[1].height = 36

    # --- header row ---
    for col, head in enumerate(['序号', '单词', '音标', '课本释义'], start=1):
        c = ws.cell(row=2, column=col, value=head)
        c.font = head_font
        c.fill = head_fill
        c.alignment = center
        c.border = border
    ws.row_dimensions[2].height = 28.5

    # --- data rows ---
    r_out = 3
    for row in src.iter_rows(min_row=3, values_only=True):
        seq, word, phonetic, text_mean = row[0], row[1], row[2], row[4]
        cleaned = clean_meaning(text_mean)
        if cleaned is None or cleaned == '-':
            cleaned = fallback_from_dict(row[3]) or '-'
        word_val = word
        if isinstance(text_mean, str):
            stats_removed += sum(1 for l in text_mean.split('\n') if l.strip().startswith('【'))
            if not [l for l in text_mean.split('\n') if not l.strip().startswith('【')]:
                cells_emptied += 1
        values = [seq, word_val, phonetic, cleaned]
        for col, v in enumerate(values, start=1):
            c = ws.cell(row=r_out, column=col, value=v)
            c.font = data_font
            c.alignment = left if col == 4 else center
            c.border = border
        r_out += 1

    # column widths
    for col, w in zip('ABCD', [8, 16, 18, 50]):
        ws.column_dimensions[col].width = w
    ws.freeze_panes = 'A3'

# sanity check: bracket lines all end with 】: ?
wb_src = wb
for name in wb_src.sheetnames:
    for row in wb_src[name].iter_rows(min_row=3, values_only=True):
        val = row[4]
        if isinstance(val, str):
            for l in val.split('\n'):
                s = l.strip()
                if s.startswith('【') and not s.endswith('】：') and not s.endswith('】:'):
                    bad_bracket_lines.append((name, row[1], s))

out.save(DST)
print('saved:', DST)
print('sheets:', len(out.sheetnames))
print('bracket lines removed:', stats_removed)
print('cells that became empty (set to -):', cells_emptied)
print('bracket lines with unexpected ending:', len(bad_bracket_lines), bad_bracket_lines[:5])
