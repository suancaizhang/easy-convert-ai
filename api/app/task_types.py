from typing import Literal

TaskType = Literal[
    "pdf_to_word", "word_to_pdf", "excel_to_pdf", "ppt_to_pdf", "pdf_to_image",
    "images_to_pdf", "ocr_to_word", "pdf_merge", "pdf_split", "pdf_compress",
    "pdf_rotate", "pdf_watermark",
]
TaskStatus = Literal["waiting", "processing", "success", "failed"]
OcrOutputFormat = Literal["docx", "txt", "searchable_pdf"]
