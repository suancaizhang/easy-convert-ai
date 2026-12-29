"""Actual LibreOffice verification for all three supported Office formats."""
from pathlib import Path
import shutil
import tempfile
import unittest
import fitz


@unittest.skipUnless(shutil.which('soffice') or shutil.which('libreoffice'), 'LibreOffice required')
class OfficeReleaseTests(unittest.TestCase):
    def test_word_excel_and_powerpoint_content_reaches_pdf(self):
        from docx import Document
        from openpyxl import Workbook
        from pptx import Presentation
        from worker.converters.office_pdf import convert_office_pdf
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            doc = Document()
            doc.add_paragraph('WORD RELEASE MARKER')
            doc.save(root / 'word.docx')
            book = Workbook()
            book.active['A1'] = 'EXCEL RELEASE MARKER'
            book.active.column_dimensions['A'].width = 40
            book.save(root / 'excel.xlsx')
            slides = Presentation()
            slide = slides.slides.add_slide(slides.slide_layouts[0])
            slide.shapes.title.text = 'POWERPOINT RELEASE MARKER'
            slides.save(root / 'slides.pptx')
            for filename, marker in [('word.docx', 'WORD RELEASE MARKER'), ('excel.xlsx', 'EXCEL RELEASE MARKER'), ('slides.pptx', 'POWERPOINT RELEASE MARKER')]:
                with self.subTest(filename=filename):
                    result = convert_office_pdf(str(root / filename), str(root))
                    with fitz.open(result.output_path) as pdf:
                        self.assertGreater(len(pdf), 0)
                        # Font metrics can wrap slide titles differently across platforms.
                        text = ' '.join(page.get_text() for page in pdf)
                        self.assertIn(marker, ' '.join(text.split()))
