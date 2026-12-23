import json
import sys
from pathlib import Path
import pypdfium2

from docling.datamodel.base_models import InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions, RapidOcrOptions
from docling.document_converter import DocumentConverter, ImageFormatOption, PdfFormatOption


def main():
    source = Path(sys.argv[1])
    output = Path(sys.argv[2])
    full_page_ocr = source.suffix.lower() != ".pdf"
    if not full_page_ocr:
        with pypdfium2.PdfDocument(source) as pdf:
            if len(pdf) > 12:
                raise ValueError("Too many pages")
            full_page_ocr = not any(page.get_textpage().get_text_range().strip() for page in pdf)
    options = PdfPipelineOptions(
        do_ocr=True,
        do_table_structure=True,
        ocr_options=RapidOcrOptions(backend="onnxruntime", lang=["iso:ko"],
                                   force_full_page_ocr=full_page_ocr),
    )
    converter = DocumentConverter(format_options={
        InputFormat.PDF: PdfFormatOption(pipeline_options=options),
        InputFormat.IMAGE: ImageFormatOption(pipeline_options=options),
    })
    result = converter.convert(source, max_num_pages=12, max_file_size=10 * 1024 * 1024)
    markdown = result.document.export_to_markdown()
    output.write_text(json.dumps({"text": markdown[:6000], "truncated": len(markdown) > 6000},
                                 ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
