import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import fitz
from docx import Document
from PIL import Image

from worker.converters.pdf_merge import PdfMergeConverter
from worker.converters.pdf_split import PdfSplitConverter
from worker.converters.pdf_to_word import PdfToWordConverter
from worker.converters.pdf_compress import PdfCompressConverter
from worker.converters.ocr_to_word import OcrToWordConverter
from worker.services.paddle_vl import PaddleVLService, OcrResult, OcrPage


class ReleaseRegressions(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.source = self.root / 'source.pdf'

    def test_forms_survive_merge_and_split_with_visible_values(self):
        with fitz.open() as doc:
            page = doc.new_page(width=300, height=200)
            field = fitz.Widget()
            field.field_name = 'name'
            field.field_type = fitz.PDF_WIDGET_TYPE_TEXT
            field.field_value = 'KEEP THIS VALUE'
            field.rect = fitz.Rect(20, 20, 250, 60)
            page.add_widget(field)
            doc.save(self.source)
        for converter, params in [(PdfMergeConverter(), {}), (PdfSplitConverter(), {'pages': '1'})]:
            output = converter.convert(str(self.source), str(self.root), params)
            with fitz.open(output.output_path) as doc:
                self.assertEqual(list(doc[0].widgets())[0].field_value, 'KEEP THIS VALUE')
                self.assertIn('KEEP THIS VALUE', doc[0].get_text())
                self.assertLess(min(doc[0].get_pixmap().samples), 200)

    def test_pdf_word_retains_image_alpha(self):
        image = io.BytesIO()
        Image.new('RGBA', (30, 30), (255, 0, 0, 80)).save(image, format='PNG')
        with fitz.open() as pdf:
            page = pdf.new_page()
            page.insert_image(fitz.Rect(20, 20, 50, 50), stream=image.getvalue())
            pdf.save(self.source)
        output = PdfToWordConverter().convert(str(self.source), str(self.root))
        doc = Document(output.output_path)
        shape = doc.inline_shapes[0]
        rid = shape._inline.graphic.graphicData.pic.blipFill.blip.embed
        with Image.open(io.BytesIO(doc.part.related_parts[rid].blob)) as result:
            self.assertEqual(result.mode, 'RGBA')
            self.assertAlmostEqual(result.getpixel((0, 0))[3], 80, delta=1)

    def test_compress_and_word_reject_oversized_images_before_decode(self):
        image = io.BytesIO()
        Image.new('RGB', (100, 100)).save(image, format='PNG')
        with fitz.open() as pdf:
            pdf.new_page().insert_image(fitz.Rect(0, 0, 100, 100), stream=image.getvalue())
            pdf.save(self.source)
        for converter in [PdfCompressConverter(), PdfToWordConverter()]:
            with patch('worker.converters.resource_limits.MAX_IMAGE_PIXELS', 9999):
                with self.assertRaisesRegex(ValueError, '像素'):
                    converter.convert(str(self.source), str(self.root))

    def test_large_ocr_submits_sequential_25_page_chunks_with_global_numbering(self):
        with fitz.open() as pdf:
            for _ in range(51):
                pdf.new_page()
            pdf.save(self.source)
        calls = []

        class Store:
            def for_chunk(self, index):
                return index

        def ocr(path, *, job_store):
            with fitz.open(path) as pdf:
                calls.append((len(pdf), job_store))
                return OcrResult([OcrPage(i + 1, f'chunk {job_store} page {i + 1}') for i in range(len(pdf))], len(pdf))

        with patch.dict(os.environ, {'PADDLEOCR_ACCESS_TOKEN': 'test'}), patch.object(PaddleVLService, 'ocr_file', side_effect=ocr):
            result = OcrToWordConverter().convert(str(self.source), str(self.root), {'output_format': 'txt'}, job_store=Store())
        self.assertEqual(calls, [(25, 0), (25, 1), (1, 2)])
        self.assertEqual(result.page_count, 51)
        self.assertIn('--- Page 51 ---\n\nchunk 2 page 1', Path(result.output_path).read_text(encoding='utf-8'))

    def test_native_text_pdf_never_calls_cloud_or_requires_token(self):
        with fitz.open() as pdf:
            pdf.new_page().insert_text((30, 30), 'NATIVE TEXT')
            pdf.save(self.source)
        with patch.dict(os.environ, {'PADDLEOCR_ACCESS_TOKEN': '', 'PADDLE_OCR_TOKEN': ''}), patch.object(PaddleVLService, 'ocr_file', side_effect=AssertionError('unexpected cloud call')):
            for output_format in ['txt', 'docx', 'searchable_pdf']:
                result = OcrToWordConverter().convert(str(self.source), str(self.root), {'output_format': output_format})
                self.assertEqual(result.metadata['engine'], 'pymupdf')


if __name__ == '__main__':
    unittest.main()
